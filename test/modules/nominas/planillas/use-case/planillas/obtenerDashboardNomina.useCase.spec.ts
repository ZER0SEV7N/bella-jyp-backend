import { UnprocessableEntityException } from '@nestjs/common';
import { DashboardNominaResponseSchema } from '@jyp/shared-contracts';
import { ObtenerDashboardNominaUseCase } from '@/modules/nomina/planillas/use-case/planillas/obtenerDashboardNomina.useCase';

describe('ObtenerDashboardNominaUseCase (PLA-M10)', () => {
  const prisma = {
    historial_planillas: { groupBy: jest.fn(), aggregate: jest.fn() },
    novedad_planilla: { aggregate: jest.fn() },
    solicitud: { aggregate: jest.fn() },
    incidencias_mes: { groupBy: jest.fn() },
    empleados: { count: jest.fn(), findMany: jest.fn() },
    integracionTrabajo: { findMany: jest.fn() },
  };
  const caso = new ObtenerDashboardNominaUseCase(prisma as never);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.historial_planillas.groupBy.mockResolvedValue([
      { estado: 'ABIERTO', _count: { _all: 2 } },
      { estado: 'EN_REVISION', _count: { _all: 1 } },
      { estado: 'CONGELADO', _count: { _all: 1 } },
    ]);
    prisma.historial_planillas.aggregate
      .mockResolvedValueOnce({
        _sum: {
          neto_a_pagar: '12000.00',
          total_ingresos: '15000.00',
          aporte_essalud: '1350.00',
          credito_eps: '0.00',
          aporte_sctr_salud: '150.00',
          aporte_sctr_pension: '100.00',
          aporte_vida_ley: '50.00',
        },
      })
      .mockResolvedValueOnce({
        _sum: {
          neto_a_pagar: '10000.00',
          total_ingresos: '12000.00',
          aporte_essalud: '1080.00',
          credito_eps: '0.00',
          aporte_sctr_salud: '120.00',
          aporte_sctr_pension: '80.00',
          aporte_vida_ley: '40.00',
        },
      });
    prisma.novedad_planilla.aggregate.mockResolvedValue({
      _count: { _all: 3 },
      _sum: { monto: '450.50' },
    });
    prisma.solicitud.aggregate.mockResolvedValue({
      _count: { _all: 1 },
      _sum: { monto: '1000' },
    });
    prisma.incidencias_mes.groupBy.mockResolvedValue([
      { estado: 'PENDIENTE', _count: { _all: 2 } },
      { estado: 'APROBADO', _count: { _all: 10 } },
      { estado: 'RECHAZADO', _count: { _all: 1 } },
    ]);
    prisma.empleados.count.mockResolvedValue(2);
    prisma.empleados.findMany.mockResolvedValue([
      {
        id: '019a0000-0001-7000-8000-000000000001',
        nombre: 'Ana',
        apellido: 'Pérez',
        nro_documento: '12345678',
      },
      {
        id: '019a0000-0001-7000-8000-000000000002',
        nombre: 'Luis',
        apellido: 'Quispe',
        nro_documento: '87654321',
      },
    ]);
    prisma.integracionTrabajo.findMany.mockResolvedValue([
      {
        id: '019a0000-0002-7000-8000-000000000001',
        tipo: 'PLAME',
        estado: 'COMPLETADO',
        periodo: '2026-09',
        creado_en: new Date('2026-10-01T12:00:00.000Z'),
        finalizado_en: new Date('2026-10-01T12:05:00.000Z'),
      },
    ]);
  });

  it('Debe construir el resumen agregado completo del período y cumplir el contrato compartido', async () => {
    // Arrange: período pasado con datos en todos los bloques.
    const periodo = '2026-09';

    // Act: ejecutar el dashboard del contador.
    const resultado = await caso.execute({ periodo });

    // Assert: conteos, comparativas, pendientes y exportaciones esperadas.
    expect(resultado.periodo).toBe('2026-09');
    expect(resultado.periodo_anterior).toBe('2026-08');
    expect(resultado.planillas_por_estado).toEqual({
      ABIERTO: 2,
      EN_REVISION: 1,
      CONGELADO: 1,
      DECLARADO: 0,
      total: 4,
    });
    expect(resultado.neto_a_pagar).toEqual({
      actual: '12000.00',
      anterior: '10000.00',
      variacion: '2000.00',
      variacion_porcentual: 20,
    });
    expect(resultado.costo_empleador).toEqual({
      actual: '16650.00',
      anterior: '13320.00',
      variacion: '3330.00',
      variacion_porcentual: 25,
    });
    expect(resultado.novedades_pendientes).toEqual({
      cantidad: 3,
      monto: '450.50',
    });
    expect(resultado.adelantos_por_pagar).toEqual({
      cantidad: 1,
      monto: '1000.00',
    });
    expect(resultado.cierres_sin_aprobar).toEqual({
      pendientes: 2,
      rechazados: 1,
      total: 3,
    });
    expect(resultado.asistencia_aprobada_sin_planilla).toEqual({
      cantidad: 2,
      colaboradores: [
        {
          empleado_id: '019a0000-0001-7000-8000-000000000001',
          nombre_completo: 'Ana Pérez',
          nro_documento: '12345678',
        },
        {
          empleado_id: '019a0000-0001-7000-8000-000000000002',
          nombre_completo: 'Luis Quispe',
          nro_documento: '87654321',
        },
      ],
    });
    expect(resultado.ultimas_exportaciones).toEqual([
      {
        id: '019a0000-0002-7000-8000-000000000001',
        tipo: 'PLAME',
        estado: 'COMPLETADO',
        periodo: '2026-09',
        creado_en: '2026-10-01T12:00:00.000Z',
        finalizado_en: '2026-10-01T12:05:00.000Z',
      },
    ]);
    expect(DashboardNominaResponseSchema.safeParse(resultado).success).toBe(
      true
    );
  });

  it('Debe consultar cada agregado con el período y los filtros operativos correctos', async () => {
    // Arrange: ejecutar el dashboard del período 2026-09.
    // Act
    await caso.execute({ periodo: '2026-09' });

    // Assert: filtros de planillas, novedades, adelantos, cierres, sin planilla y exportaciones.
    expect(prisma.historial_planillas.groupBy).toHaveBeenCalledWith({
      by: ['estado'],
      where: { periodo: '2026-09', deleted_at: null },
      _count: { _all: true },
    });
    expect(prisma.historial_planillas.aggregate).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { periodo: '2026-08', deleted_at: null },
      })
    );
    expect(prisma.novedad_planilla.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { periodo: '2026-09', estado: 'PENDIENTE' },
      })
    );
    expect(prisma.solicitud.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tipo: 'ADELANTO_SUELDO',
          estado: 'APROBADA',
          deleted_at: null,
          desembolso: { is: null },
        },
      })
    );
    expect(prisma.incidencias_mes.groupBy).toHaveBeenCalledWith({
      by: ['estado'],
      where: { periodo: '2026-09' },
      _count: { _all: true },
    });
    expect(prisma.empleados.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          incidencias: {
            some: { periodo: '2026-09', estado: 'APROBADO', vigente: true },
          },
          historial_planillas: {
            none: { periodo: '2026-09', deleted_at: null },
          },
        },
        take: 50,
      })
    );
    expect(prisma.integracionTrabajo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { periodo: '2026-09', tipo: { not: 'RESET_PASSWORD' } },
        take: 5,
      })
    );
  });

  it('Debe rechazar un período futuro sin consultar la base de datos', async () => {
    // Arrange: período posterior al mes actual.
    const operacion = caso.execute({ periodo: '2999-01' });

    // Act y Assert: error 422 y ninguna consulta ejecutada.
    await expect(operacion).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(prisma.historial_planillas.groupBy).not.toHaveBeenCalled();
  });
});
