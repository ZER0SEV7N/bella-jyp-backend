import { ListarNovedadesGlobalesQuerySchema } from '@/modules/nomina/planillas/schemas/listar-novedades-globales.schema';
import { ListarNovedadesGlobalesUseCase } from '@/modules/nomina/planillas/use-case/novedades/listarNovedadesGlobales.useCase';

// * Pruebas unitarias del listado global de novedades (PLA-F5 / PLA-M11).
describe('ListarNovedadesGlobalesUseCase', () => {
  const prisma = {
    novedad_planilla: { count: jest.fn(), findMany: jest.fn() },
    historial_planillas: { findMany: jest.fn() },
    $queryRaw: jest.fn(),
  };
  const useCase = new ListarNovedadesGlobalesUseCase(prisma as never);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.historial_planillas.findMany.mockResolvedValue([]);
  });

  it('Debe paginar, ordenar por colaborador e incluir evidencia, versión y estado editable (PLA-M11)', async () => {
    // Arrange: novedad en período con planilla ABIERTO.
    prisma.novedad_planilla.count.mockResolvedValue(1);
    prisma.novedad_planilla.findMany.mockResolvedValue([
      {
        id: 'novedad-1',
        empleado_id: 'empleado-1',
        periodo: '2026-11',
        tipo: 'DESCUENTO_AUTORIZADO',
        monto: { toString: () => '50.0000' },
        estado: 'PENDIENTE',
        motivo: 'Descuento autorizado',
        referencia_evidencia: 'MEMO-001',
        version: 3,
        created_at: new Date('2026-11-05T00:00:00Z'),
        empleado: { nombre: 'Ana', apellido: 'Lopez' },
      },
    ]);
    prisma.historial_planillas.findMany.mockResolvedValue([
      { empleado_id: 'empleado-1', periodo: '2026-11', estado: 'ABIERTO' },
    ]);

    // Act
    const resultado = await useCase.execute({ page: 1, limit: 20 });

    // Assert: orden por apellido/nombre y campos nuevos para resolver desde la lista.
    expect(prisma.novedad_planilla.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 0,
        take: 20,
        orderBy: [
          { empleado: { apellido: 'asc' } },
          { empleado: { nombre: 'asc' } },
          { created_at: 'desc' },
        ],
        select: expect.objectContaining({
          version: true,
          referencia_evidencia: true,
        }) as unknown,
      })
    );
    expect(resultado.data[0]).toEqual(
      expect.objectContaining({
        id: 'novedad-1',
        colaborador: 'Ana Lopez',
        estado: 'PENDIENTE',
        version: 3,
        referencia_evidencia: 'MEMO-001',
        planilla_estado: 'ABIERTO',
        editable: true,
      })
    );
    expect(resultado.meta).toEqual({
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    });
  });

  it('Debe marcar como no editable una novedad cuya planilla está CONGELADO o DECLARADO', async () => {
    // Arrange: la planilla del período ya fue congelada.
    prisma.novedad_planilla.count.mockResolvedValue(1);
    prisma.novedad_planilla.findMany.mockResolvedValue([
      {
        id: 'novedad-2',
        empleado_id: 'empleado-2',
        periodo: '2026-11',
        tipo: 'DESCUENTO_DSO',
        monto: '0',
        estado: 'PENDIENTE',
        motivo: 'DSO',
        referencia_evidencia: 'REF-2',
        version: 1,
        created_at: new Date('2026-11-05T00:00:00Z'),
        empleado: { nombre: 'Luis', apellido: 'Quispe' },
      },
    ]);
    prisma.historial_planillas.findMany.mockResolvedValue([
      { empleado_id: 'empleado-2', periodo: '2026-11', estado: 'CONGELADO' },
    ]);

    // Act
    const resultado = await useCase.execute({ page: 1, limit: 20 });

    // Assert
    expect(resultado.data[0]).toEqual(
      expect.objectContaining({
        planilla_estado: 'CONGELADO',
        editable: false,
      })
    );
  });

  it('Debe aplicar los filtros de empleado, periodo, estado, tipo y búsqueda normalizada (EMP-F5)', async () => {
    // Arrange: el helper de búsqueda devuelve un único ID normalizado.
    prisma.novedad_planilla.count.mockResolvedValue(0);
    prisma.novedad_planilla.findMany.mockResolvedValue([]);
    prisma.$queryRaw.mockResolvedValue([{ id: 'empleado-1' }]);

    // Act
    await useCase.execute({
      empleado_id: 'empleado-1',
      periodo: '2026-11',
      estado: 'APROBADO',
      tipo: 'DESCUENTO_DSO',
      search: 'Núñez Demo',
    });

    // Assert: filtros combinados y búsqueda por tokens sin tildes.
    expect(prisma.$queryRaw.mock.calls[0][0].values).toEqual([
      '%nunez%',
      '%demo%',
    ]);
    expect(prisma.novedad_planilla.count).toHaveBeenCalledWith({
      where: {
        empleado_id: 'empleado-1',
        periodo: '2026-11',
        estado: 'APROBADO',
        tipo: 'DESCUENTO_DSO',
        AND: [{ empleado_id: { in: ['empleado-1'] } }],
      },
    });
  });

  it('Debe filtrar por los IDs normalizados cuando la búsqueda no envía empleado_id', async () => {
    // Arrange
    prisma.novedad_planilla.count.mockResolvedValue(0);
    prisma.novedad_planilla.findMany.mockResolvedValue([]);
    prisma.$queryRaw.mockResolvedValue([{ id: 'emp-demo' }]);

    // Act
    await useCase.execute({ search: 'Demo Contador' });

    // Assert
    expect(prisma.novedad_planilla.count).toHaveBeenCalledWith({
      where: { empleado_id: { in: ['emp-demo'] } },
    });
  });

  it('Debe validar el esquema de filtros con tipo y búsqueda', () => {
    // Arrange
    const valido = ListarNovedadesGlobalesQuerySchema.safeParse({
      tipo: 'DESCUENTO_AUTORIZADO',
      search: '  Ana ',
    });
    const tipoInvalido = ListarNovedadesGlobalesQuerySchema.safeParse({
      tipo: 'OTRO',
    });

    // Act y Assert
    expect(valido.success).toBe(true);
    expect(valido.data).toMatchObject({
      tipo: 'DESCUENTO_AUTORIZADO',
      search: 'Ana',
    });
    expect(tipoInvalido.success).toBe(false);
  });
});
