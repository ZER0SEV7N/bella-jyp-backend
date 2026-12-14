//test/modules/nominas/planillas/use-case/planillas/declararPlanilla.useCase.spec.ts
import { ConflictException, NotFoundException } from '@nestjs/common';
import { DeclararPlanillaUseCase } from '@/modules/nomina/planillas/use-case/planillas/declararPlanilla.useCase';

jest.mock('@/common/utils/transaccion-auditada.util', () => ({
  transaccionAuditada: jest.fn(
    (p: unknown, _a: unknown, fn: (tx: unknown) => unknown) => fn(p)
  ),
  bloquearEmpleado: jest.fn(),
}));

// * Pruebas unitarias de la declaración de planillas (PLA-F3, D4: sin reapertura).
describe('DeclararPlanillaUseCase', () => {
  const prisma = {
    historial_planillas: { findUnique: jest.fn(), update: jest.fn() },
    usuarios: { findFirst: jest.fn() },
    incidencias_mes: { findUnique: jest.fn() },
  };
  const caso = new DeclararPlanillaUseCase(prisma as never);
  const actor = { id: 'contador-uuid', ip: '127.0.0.1' };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.historial_planillas.findUnique.mockResolvedValue({
      id: 'planilla',
      empleado_id: 'empleado-uuid',
      periodo: '2026-09',
      estado: 'CONGELADO',
      version: 1,
      comentarios: 'Cierre mensual validado',
      validado_por: 'contador-uuid',
      snapshot_calculo: { resultado: {} },
      fuente_hash: 'hash',
      validado_en: new Date('2026-10-01T10:00:00.000Z'),
      incidencia_version: 3,
    });
    prisma.usuarios.findFirst.mockResolvedValue({ id: 'contador-uuid' });
    prisma.incidencias_mes.findUnique.mockResolvedValue({
      estado: 'APROBADO',
      vigente: true,
      completo: true,
      pendientes: 0,
      version: 3,
    });
  });

  it('Debe declarar una planilla congelada (CONGELADO → DECLARADO)', async () => {
    // Arrange
    prisma.historial_planillas.update.mockResolvedValue({
      id: 'planilla',
      estado: 'DECLARADO',
    });

    // Act
    const resultado = await caso.execute('planilla', { version: 1 }, actor);

    // Assert
    expect(prisma.historial_planillas.update).toHaveBeenCalledWith({
      where: { id: 'planilla', version: 1, estado: 'CONGELADO' },
      data: expect.objectContaining({
        estado: 'DECLARADO',
        declarado_por: actor.id,
        declarado_en: expect.any(Date) as unknown,
        version: { increment: 1 },
      }),
    });
    expect(resultado).toEqual({ id: 'planilla', estado: 'DECLARADO' });
  });

  it('Debe conservar el motivo del congelamiento y agregar el de la declaración', async () => {
    // Arrange
    prisma.historial_planillas.update.mockResolvedValue({
      id: 'planilla',
      estado: 'DECLARADO',
    });

    // Act
    await caso.execute(
      'planilla',
      { version: 1, motivo: 'Cierre del mes de octubre' },
      actor
    );

    // Assert
    expect(prisma.historial_planillas.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          comentarios:
            'Cierre mensual validado\nDeclaración: Cierre del mes de octubre',
        }),
      })
    );
  });

  it('Debe mantener los comentarios cuando la declaración no trae motivo', async () => {
    // Arrange
    prisma.historial_planillas.update.mockResolvedValue({
      id: 'planilla',
      estado: 'DECLARADO',
    });

    // Act
    await caso.execute('planilla', { version: 1 }, actor);

    // Assert
    expect(prisma.historial_planillas.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          comentarios: 'Cierre mensual validado',
        }),
      })
    );
  });

  it('Debe rechazar una planilla que no está congelada', async () => {
    // Arrange
    prisma.historial_planillas.findUnique.mockResolvedValue({
      id: 'planilla',
      estado: 'ABIERTO',
      version: 1,
    });

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      caso.execute('planilla', { version: 1 }, actor)
    ).rejects.toThrow(ConflictException);
    expect(prisma.historial_planillas.update).not.toHaveBeenCalled();
  });

  it('Debe rechazar una planilla ya declarada (estado terminal)', async () => {
    // Arrange
    prisma.historial_planillas.findUnique.mockResolvedValue({
      id: 'planilla',
      estado: 'DECLARADO',
      version: 2,
    });

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      caso.execute('planilla', { version: 2 }, actor)
    ).rejects.toThrow(ConflictException);
    expect(prisma.historial_planillas.update).not.toHaveBeenCalled();
  });

  it('Debe rechazar una versión desactualizada', async () => {
    // Arrange
    prisma.historial_planillas.findUnique.mockResolvedValue({
      id: 'planilla',
      estado: 'CONGELADO',
      version: 2,
    });

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      caso.execute('planilla', { version: 1 }, actor)
    ).rejects.toThrow(ConflictException);
    expect(prisma.historial_planillas.update).not.toHaveBeenCalled();
  });

  it('Debe lanzar NotFoundException si la planilla no existe', async () => {
    // Arrange
    prisma.historial_planillas.findUnique.mockResolvedValue(null);

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      caso.execute('planilla', { version: 1 }, actor)
    ).rejects.toThrow(NotFoundException);
  });

  it('Debe diagnosticar que el validador ya no es un contador activo (PLA-F11)', async () => {
    // Arrange: la planilla está congelada, pero su validador fue desactivado.
    prisma.usuarios.findFirst.mockResolvedValue(null);

    // Act
    const operacion = caso.execute('planilla', { version: 1 }, actor);

    // Assert
    await expect(operacion).rejects.toMatchObject({
      response: expect.objectContaining({
        codigo: 'VALIDADOR_INACTIVO',
        title: 'Validación sin contador activo',
      }),
    });
    expect(prisma.historial_planillas.update).not.toHaveBeenCalled();
  });

  it('Debe diagnosticar que falta la instantánea del cálculo (PLA-F11)', async () => {
    // Arrange: la fila perdió la instantánea que exige el trigger para declarar.
    prisma.historial_planillas.findUnique.mockResolvedValue({
      id: 'planilla',
      empleado_id: 'empleado-uuid',
      periodo: '2026-09',
      estado: 'CONGELADO',
      version: 1,
      validado_por: 'contador-uuid',
      snapshot_calculo: null,
      fuente_hash: 'hash',
      validado_en: new Date('2026-10-01T10:00:00.000Z'),
      incidencia_version: 3,
    });

    // Act
    const operacion = caso.execute('planilla', { version: 1 }, actor);

    // Assert
    await expect(operacion).rejects.toMatchObject({
      response: expect.objectContaining({ codigo: 'SNAPSHOT_FALTANTE' }),
    });
    expect(prisma.historial_planillas.update).not.toHaveBeenCalled();
  });

  it('Debe diagnosticar que la asistencia aprobada cambió (PLA-F11)', async () => {
    // Arrange: la incidencia avanzó de versión después de validar la planilla.
    prisma.incidencias_mes.findUnique.mockResolvedValue({
      estado: 'APROBADO',
      vigente: true,
      completo: true,
      pendientes: 0,
      version: 4,
    });

    // Act
    const operacion = caso.execute('planilla', { version: 1 }, actor);

    // Assert
    await expect(operacion).rejects.toMatchObject({
      response: expect.objectContaining({
        codigo: 'ASISTENCIA_MODIFICADA',
        title: 'Asistencia modificada',
      }),
    });
    expect(prisma.historial_planillas.update).not.toHaveBeenCalled();
  });

  it('Debe diagnosticar que la asistencia tiene días por resolver (PLA-F11)', async () => {
    // Arrange: la incidencia sigue aprobada, pero con pendientes abiertos.
    prisma.incidencias_mes.findUnique.mockResolvedValue({
      estado: 'APROBADO',
      vigente: true,
      completo: true,
      pendientes: 2,
      version: 3,
    });

    // Act
    const operacion = caso.execute('planilla', { version: 1 }, actor);

    // Assert
    await expect(operacion).rejects.toMatchObject({
      response: expect.objectContaining({ codigo: 'ASISTENCIA_MODIFICADA' }),
    });
  });
});
