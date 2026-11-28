import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/common/prisma/prisma.service';
import {
  bloquearEmpleado,
  bloquearPeriodoCompartido,
  transaccionAuditada,
} from '@/common/utils/transaccion-auditada.util';

describe('transaccionAuditada - Atomicidad y concurrencia', () => {
  const actor = { id: 'usuario-demo', ip: '127.0.0.1' };

  it('Debe registrar el actor antes del trabajo y usar Serializable por defecto', async () => {
    // Arrange: simular una única transacción sin abrir una conexión real.
    const tx = { $executeRaw: jest.fn().mockResolvedValue(1) };
    const prisma = {
      $transaction: jest.fn(
        async (trabajo: (cliente: unknown) => Promise<unknown>) =>
          trabajo(tx)
      ),
    };
    const trabajo = jest.fn(async () => 'guardado');
    // Act: ejecutar el trabajo auditado.
    const resultado = await transaccionAuditada(
      prisma as unknown as PrismaService,
      actor,
      trabajo
    );
    // Assert: la identificación y el trabajo comparten el cliente transaccional.
    expect(resultado).toBe('guardado');
    expect(trabajo).toHaveBeenCalledWith(tx);
    expect(tx.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      trabajo.mock.invocationCallOrder[0]
    );
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: 'Serializable' })
    );
    expect(tx.$executeRaw.mock.calls[0].slice(1)).toEqual([
      actor.id,
      actor.ip,
    ]);
  });

  it('Debe respetar el nivel de aislamiento solicitado por el caso de uso', async () => {
    // Arrange: el llamador pide ReadCommitted solo para la generación de planillas.
    const tx = { $executeRaw: jest.fn().mockResolvedValue(1) };
    const prisma = {
      $transaction: jest.fn(async (trabajo: (cliente: unknown) => Promise<unknown>) => trabajo(tx)),
    };
    // Act: ejecutar con la opción explícita.
    await transaccionAuditada(
      prisma as unknown as PrismaService,
      actor,
      jest.fn(async () => 'ok'),
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
    );
    // Assert: el resto del sistema conserva su aislamiento por defecto.
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: 'ReadCommitted' })
    );
  });

  it('Debe convertir una colisión P2034 agotada en ConflictException', async () => {
    // Arrange: PostgreSQL comunica un conflicto de serialización en cada intento.
    const error = new Prisma.PrismaClientKnownRequestError('Conflicto', {
      code: 'P2034',
      clientVersion: 'test',
    });
    const prisma = { $transaction: jest.fn().mockRejectedValue(error) };
    // Act: diferir la operación para comprobar el rechazo.
    const operacion = transaccionAuditada(
      prisma as unknown as PrismaService,
      actor,
      jest.fn()
    );
    // Assert: tres intentos y un 409 de negocio que no tumba el lote.
    const errorRecibido = await operacion.catch((e: unknown) => e);
    expect(errorRecibido).toBeInstanceOf(ConflictException);
    expect((errorRecibido as ConflictException).getStatus()).toBe(409);
    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
  });

  it('Debe reintentar el error del adaptador TransactionWriteConflict y éxito en el segundo intento', async () => {
    // Arrange: @prisma/adapter-pg informa el conflicto con 40001, no con P2034.
    const error = Object.assign(new Error('write conflict'), {
      name: 'TransactionWriteConflict',
      code: '40001',
    });
    const prisma = {
      $transaction: jest
        .fn()
        .mockRejectedValueOnce(error)
        .mockResolvedValueOnce('guardado'),
    };
    // Act: ejecutar la transacción conflictiva.
    const resultado = await transaccionAuditada(
      prisma as unknown as PrismaService,
      actor,
      jest.fn()
    );
    // Assert: el reintento con jitter recupera la operación.
    expect(resultado).toBe('guardado');
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('Debe agotar los reintentos ante SQLSTATE 40P01 y terminar en 409', async () => {
    // Arrange: deadlock detectado por PostgreSQL en todos los intentos.
    const error = Object.assign(new Error('deadlock detected'), {
      name: 'PrismaClientKnownRequestError',
      code: '40P01',
    });
    const prisma = { $transaction: jest.fn().mockRejectedValue(error) };
    // Act: solicitar la operación.
    const operacion = transaccionAuditada(
      prisma as unknown as PrismaService,
      actor,
      jest.fn()
    );
    // Assert: el fallo se convierte en conflicto controlado para el lote.
    await expect(operacion).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
  });

  it('Debe propagar un fallo técnico sin reintentar', async () => {
    // Arrange: simular una desconexión que no es un conflicto serializable.
    const error = new Error('Conexión interrumpida');
    const prisma = { $transaction: jest.fn().mockRejectedValue(error) };
    // Act: solicitar la transacción.
    const operacion = transaccionAuditada(
      prisma as unknown as PrismaService,
      actor,
      jest.fn()
    );
    // Assert: el llamador recibe el fallo técnico una sola vez.
    await expect(operacion).rejects.toBe(error);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('Debe bloquear por empleado usando parámetros SQL, sin concatenarlos al comando', async () => {
    // Arrange: cliente transaccional mockeado.
    const tx = { $executeRaw: jest.fn().mockResolvedValue(1) };
    // Act: adquirir el bloqueo lógico del empleado.
    await bloquearEmpleado(
      tx as unknown as Prisma.TransactionClient,
      'empleado-demo'
    );
    // Assert: la clave va como parámetro y distingue a cada empleado.
    expect(tx.$executeRaw.mock.calls[0][1]).toBe(
      'asistencia:empleado-demo'
    );
  });

  it('Debe tomar el período en modo compartido antes de leer fuentes', async () => {
    // Arrange: cliente transaccional mockeado.
    const tx = { $executeRaw: jest.fn().mockResolvedValue(1) };
    // Act: adquirir el candado compartido del mes.
    await bloquearPeriodoCompartido(
      tx as unknown as Prisma.TransactionClient,
      '2026-09'
    );
    // Assert: se usa la función compartida de PostgreSQL y la clave del período.
    const [comando, clave] = tx.$executeRaw.mock.calls[0];
    expect(String(comando)).toContain('pg_advisory_xact_lock_shared');
    expect(clave).toBe('asistencia-periodo:2026-09');
  });
});
