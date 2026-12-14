import { GenerarPlanillaUseCase } from '@/modules/nomina/planillas/use-case/planillas/generarPlanilla.useCase';
import { prepararPlanilla } from '@/modules/nomina/planillas/helpers/preparar-planilla.helper';
import {
  bloquearEmpleado,
  bloquearPeriodoCompartido,
  transaccionAuditada,
} from '@/common/utils/transaccion-auditada.util';
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

jest.mock('@/common/utils/transaccion-auditada.util', () => {
  // El cliente transaccional se crea dentro de la fábrica para evitar referencias no inicializadas.
  const tx = {
    historial_planillas: { findUnique: jest.fn(), upsert: jest.fn() },
  };
  return {
    mockTx: tx,
    transaccionAuditada: jest.fn(
      (
        _prisma: unknown,
        _actor: unknown,
        trabajo: (cliente: unknown) => unknown
      ) => trabajo(tx)
    ),
    bloquearPeriodoCompartido: jest.fn(),
    bloquearEmpleado: jest.fn(),
  };
});
jest.mock('@/modules/nomina/planillas/helpers/preparar-planilla.helper');

type MockTx = {
  historial_planillas: { findUnique: jest.Mock; upsert: jest.Mock };
};
const util = jest.requireMock('@/common/utils/transaccion-auditada.util') as {
  mockTx: MockTx;
};

describe('GenerarPlanillaUseCase', () => {
  const tx = util.mockTx;
  const prisma = {} as never;
  const pool = { calcular: jest.fn() };
  const caso = new GenerarPlanillaUseCase(prisma, pool as never);
  const actor = { id: 'contador', ip: '127.0.0.1' };
  const preparado = {
    hash: 'a',
    entrada: {},
    incidencia_version: 3,
  };

  // FIRST: cada prueba configura su propio escenario sobre mocks limpios.
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(prepararPlanilla).mockResolvedValue(preparado as never);
    tx.historial_planillas.findUnique.mockResolvedValue(null);
    tx.historial_planillas.upsert.mockResolvedValue({ id: 'planilla' });
    pool.calcular.mockResolvedValue({
      neto_a_pagar: '1500',
      version_motor: '1',
    });
  });

  it('Debe tomar período y empleado en orden, con ReadCommitted, antes de leer fuentes', async () => {
    // Arrange: no existe planilla previa, así que se calcula y se guarda.
    // Act: generar la planilla.
    await caso.execute('empleado', '2026-09', actor);

    // Assert: el período se bloquea antes que el empleado y ambos antes de la lectura.
    const periodo = jest.mocked(bloquearPeriodoCompartido).mock
      .invocationCallOrder[0];
    const empleado = jest.mocked(bloquearEmpleado).mock.invocationCallOrder[0];
    const lectura = jest.mocked(prepararPlanilla).mock.invocationCallOrder[0];
    expect(periodo).toBeLessThan(empleado);
    expect(empleado).toBeLessThan(lectura);
    expect(bloquearPeriodoCompartido).toHaveBeenCalledWith(tx, '2026-09');
    expect(bloquearEmpleado).toHaveBeenCalledWith(tx, 'empleado');
    expect(prepararPlanilla).toHaveBeenCalledTimes(1);
    expect(transaccionAuditada).toHaveBeenCalledWith(
      prisma,
      actor,
      expect.any(Function),
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
    );
    expect(pool.calcular.mock.invocationCallOrder[0]).toBeGreaterThan(lectura);
    expect(tx.historial_planillas.upsert).toHaveBeenCalledTimes(1);
  });

  it('Debe persistir pago_descanso, bonos_fijos y variables_regulares del motor (PLA-F14)', async () => {
    // Arrange: el motor devuelve los tres conceptos que antes no tenían columna.
    pool.calcular.mockResolvedValue({
      neto_a_pagar: '1500.0000',
      pago_descanso: '120.0000',
      bonos_fijos: '300.0000',
      variables_regulares: '45.5000',
      version_motor: '2026-12-08.5',
    });

    // Act: generar la planilla.
    await caso.execute('empleado', '2026-09', actor);

    // Assert: los tres montos viajan en el create y en el update del upsert.
    const montos = {
      pago_descanso: '120.0000',
      bonos_fijos: '300.0000',
      variables_regulares: '45.5000',
    };
    expect(tx.historial_planillas.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining(montos),
        update: expect.objectContaining(montos),
      })
    );
  });

  it('Debe reutilizar la huella y no recalcular una planilla del mismo trabajo', async () => {
    // Arrange: la planilla existente tiene la misma huella y snapshot.
    const existente = {
      id: 'planilla',
      fuente_hash: 'a',
      snapshot_calculo: {},
    };
    tx.historial_planillas.findUnique.mockResolvedValue(existente);

    // Act: solicitar la generación.
    const resultado = await caso.execute('empleado', '2026-09', actor, 'job-1');

    // Assert: no se gasta cálculo ni escritura.
    expect(resultado).toBe(existente);
    expect(pool.calcular).not.toHaveBeenCalled();
    expect(tx.historial_planillas.upsert).not.toHaveBeenCalled();
  });

  it('Debe pasar los datos comunes del lote a la preparación', async () => {
    // Arrange: el lote precargó parámetros, comisiones y calendario.
    const comunes = {
      parametros: [],
      valores: {},
      comisiones: [],
      descansos: [],
    } as never;

    // Act: generar con el caché compartido.
    await caso.execute('empleado', '2026-09', actor, undefined, comunes);

    // Assert: la preparación recibe el mismo objeto y no vuelve a cargar comunes.
    expect(prepararPlanilla).toHaveBeenCalledWith(
      tx,
      'empleado',
      '2026-09',
      comunes
    );
  });

  it('Debe conservar un error técnico del hilo para reintento de BullMQ', async () => {
    // Arrange: falla la infraestructura del worker, no una regla del motor.
    const error = new Error('Worker desconectado');
    pool.calcular.mockRejectedValue(error);

    // Act: generar la planilla.
    const operacion = caso.execute('empleado', '2026-09', actor);

    // Assert: no convertir una falla técnica en error de datos del colaborador.
    await expect(operacion).rejects.toBe(error);
    expect(tx.historial_planillas.upsert).not.toHaveBeenCalled();
  });

  it('Debe convertir RangeError del motor en BadRequestException', async () => {
    // Arrange: el motor rechaza una regla de cálculo del colaborador.
    pool.calcular.mockRejectedValue(new RangeError('Horario inválido'));

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      caso.execute('empleado', '2026-09', actor)
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.historial_planillas.upsert).not.toHaveBeenCalled();
  });
});
