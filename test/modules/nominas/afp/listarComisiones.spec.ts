import { Test, TestingModule } from '@nestjs/testing';
import { ListarComisionesUseCase } from '@/modules/nomina/afp/use-cases/comision/listarComision.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';

describe('ListarComisionesUseCase', () => {
  let useCase: ListarComisionesUseCase;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = {
      comisiones_afp: { count: jest.fn(), findMany: jest.fn() },
      $transaction: jest.fn(async (queries) => Promise.all(queries)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ListarComisionesUseCase,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    useCase = module.get<ListarComisionesUseCase>(ListarComisionesUseCase);
  });

  afterEach(() => jest.clearAllMocks());

  it('Debe listar las comisiones paginadas correctamente', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    mockPrisma.comisiones_afp.count.mockResolvedValue(10);
    mockPrisma.comisiones_afp.findMany.mockResolvedValue([{ id: 'com-1' }]);

    // Act: ejecutar la operación del componente.
    const result = await useCase.listar({ page: 2, limit: 5 } as any);

    // Assert: comprobar el resultado y las interacciones.
    expect(result.data).toHaveLength(1);
    expect(result.meta.totalPages).toBe(2);
    expect(mockPrisma.comisiones_afp.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 5,
        take: 5,
        orderBy: { periodo_inicio: 'desc' },
      })
    );
  });

  it('Debe aplicar el filtro "solo_vigentes" consultando donde periodo_final sea NULL', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    mockPrisma.comisiones_afp.count.mockResolvedValue(2);
    mockPrisma.comisiones_afp.findMany.mockResolvedValue([]);

    // Act: ejecutar la operación del componente.
    await useCase.listar({ page: 1, limit: 10, solo_vigentes: true } as any);

    // Verificamos que se haya pasado la instrucción correcta a Prisma
    // Assert: comprobar el resultado y las interacciones.
    expect(mockPrisma.comisiones_afp.count).toHaveBeenCalledWith({
      where: { periodo_final: null },
    });
  });
});
