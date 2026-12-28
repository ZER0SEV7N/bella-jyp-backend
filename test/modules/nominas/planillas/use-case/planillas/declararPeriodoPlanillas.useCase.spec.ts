import { DeclararPeriodoPlanillasSchema } from '@jyp/shared-contracts';
import { DeclararPeriodoPlanillasUseCase } from '@/modules/nomina/planillas/use-case/planillas/declararPeriodoPlanillas.useCase';

jest.mock('@/common/utils/transaccion-auditada.util', () => ({
  transaccionAuditada: jest.fn(
    (p: unknown, _a: unknown, fn: (tx: unknown) => unknown) => fn(p)
  ),
}));

const crearPlanilla = (over: Record<string, unknown> = {}) => ({
  id: 'planilla-1',
  empleado_id: 'empleado-1',
  periodo: '2026-09',
  version: 1,
  validado_por: 'contador-1',
  snapshot_calculo: { resultado: {} },
  fuente_hash: 'hash',
  validado_en: new Date('2026-10-01T10:00:00.000Z'),
  incidencia_version: 3,
  ...over,
});

const incidenciaAprobada = {
  estado: 'APROBADO',
  vigente: true,
  completo: true,
  pendientes: 0,
  version: 3,
};

describe('DeclararPeriodoPlanillasUseCase (PLA-M9)', () => {
  const prisma = {
    historial_planillas: { findMany: jest.fn(), updateMany: jest.fn() },
    usuarios: { findFirst: jest.fn() },
    incidencias_mes: { findUnique: jest.fn() },
  };
  const caso = new DeclararPeriodoPlanillasUseCase(prisma as never);
  const actor = { id: 'contador-1', ip: '127.0.0.1' };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.historial_planillas.updateMany.mockResolvedValue({ count: 1 });
    prisma.usuarios.findFirst.mockResolvedValue({ id: 'contador-1' });
    prisma.incidencias_mes.findUnique.mockResolvedValue(incidenciaAprobada);
  });

  it('Debe declarar todas las planillas CONGELADO del período en una transacción', async () => {
    // Arrange: dos planillas congeladas que cumplen el diagnóstico PLA-F11.
    prisma.historial_planillas.findMany.mockResolvedValue([
      crearPlanilla(),
      crearPlanilla({ id: 'planilla-2', empleado_id: 'empleado-2' }),
    ]);

    // Act: ejecutar la declaración del período.
    const resultado = await caso.execute({ periodo: '2026-09' }, actor);

    // Assert: se declaran ambas en el mismo lote y se devuelve el conteo.
    expect(resultado).toEqual({
      periodo: '2026-09',
      declaradas: 2,
      fallidas: [],
    });
    expect(prisma.historial_planillas.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { periodo: '2026-09', estado: 'CONGELADO', deleted_at: null },
      })
    );
    expect(prisma.historial_planillas.updateMany).toHaveBeenCalledTimes(2);
    expect(prisma.historial_planillas.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'planilla-1', version: 1, estado: 'CONGELADO' },
        data: expect.objectContaining({
          estado: 'DECLARADO',
          declarado_por: actor.id,
          declarado_en: expect.any(Date) as unknown,
          version: { increment: 1 },
        }) as unknown,
      })
    );
  });

  it('Debe devolver en fallidas la planilla con validador inactivo sin abortar el lote', async () => {
    // Arrange: la primera planilla es válida y la segunda tiene validador inactivo.
    prisma.historial_planillas.findMany.mockResolvedValue([
      crearPlanilla(),
      crearPlanilla({ id: 'planilla-2', empleado_id: 'empleado-2' }),
    ]);
    prisma.usuarios.findFirst
      .mockResolvedValueOnce({ id: 'contador-1' })
      .mockResolvedValueOnce(null);

    // Act: declarar el período.
    const resultado = await caso.execute({ periodo: '2026-09' }, actor);

    // Assert: se declara solo la válida y la fallida lleva el código PLA-F11.
    expect(resultado.declaradas).toBe(1);
    expect(resultado.fallidas).toEqual([
      {
        planilla_id: 'planilla-2',
        empleado_id: 'empleado-2',
        codigo: 'VALIDADOR_INACTIVO',
        detalle: expect.any(String) as unknown,
      },
    ]);
    expect(prisma.historial_planillas.updateMany).toHaveBeenCalledTimes(1);
  });

  it('Debe informar SNAPSHOT_FALTANTE cuando la planilla no conserva la instantánea', async () => {
    // Arrange: planilla congelada sin snapshot de cálculo.
    prisma.historial_planillas.findMany.mockResolvedValue([
      crearPlanilla({ snapshot_calculo: null }),
    ]);

    // Act: declarar el período.
    const resultado = await caso.execute({ periodo: '2026-09' }, actor);

    // Assert: se informa el código sin intentar actualizar.
    expect(resultado.fallidas[0]).toMatchObject({
      planilla_id: 'planilla-1',
      codigo: 'SNAPSHOT_FALTANTE',
    });
    expect(prisma.historial_planillas.updateMany).not.toHaveBeenCalled();
  });

  it('Debe informar ASISTENCIA_MODIFICADA cuando la asistencia aprobada cambió', async () => {
    // Arrange: la incidencia perdió el estado aprobado o cambió de versión.
    prisma.historial_planillas.findMany.mockResolvedValue([crearPlanilla()]);
    prisma.incidencias_mes.findUnique.mockResolvedValue({
      ...incidenciaAprobada,
      version: 4,
    });

    // Act: declarar el período.
    const resultado = await caso.execute({ periodo: '2026-09' }, actor);

    // Assert: se devuelve el código de asistencia modificada.
    expect(resultado.fallidas[0]).toMatchObject({
      codigo: 'ASISTENCIA_MODIFICADA',
    });
    expect(prisma.historial_planillas.updateMany).not.toHaveBeenCalled();
  });

  it('Debe informar PLANILLA_VERSION si la actualización condicional no afecta filas', async () => {
    // Arrange: la planilla cambió de versión durante la operación.
    prisma.historial_planillas.findMany.mockResolvedValue([crearPlanilla()]);
    prisma.historial_planillas.updateMany.mockResolvedValue({ count: 0 });

    // Act: declarar el período.
    const resultado = await caso.execute({ periodo: '2026-09' }, actor);

    // Assert: no se cuenta como declarada y se informa el conflicto de versión.
    expect(resultado).toEqual({
      periodo: '2026-09',
      declaradas: 0,
      fallidas: [
        {
          planilla_id: 'planilla-1',
          empleado_id: 'empleado-1',
          codigo: 'PLANILLA_VERSION',
          detalle: expect.any(String) as unknown,
        },
      ],
    });
  });

  it('Debe devolver cero declaradas cuando el período no tiene planillas congeladas', async () => {
    // Arrange: no existen planillas CONGELADO en el período.
    prisma.historial_planillas.findMany.mockResolvedValue([]);

    // Act: declarar el período.
    const resultado = await caso.execute({ periodo: '2026-09' }, actor);

    // Assert: respuesta vacía sin actualizaciones.
    expect(resultado).toEqual({
      periodo: '2026-09',
      declaradas: 0,
      fallidas: [],
    });
    expect(prisma.historial_planillas.updateMany).not.toHaveBeenCalled();
  });

  it('Debe validar el esquema compartido del cuerpo de declaración por período', () => {
    // Arrange: período válido e inválido.
    const valido = DeclararPeriodoPlanillasSchema.safeParse({
      periodo: '2026-09',
    });
    const invalido = DeclararPeriodoPlanillasSchema.safeParse({
      periodo: '2026-13',
    });

    // Act y Assert: solo acepta el formato YYYY-MM con mes calendario.
    expect(valido.success).toBe(true);
    expect(invalido.success).toBe(false);
  });
});
