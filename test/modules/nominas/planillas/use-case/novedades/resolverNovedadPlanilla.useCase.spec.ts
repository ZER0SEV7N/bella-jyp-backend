import { Prisma } from '@prisma/client';
import { ResolverNovedadPlanillaUseCase } from '@/modules/nomina/planillas/use-case/novedades/resolverNovedadPlanilla.useCase';
jest.mock('@/common/utils/transaccion-auditada.util', () => ({
  transaccionAuditada: jest.fn((p, _a, fn) => fn(p)),
  bloquearEmpleado: jest.fn(),
}));
// Prueba aislada: Arrange prepara mocks; Act ejecuta; Assert verifica el comportamiento.
describe('ResolverNovedadPlanillaUseCase', () => {
  const actor = {
    id: '019a0000-0002-7000-8000-000000000003',
    ip: '127.0.0.1',
  };
  const prisma = {
    novedad_planilla: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    //Sin planilla previa para el período: la resolución no se bloquea por estado (PLA-F7).
    historial_planillas: { findUnique: jest.fn().mockResolvedValue(null) },
  };
  const caso = new ResolverNovedadPlanillaUseCase(prisma as never);
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.novedad_planilla.findFirst.mockResolvedValue(null);
  });
  it('Debe garantizar que no aprueba una versión obsoleta', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    prisma.novedad_planilla.findUnique.mockResolvedValue({
      empleado_id: 'e',
      periodo: '2026-09',
      estado: 'PENDIENTE',
      version: 2,
    });
    // Act: ejecutar una única operación del componente.
    const r = caso.execute(
      'n',
      { version: 1, estado: 'APROBADO', motivo: 'Revisión ficticia' },
      actor
    );
    // Assert: comprobar resultado, efectos y reglas de negocio.
    await expect(r).rejects.toMatchObject({
      response: expect.objectContaining({
        codigo: 'NOVEDAD_VERSION',
        detail: expect.stringContaining('versión'),
      }),
    });
    expect(prisma.novedad_planilla.update).not.toHaveBeenCalled();
  });
  it('Debe permitir anular una novedad aprobada dejando su responsable', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    prisma.novedad_planilla.findUnique.mockResolvedValue({
      empleado_id: 'e',
      periodo: '2026-09',
      estado: 'APROBADO',
      version: 2,
    });
    // Act: ejecutar una única operación del componente.
    await caso.execute(
      'n',
      { version: 2, estado: 'ANULADO', motivo: 'Anulación documentada' },
      actor
    );
    // Assert: comprobar resultado, efectos y reglas de negocio.
    expect(prisma.novedad_planilla.update).toHaveBeenCalledWith({
      where: { id: 'n', estado: 'APROBADO', version: 2 },
      data: expect.objectContaining({
        estado: 'ANULADO',
        resuelto_por: actor.id,
        version: { increment: 1 },
      }),
    });
  });

  it('Debe rechazar un segundo descuento por descanso semanal aprobado con código estable (PLA-F8)', async () => {
    // Arrange: ya existe otro DSO aprobado para el mismo colaborador y período.
    prisma.novedad_planilla.findUnique.mockResolvedValue({
      empleado_id: 'e',
      periodo: '2026-09',
      tipo: 'DESCUENTO_DSO',
      estado: 'PENDIENTE',
      version: 1,
    });
    prisma.novedad_planilla.findFirst.mockResolvedValue({ id: 'otro-dso' });

    // Act
    const operacion = caso.execute(
      'n',
      { version: 1, estado: 'APROBADO', motivo: 'Segundo descuento' },
      actor
    );

    // Assert
    await expect(operacion).rejects.toMatchObject({
      response: expect.objectContaining({
        codigo: 'DSO_YA_APROBADO',
        title: 'Descuento por descanso semanal ya aprobado',
      }),
    });
    expect(prisma.novedad_planilla.update).not.toHaveBeenCalled();
  });

  it('Debe traducir la carrera contra el índice uq_novedad_dso_aprobada al mismo 409 (PLA-F8)', async () => {
    // Arrange: el prechequeo no ve el DSO, pero la escritura choca con la restricción única.
    prisma.novedad_planilla.findUnique.mockResolvedValue({
      empleado_id: 'e',
      periodo: '2026-09',
      tipo: 'DESCUENTO_DSO',
      estado: 'PENDIENTE',
      version: 1,
    });
    prisma.novedad_planilla.findFirst.mockResolvedValue(null);
    prisma.novedad_planilla.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['empleado_id', 'periodo'] },
      })
    );

    // Act
    const operacion = caso.execute(
      'n',
      { version: 1, estado: 'APROBADO', motivo: 'Segundo descuento' },
      actor
    );

    // Assert
    await expect(operacion).rejects.toMatchObject({
      response: expect.objectContaining({ codigo: 'DSO_YA_APROBADO' }),
    });
  });
});
