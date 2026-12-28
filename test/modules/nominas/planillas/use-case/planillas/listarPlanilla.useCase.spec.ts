import { ListarPlanillasSchema } from '@jyp/shared-contracts';
import { ListarPlanillasUseCase } from '@/modules/nomina/planillas/use-case/planillas/listarPlanilla.useCase';

// Prueba aislada: Arrange prepara mocks; Act ejecuta; Assert verifica el comportamiento.
describe('ListarPlanillasUseCase', () => {
  const prisma = {
    historial_planillas: { count: jest.fn(), findMany: jest.fn() },
    $queryRaw: jest.fn(),
  };
  const caso = new ListarPlanillasUseCase(prisma as never);

  beforeEach(() => jest.clearAllMocks());

  it('Debe paginar con proyección resumida, ordenar por apellido/nombre e incluir version y updated_at', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    prisma.historial_planillas.count.mockResolvedValue(30);
    prisma.historial_planillas.findMany.mockResolvedValue([
      {
        id: 'p',
        version: 2,
        updated_at: new Date('2026-10-01T10:00:00.000Z'),
        neto_a_pagar: '1300',
      },
    ]);

    // Act: ejecutar una única operación del componente.
    const r = await caso.execute({
      periodo: '2026-09',
      page: 2,
      limit: 10,
    });

    // Assert: comprobar resultado, orden, filtros y campos nuevos del listado.
    expect(r.meta.total).toBe(30);
    expect(prisma.historial_planillas.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        where: { periodo: '2026-09', deleted_at: null },
        orderBy: [
          { empleados: { apellido: 'asc' } },
          { empleados: { nombre: 'asc' } },
          { empleado_id: 'asc' },
        ],
        select: expect.objectContaining({
          version: true,
          updated_at: true,
        }) as unknown,
      })
    );
    expect(prisma.historial_planillas.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.not.objectContaining({ snapshot_calculo: true }),
      })
    );
  });

  it('Debe filtrar por búsqueda de nombre/apellido/documento, estado y empleado (PLA-M5/EMP-F5)', async () => {
    // Arrange: búsqueda con espacios y filtros adicionales; el helper devuelve IDs normalizados.
    prisma.historial_planillas.count.mockResolvedValue(1);
    prisma.historial_planillas.findMany.mockResolvedValue([]);
    prisma.$queryRaw.mockResolvedValue([
      { id: '019a0000-0001-7000-8000-000000000001' },
    ]);

    // Act: listar con todos los filtros opcionales.
    await caso.execute({
      periodo: '2026-09',
      page: 1,
      limit: 20,
      search: 'Demo Contador',
      estado: 'CONGELADO',
      empleado_id: '019a0000-0001-7000-8000-000000000001',
    });

    // Assert: se aplican el estado, el empleado y la intersección con los IDs de búsqueda.
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.$queryRaw.mock.calls[0][0].values).toEqual([
      '%demo%',
      '%contador%',
    ]);
    expect(prisma.historial_planillas.count).toHaveBeenCalledWith({
      where: {
        periodo: '2026-09',
        deleted_at: null,
        estado: 'CONGELADO',
        empleado_id: '019a0000-0001-7000-8000-000000000001',
        AND: [
          {
            empleado_id: {
              in: ['019a0000-0001-7000-8000-000000000001'],
            },
          },
        ],
      },
    });
  });

  it('Debe filtrar por IDs normalizados cuando la búsqueda no envía empleado_id', async () => {
    // Arrange: búsqueda de "Núñez"; el helper devuelve un único ID.
    prisma.historial_planillas.count.mockResolvedValue(1);
    prisma.historial_planillas.findMany.mockResolvedValue([]);
    prisma.$queryRaw.mockResolvedValue([{ id: 'emp-nunez' }]);

    // Act: listar solo con búsqueda normalizada.
    await caso.execute({
      periodo: '2026-09',
      page: 1,
      limit: 20,
      search: 'Núñez',
    });

    // Assert: el filtro de empleado usa el ID normalizado sin tildes.
    expect(prisma.$queryRaw.mock.calls[0][0].values).toEqual(['%nunez%']);
    expect(prisma.historial_planillas.count).toHaveBeenCalledWith({
      where: {
        periodo: '2026-09',
        deleted_at: null,
        empleado_id: { in: ['emp-nunez'] },
      },
    });
  });

  it('Debe ignorar una búsqueda vacía y no agregar filtro de empleado', async () => {
    // Arrange: búsqueda compuesta solo por espacios.
    prisma.historial_planillas.count.mockResolvedValue(0);
    prisma.historial_planillas.findMany.mockResolvedValue([]);

    // Act: listar con search vacío.
    await caso.execute({ periodo: '2026-09', page: 1, limit: 20, search: '   ' });

    // Assert: la cláusula where solo conserva período y no eliminados.
    expect(prisma.historial_planillas.count).toHaveBeenCalledWith({
      where: { periodo: '2026-09', deleted_at: null },
    });
  });

  it('Debe validar el esquema compartido de filtros del listado', () => {
    // Arrange: consulta mínima con defaults y consulta con filtros opcionales.
    const base = ListarPlanillasSchema.parse({ periodo: '2026-09' });
    const filtrada = ListarPlanillasSchema.parse({
      periodo: '2026-09',
      search: '  Ana ',
      estado: 'DECLARADO',
      empleado_id: '019a0000-0001-7000-8000-000000000001',
      page: '2',
      limit: '50',
    });
    const estadoInvalido = ListarPlanillasSchema.safeParse({
      periodo: '2026-09',
      estado: 'CERRADO',
    });

    // Act y Assert: defaults, coerción y rechazo de estados fuera del enum.
    expect(base).toMatchObject({ page: 1, limit: 20 });
    expect(filtrada).toMatchObject({
      search: 'Ana',
      estado: 'DECLARADO',
      page: 2,
      limit: 50,
    });
    expect(estadoInvalido.success).toBe(false);
  });
});
