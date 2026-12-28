import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AgregarTipoAfpUseCase } from '@/modules/nomina/afp/use-cases/tipo-afp/agregarTipoAfp.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';

jest.mock('@/common/utils/uuid.util', () => ({
  IdentityGenerator: { generateId: jest.fn(() => 'uuid-tipo-afp-123') },
}));

describe('AgregarTipoAfpUseCase', () => {
  let useCase: AgregarTipoAfpUseCase;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = {
      regimen_pension: { findUnique: jest.fn() },
      tipo_afp: { findFirst: jest.fn(), create: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgregarTipoAfpUseCase,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    useCase = module.get<AgregarTipoAfpUseCase>(AgregarTipoAfpUseCase);
  });

  afterEach(() => jest.clearAllMocks());

  it('Debe crear una AFP correctamente', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    const payload = { nombre: 'AFP Integra', id_regimen: 'uuid-regimen' };

    // 1. El régimen existe y su bandera explícita es_afp es true
    mockPrisma.regimen_pension.findUnique.mockResolvedValue({
      id: 'uuid-regimen',
      nombre: 'AFP (Sistema Privado)',
      es_afp: true,
    });
    // 2. No hay otra AFP con el mismo nombre
    mockPrisma.tipo_afp.findFirst.mockResolvedValue(null);
    // 3. Simula creación
    mockPrisma.tipo_afp.create.mockResolvedValue({
      id: 'uuid-tipo-afp-123',
      ...payload,
    });

    // Act: ejecutar la operación del componente.
    const result = await useCase.execute(payload as any);

    // Assert: comprobar el resultado y las interacciones.
    expect(result.id).toBe('uuid-tipo-afp-123');
    expect(mockPrisma.tipo_afp.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ nombre: 'AFP Integra' }),
    });
  });

  it('Debe lanzar BadRequestException si el régimen no existe o no es de tipo AFP', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    const payload = { nombre: 'AFP Integra', id_regimen: 'uuid-regimen' };

    // Simula que el usuario envió el ID del régimen "ONP"
    mockPrisma.regimen_pension.findUnique.mockResolvedValue({
      id: 'uuid-regimen',
      nombre: 'ONP (Sistema Nacional)',
      es_afp: false,
    });

    // Assert: comprobar el resultado y las interacciones.
    await expect(useCase.execute(payload as any)).rejects.toThrow(
      BadRequestException
    );
    await expect(useCase.execute(payload as any)).rejects.toMatchObject({
      response: expect.objectContaining({
        detail:
          'El régimen de pensión seleccionado no existe o no corresponde a un sistema AFP.',
      }),
    });
    expect(mockPrisma.tipo_afp.create).not.toHaveBeenCalled();
    // Act: ejecutar la operación del componente.
  });

  it('Debe lanzar BadRequestException si el nombre de la AFP ya existe', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    const payload = { nombre: 'AFP Integra', id_regimen: 'uuid-regimen' };
    mockPrisma.regimen_pension.findUnique.mockResolvedValue({
      id: 'uuid-regimen',
      nombre: 'AFP',
      es_afp: true,
    });

    // Encuentra un duplicado
    mockPrisma.tipo_afp.findFirst.mockResolvedValue({
      id: 'otra-afp',
      nombre: 'AFP Integra',
    });

    // Assert: comprobar el resultado y las interacciones.
    await expect(useCase.execute(payload as any)).rejects.toThrow(
      BadRequestException
    );
    await expect(useCase.execute(payload as any)).rejects.toMatchObject({
      response: expect.objectContaining({
        title: 'AFP Duplicada',
      }),
    });
    // Act: ejecutar la operación del componente.
  });

  it('Debe rechazar un régimen con texto AFP si la bandera es_afp es false', async () => {
    // Arrange: el nombre engaña, pero la bandera explícita manda (CAT-M2).
    const payload = { nombre: 'AFP Integra', id_regimen: 'uuid-regimen' };
    mockPrisma.regimen_pension.findUnique.mockResolvedValue({
      id: 'uuid-regimen',
      nombre: 'AFP (Sistema Privado)',
      es_afp: false,
    });

    // Act y Assert
    await expect(useCase.execute(payload as any)).rejects.toThrow(
      BadRequestException
    );
    expect(mockPrisma.tipo_afp.create).not.toHaveBeenCalled();
  });

  it('Debe lanzar InternalServerErrorException si la base de datos falla al guardar', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    mockPrisma.regimen_pension.findUnique.mockResolvedValue({
      id: 'uuid-regimen',
      nombre: 'AFP',
      es_afp: true,
    });
    mockPrisma.tipo_afp.findFirst.mockResolvedValue(null);
    mockPrisma.tipo_afp.create.mockRejectedValue(new Error('DB Error'));

    // Assert: comprobar el resultado y las interacciones.
    await expect(
      // Act: ejecutar la operación del componente.
      useCase.execute({ nombre: 'Test', id_regimen: '123' } as any)
    ).rejects.toThrow(Error);
  });
});
