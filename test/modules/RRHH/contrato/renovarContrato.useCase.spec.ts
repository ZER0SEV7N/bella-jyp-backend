//test/modules/RRHH/contrato/renovarContrato.useCase.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { RenovarContratoUseCase } from '@/modules/RRHH/contrato/use-cases/renovarContrato.useCase';
import { RenovarContratoDto } from '@jyp/shared-contracts';
import { IdentityGenerator } from '@/common/utils/uuid.util';

/**
 * Pruebas unitarias para el caso de uso RenovarContratoUseCase.
 * Verifican la renovación transaccional y las reglas CON-F2: solo contratos VIGENTE
 * y nueva fecha de inicio estrictamente posterior al fin anterior.
 */
describe('RenovarContratoUseCase - Pruebas Unitarias Exhaustivas', () => {
  let useCase: RenovarContratoUseCase;
  let prismaService: PrismaService;

  const mockContratoId = '018f4a3c-7b2a-7123-8901-0123456789ad';
  const mockEmpleadoId = '018f4a3c-7b2a-7123-8901-0123456789ab';

  const dtoRenovar: RenovarContratoDto = {
    fecha_inicio: '2026-07-01',
    fecha_fin: '2026-12-31',
    tipo_modalidad: 'NECESIDAD_DEL_MERCADO',
    observacion: 'Renovación por desempeño',
  };

  const contratoVigenteBase = {
    id: mockContratoId,
    empleado_id: mockEmpleadoId,
    estado: 'VIGENTE',
    tipo_modalidad: 'PLAZO_FIJO',
    fecha_inicio: new Date('2026-01-01'),
    fecha_fin: new Date('2026-06-30'),
    deleted_at: null,
    empleados: { activo: true },
  };

  const mockPrismaService = {
    contratos: {
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    $transaction: jest.fn((trabajo) =>
      typeof trabajo === 'function'
        ? trabajo(mockPrismaService)
        : Promise.all(trabajo)
    ),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RenovarContratoUseCase,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    useCase = module.get<RenovarContratoUseCase>(RenovarContratoUseCase);
    prismaService = module.get<PrismaService>(PrismaService);
    mockPrismaService.$transaction.mockImplementation((trabajo) =>
      typeof trabajo === 'function'
        ? trabajo(mockPrismaService)
        : Promise.all(trabajo)
    );
  });

  afterEach(() => jest.clearAllMocks());

  describe('execute()', () => {
    it('Debe renovar un contrato VIGENTE en transacción y retornar el nuevo contrato', async () => {
      // Arrange
      const nuevoContratoUuid = IdentityGenerator.generateId();
      mockPrismaService.contratos.findUnique.mockResolvedValue(
        contratoVigenteBase
      );
      mockPrismaService.contratos.update.mockResolvedValue({
        id: mockContratoId,
        estado: 'RENOVADO',
      });
      mockPrismaService.contratos.create.mockReturnValue({
        id: nuevoContratoUuid,
        empleado_id: mockEmpleadoId,
        estado: 'VIGENTE',
      });

      // Act
      const result = await useCase.execute(mockContratoId, dtoRenovar);

      // Assert
      expect(prismaService.$transaction).toHaveBeenCalled();
      expect(prismaService.contratos.update).toHaveBeenCalledWith({
        where: { id: mockContratoId },
        data: { estado: 'RENOVADO' },
      });
      expect(prismaService.contratos.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            contrato_origen_id: mockContratoId,
            fecha_inicio: expect.any(Date),
            estado: 'VIGENTE',
          }),
        })
      );
      expect(result.id).toBe(nuevoContratoUuid);
    });

    it('Debe rechazar la renovación si el empleado asociado está cesado (activo === false)', async () => {
      // Arrange
      mockPrismaService.contratos.findUnique.mockResolvedValue({
        ...contratoVigenteBase,
        empleados: { activo: false },
      });

      // Act y Assert
      await expect(useCase.execute(mockContratoId, dtoRenovar)).rejects.toThrow(
        new BadRequestException(
          'No se puede prorrogar un contrato para un colaborador inactivo o cesado.'
        )
      );
    });

    it('Debe rechazar la renovación de un contrato FINALIZADO', async () => {
      // Arrange
      mockPrismaService.contratos.findUnique.mockResolvedValue({
        ...contratoVigenteBase,
        estado: 'FINALIZADO',
      });

      // Act y Assert
      await expect(useCase.execute(mockContratoId, dtoRenovar)).rejects.toThrow(
        BadRequestException
      );
      expect(prismaService.$transaction).not.toHaveBeenCalled();
      expect(prismaService.contratos.create).not.toHaveBeenCalled();
    });

    it('Debe rechazar la renovación de un contrato ya RENOVADO con su mensaje de adenda previa', async () => {
      // Arrange
      mockPrismaService.contratos.findUnique.mockResolvedValue({
        ...contratoVigenteBase,
        estado: 'RENOVADO',
      });

      // Act y Assert
      await expect(useCase.execute(mockContratoId, dtoRenovar)).rejects.toThrow(
        'Este contrato ya fue renovado previamente por otra adenda.'
      );
      expect(prismaService.$transaction).not.toHaveBeenCalled();
    });

    it('Debe rechazar una renovación solapada cuya nueva fecha_inicio no supera el fin anterior', async () => {
      // Arrange: el contrato anterior termina el 30-06-2026 y la prórroga empieza el 15-06-2026.
      mockPrismaService.contratos.findUnique.mockResolvedValue(
        contratoVigenteBase
      );

      // Act y Assert
      await expect(
        useCase.execute(mockContratoId, {
          ...dtoRenovar,
          fecha_inicio: '2026-06-15',
        })
      ).rejects.toThrow(
        'La fecha de inicio de la prórroga debe ser posterior a la fecha de fin del contrato anterior.'
      );
      expect(prismaService.$transaction).not.toHaveBeenCalled();
    });

    it('Debe rechazar una prórroga que inicia el mismo día del fin anterior', async () => {
      // Arrange: debe ser estrictamente posterior, no basta igualar la fecha de fin.
      mockPrismaService.contratos.findUnique.mockResolvedValue(
        contratoVigenteBase
      );

      // Act y Assert
      await expect(
        useCase.execute(mockContratoId, {
          ...dtoRenovar,
          fecha_inicio: '2026-06-30',
        })
      ).rejects.toThrow(BadRequestException);
      expect(prismaService.$transaction).not.toHaveBeenCalled();
    });

    it('Debe lanzar NotFoundException si el contrato a renovar no existe o está eliminado', async () => {
      // Arrange
      mockPrismaService.contratos.findUnique.mockResolvedValue(null);

      // Act y Assert
      await expect(useCase.execute(mockContratoId, dtoRenovar)).rejects.toThrow(
        new NotFoundException(
          'El contrato previo a renovar no existe o ha sido eliminado.'
        )
      );
    });

    it('Debe abortar la transacción y propagar el error en caso de fallo transaccional', async () => {
      // Arrange
      mockPrismaService.contratos.findUnique.mockResolvedValue(
        contratoVigenteBase
      );
      mockPrismaService.$transaction.mockRejectedValue(
        new Error('Transaction Aborted')
      );

      // Act y Assert
      await expect(useCase.execute(mockContratoId, dtoRenovar)).rejects.toThrow(
        Error
      );
    });

    it('Debe rechazar la renovación con una modalidad fuera del catálogo', async () => {
      // Arrange
      mockPrismaService.contratos.findUnique.mockResolvedValue(
        contratoVigenteBase
      );
      const dtoInvalido = {
        ...dtoRenovar,
        tipo_modalidad: 'INDETERMINADO',
      } as RenovarContratoDto;

      // Act y Assert
      await expect(
        useCase.execute(mockContratoId, dtoInvalido)
      ).rejects.toThrow(BadRequestException);
      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
    });
  });
});
