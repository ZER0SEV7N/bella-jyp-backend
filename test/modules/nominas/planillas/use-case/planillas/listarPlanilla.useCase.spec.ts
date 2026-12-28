import { ListarPlanillasSchema } from '@jyp/shared-contracts';
import { ListarPlanillasUseCase } from '@/modules/nomina/planillas/use-case/planillas/listarPlanilla.useCase';

// Prueba aislada: Arrange prepara mocks; Act ejecuta; Assert verifica el comportamiento.
describe('ListarPlanillasUseCase', () => {
  const prisma = {
    historial_planillas: { count: jest.fn(), findMany: jest.fn() },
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

  it('Debe filtrar por búsqueda de nombre/apellido/documento, estado y empleado (PLA-M5)', async () => {
    // Arrange: búsqueda con espacios y filtros adicionales.
    prisma.historial_planillas.count.mockResolvedValue(1);
    prisma.historial_planillas.findMany.mockResolvedValue([]);

    // Act: listar con todos los filtros opcionales.
    await caso.execute({
      periodo: '2026-09',
      page: 1,
      limit: 20,
      search: '  Ana  ',
      estado: 'CONGELADO',
      empleado_id: '019a0000-0001-7000-8000-000000000001',
    });

    // Assert: se aplican los tres filtros sobre la consulta de historial_planillas.
    expect(prisma.historial_planillas.count).toHaveBeenCalledWith({
      where: {
        periodo: '2026-09',
        deleted_at: null,
        estado: 'CONGELADO',
        empleado_id: '019a0000-0001-7000-8000-000000000001',
        empleados: {
          OR: [
            { nombre: { contains: 'Ana', mode: 'insensitive' } },
            { apellido: { contains: 'Ana', mode: 'insensitive' } },
            { nro_documento: { contains: 'Ana', mode: 'insensitive' } },
          ],
        },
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
