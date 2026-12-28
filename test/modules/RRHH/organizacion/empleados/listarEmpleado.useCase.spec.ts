// Actualización de esta prueba: Arrange prepara datos y mocks; Act ejecuta la operación; Assert comprueba el resultado y sus efectos. Se conservan los comentarios originales.
// Actualización AAA: Arrange prepara mocks del contrato actual; Act ejecuta el caso; Assert verifica su resultado.
//test/modules/RRHH/organizacion/empleados/listarEmpleado.useCase.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ListarEmpleadosUseCase } from '@/modules/RRHH/organizacion/use-cases/empleado/listarEmpleados.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';

/**
 * Pruebas unitarias para el caso de uso ListarEmpleadosUseCase.
 * Se utiliza Jest para simular las dependencias y verificar el comportamiento del caso de uso.
 * Se mockea el servicio PrismaService para evitar interacciones reales con la base de datos.
 * Esto permite probar únicamente la lógica del caso de uso y su interacción con PrismaService.
 */
describe('ListarEmpleadosUseCase', () => {
  let useCase: ListarEmpleadosUseCase;
  let mockPrisma: any;

  //Configuración inicial antes de cada prueba
  beforeEach(async () => {
    mockPrisma = {
      empleados: { count: jest.fn(), findMany: jest.fn() },
      $queryRaw: jest.fn(),
      $transaction: jest.fn(async (queries) => Promise.all(queries)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ListarEmpleadosUseCase,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    useCase = module.get<ListarEmpleadosUseCase>(ListarEmpleadosUseCase);
  });

  afterEach(() => jest.clearAllMocks());

  it('Debe listar empleados con paginación correctamente', async () => {
    // Arrange: Simulamos la respuesta de Prisma para contar y listar empleados
    const mockEmpleados = [
      {
        id: '1',
        nombre: 'Juan',
        apellido: 'Pérez',
        activo: true,
        estado_laboral: 'ACTIVO',
        jornada: null,
        jornadas_asistencia: [],
      },
      {
        id: '2',
        nombre: 'Ana',
        apellido: 'Díaz',
        activo: true,
        estado_laboral: 'ACTIVO',
        jornada: null,
        jornadas_asistencia: [],
      },
    ];
    mockPrisma.empleados.count.mockResolvedValue(15);
    mockPrisma.empleados.findMany.mockResolvedValue(mockEmpleados);

    // Act: Ejecutamos el caso de uso con parámetros de paginación
    const result = await useCase.execute({ page: 2, limit: 10 });

    // Assert: Verificamos que la respuesta sea la esperada y que Prisma haya sido llamado correctamente
    expect(result.data).toEqual([
      {
        id: '1',
        nombre_completo: 'Juan Pérez',
        activo: true,
        estado_laboral: 'ACTIVO',
        jornada: null,
        acciones: {
          editar: null,
          desactivar: null,
          reactivar: 'El colaborador ya se encuentra activo.',
          cambiar_estado: null,
          registrar_derechohabiente: null,
        },
      },
      {
        id: '2',
        nombre_completo: 'Ana Díaz',
        activo: true,
        estado_laboral: 'ACTIVO',
        jornada: null,
        acciones: {
          editar: null,
          desactivar: null,
          reactivar: 'El colaborador ya se encuentra activo.',
          cambiar_estado: null,
          registrar_derechohabiente: null,
        },
      },
    ]);
    expect(result.meta.total).toBe(15);
    expect(result.meta.totalPages).toBe(2);
    expect(mockPrisma.empleados.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        orderBy: { apellido: 'asc' },
      })
    );
  });

  it('Debe aplicar los filtros dinámicos correctamente (area_id, cargo_id, activo)', async () => {
    // Arrange: Simulamos la respuesta de Prisma para contar y listar empleados con filtros
    mockPrisma.empleados.count.mockResolvedValue(1);
    mockPrisma.empleados.findMany.mockResolvedValue([]);

    // Act: Ejecutamos el caso de uso con filtros específicos
    await useCase.execute({
      page: 1,
      limit: 10,
      area_id: 'area-1',
      cargo_id: 'cargo-1',
      activo: true,
    });

    // Assert: Verificamos que Prisma haya sido llamado con los filtros correctos
    expect(mockPrisma.empleados.count).toHaveBeenCalledWith({
      where: {
        OR: [
          { deleted_at: null },
          { estado_laboral: { in: ['CESADO', 'DESPEDIDO'] } },
        ],
        area_id: 'area-1',
        cargo_id: 'cargo-1',
        activo: true,
      },
    });
  });

  it('Debe filtrar por jornada vigente usando la fecha de Lima', async () => {
    // Arrange: la jornada se resuelve por consulta lateral sobre asistencia_jornada.
    mockPrisma.$queryRaw = jest.fn().mockResolvedValue([{ id: 'empleado-1' }]);
    mockPrisma.empleados.count.mockResolvedValue(1);
    mockPrisma.empleados.findMany.mockResolvedValue([]);

    // Act: listar empleados por jornada.
    await useCase.execute({ page: 1, limit: 10, jornada_id: 'jornada-1' });

    // Assert: el filtro usa los ids vigentes y no el campo histórico del legajo.
    expect(mockPrisma.$queryRaw).toHaveBeenCalled();
    expect(mockPrisma.empleados.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: { in: ['empleado-1'] },
      }) as unknown,
    });
  });

  it('Debe aplicar la búsqueda normalizada y los valores por defecto de paginación (EMP-F5)', async () => {
    // Arrange: búsqueda por documento y estado laboral; el helper SQL devuelve el ID coincidente.
    mockPrisma.empleados.count.mockResolvedValue(0);
    mockPrisma.empleados.findMany.mockResolvedValue([]);
    mockPrisma.$queryRaw.mockResolvedValue([{ id: 'emp-busca' }]);

    // Act: listar sin página ni límite explícitos.
    const resultado = await useCase.execute({
      search: '  09900001 ',
      estado_laboral: 'ACTIVO',
    } as never);

    // Assert: la búsqueda se traduce a IDs normalizados y pagina desde la primera página.
    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(mockPrisma.$queryRaw.mock.calls[0][0].values).toEqual(['%09900001%']);
    expect(mockPrisma.empleados.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 0,
        take: 20,
        where: expect.objectContaining({
          estado_laboral: 'ACTIVO',
          id: { in: ['emp-busca'] },
        }) as unknown,
      })
    );
    expect(resultado.meta.page).toBe(1);
    expect(resultado.meta.limit).toBe(20);
  });

  it('Debe priorizar la jornada vigente al obtener la ficha del colaborador', async () => {
    // Arrange: el legajo tiene una jornada histórica y otra vigente.
    mockPrisma.empleados.findUnique = jest.fn().mockResolvedValue({
      id: 'empleado-1',
      nombre: 'Ana',
      apellido: 'Ramos',
      deleted_at: null,
      estado_laboral: 'ACTIVO',
      jornada: { id: 'jornada-historica', nombre: 'Antigua' },
    });
    mockPrisma.asistencia_jornada = {
      findFirst: jest.fn().mockResolvedValue({
        jornada: { id: 'jornada-vigente', nombre: 'Actual' },
      }),
    };

    // Act: obtener la ficha.
    const resultado = await useCase.obtenerPorId('empleado-1');

    // Assert: devuelve la jornada vigente y el nombre completo.
    expect(resultado.nombre_completo).toBe('Ana Ramos');
    expect(resultado.jornada).toEqual({
      id: 'jornada-vigente',
      nombre: 'Actual',
    });
  });

  it('Debe responder 404 al obtener un colaborador inexistente', async () => {
    // Arrange: el identificador no existe.
    mockPrisma.empleados.findUnique = jest.fn().mockResolvedValue(null);

    // Act: obtener la ficha.
    const operacion = useCase.obtenerPorId('empleado-inexistente');

    // Assert: se informa recurso no encontrado sin consultar la jornada.
    await expect(operacion).rejects.toThrow('Colaborador no encontrado.');
  });

  it('Debe propagar el fallo de la base de datos al listar', async () => {
    // Arrange: la consulta principal falla.
    mockPrisma.empleados.count.mockRejectedValue(new Error('conexión perdida'));

    // Act: listar empleados.
    const operacion = useCase.execute({ page: 1, limit: 10 });

    // Assert: el error original llega al filtro global.
    await expect(operacion).rejects.toThrow('conexión perdida');
  });
});
