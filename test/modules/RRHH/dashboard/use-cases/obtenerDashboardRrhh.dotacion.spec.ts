//test/modules/RRHH/dashboard/use-cases/obtenerDashboardRrhh.dotacion.spec.ts
import { ObtenerDashboardRrhhUseCase } from '@/modules/RRHH/dashboard/use-cases/obtenerDashboardRrhh.useCase';
import { CacheCatalogoService } from '@/common/config/redis/cache-catalogo.service';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ContarIncidenciasMesUseCase } from '@/modules/asistencia/use-cases/Incidencias/contarIncidenciasMes.useCase';

// * Pruebas de la dotación y rotación del dashboard calculadas sobre `vinculo_laboral` (EMP-M4).
describe('ObtenerDashboardRrhhUseCase - dotación sobre vinculo_laboral', () => {
  const cache = {
    getOrSet: jest.fn(
      (_clave: string, _ttl: number, fetcher: () => Promise<unknown>) =>
        fetcher()
    ),
  };

  const prisma = {
    vinculo_laboral: { count: jest.fn(), findMany: jest.fn() },
    area: { findMany: jest.fn() },
    empleados: { count: jest.fn() },
    incidencias_mes: { findMany: jest.fn() },
    contratos: { count: jest.fn(), findMany: jest.fn() },
    solicitud: { groupBy: jest.fn(), findMany: jest.fn() },
    $queryRaw: jest.fn(),
  };

  const contarIncidencias = {
    execute: jest.fn().mockResolvedValue({
      PENDIENTE: 0,
      APROBADO: 0,
      RECHAZADO: 0,
    }),
  };

  const useCase = new ObtenerDashboardRrhhUseCase(
    prisma as unknown as PrismaService,
    contarIncidencias as unknown as ContarIncidenciasMesUseCase,
    cache as unknown as CacheCatalogoService
  );

  beforeEach(() => {
    jest.clearAllMocks();

    // Orden de conteos: cierre actual, día 1, altas, ceses y los mismos cuatro del mes anterior.
    prisma.vinculo_laboral.count
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(0);
    prisma.vinculo_laboral.findMany.mockResolvedValue([
      { empleado_id: 'emp-1', empleados: { area_id: 'area-a' } },
      { empleado_id: 'emp-2', empleados: { area_id: 'area-a' } },
      { empleado_id: 'emp-3', empleados: { area_id: 'area-b' } },
    ]);
    prisma.area.findMany.mockResolvedValue([
      { id: 'area-a', nombre: 'Administración' },
      { id: 'area-b', nombre: 'Ventas' },
    ]);
    prisma.empleados.count.mockResolvedValue(1);
    prisma.incidencias_mes.findMany.mockResolvedValue([]);
    prisma.contratos.count.mockResolvedValue(0);
    prisma.contratos.findMany.mockResolvedValue([]);
    prisma.solicitud.groupBy.mockResolvedValue([]);
    prisma.solicitud.findMany.mockResolvedValue([]);
    prisma.$queryRaw.mockResolvedValue([]);
  });

  it('Debe calcular activos, altas, ceses y rotación desde vinculo_laboral', async () => {
    // Arrange
    const query = { periodo: '2026-11' };

    // Act
    const resultado = await useCase.execute(query);

    // Assert
    expect(prisma.vinculo_laboral.count).toHaveBeenCalledTimes(8);
    expect(prisma.vinculo_laboral.count.mock.calls[0][0]).toEqual({
      where: {
        fecha_inicio: { lte: expect.any(Date) },
        OR: [{ fecha_cese: null }, { fecha_cese: { gte: expect.any(Date) } }],
      },
    });
    expect(prisma.vinculo_laboral.count.mock.calls[2][0]).toEqual({
      where: {
        fecha_inicio: { gte: expect.any(Date), lte: expect.any(Date) },
      },
    });
    expect(resultado.dotacion).toMatchObject({
      total_activos: 3,
      altas_mes: 1,
      ceses_mes: 1,
      rotacion_porcentaje: 40,
      comparacion: {
        periodo: '2026-10',
        activos: 2,
        altas: 0,
        ceses: 0,
        rotacion_puntos_porcentuales: 40,
      },
    });
  });

  it('Debe construir la distribución por área agrupando los vínculos activos', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act
    const resultado = await useCase.execute({ periodo: '2026-11' });

    // Assert
    expect(prisma.vinculo_laboral.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: {
          empleado_id: true,
          empleados: { select: { area_id: true } },
        },
        distinct: ['empleado_id'],
      })
    );
    expect(resultado.dotacion.distribucion_areas).toEqual([
      {
        area_id: 'area-a',
        nombre: 'Administración',
        total_empleados: 2,
        porcentaje: 66.67,
      },
      {
        area_id: 'area-b',
        nombre: 'Ventas',
        total_empleados: 1,
        porcentaje: 33.33,
      },
    ]);
  });
});
