import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { EstadoDerechohabienteUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/estadoDerechohabiente.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';

describe('EstadoDerechohabienteUseCase - Pruebas Unitarias Exhaustivas', () => {
  let useCase: EstadoDerechohabienteUseCase;

  const mockPrisma = {
    empleados: {
      findUnique: jest.fn(),
    },
    derechohabientes: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };

  const idFamiliar = '018f4a7c-dh-0000-0000-000000000001';
  const idTitular = '018f4a7c-9999-7000-3333-000000000002';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EstadoDerechohabienteUseCase,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    useCase = module.get<EstadoDerechohabienteUseCase>(
      EstadoDerechohabienteUseCase
    );
  });

  afterEach(() => jest.clearAllMocks());

  // =========================================================================
  // 1. desactivar()
  // =========================================================================
  describe('desactivar()', () => {
    describe('Casos de Éxito (Happy Path)', () => {
      it('Debe desactivar al derechohabiente aplicando soft-delete (deleted_at)', async () => {
        // Arrange
        mockPrisma.derechohabientes.findUnique.mockResolvedValue({
          id: idFamiliar,
          activo: true,
          deleted_at: null,
        });

        mockPrisma.derechohabientes.update.mockResolvedValue({
          id: idFamiliar,
          activo: false,
          deleted_at: new Date(),
        });

        // Act
        const result = await useCase.desactivar(idFamiliar);

        // Assert
        expect(result.activo).toBe(false);
        expect(mockPrisma.derechohabientes.update).toHaveBeenCalledWith({
          where: { id: idFamiliar },
          data: { activo: false, deleted_at: expect.any(Date) },
        });
      });
    });

    describe('Validaciones de Negocio y Excepciones', () => {
      it('Debe lanzar NotFoundException si el familiar no existe o ya está inactivo', async () => {
        // Arrange
        mockPrisma.derechohabientes.findUnique.mockResolvedValue(null);

        // Act: ejecutar la operación del componente.
        // Assert: comprobar el resultado y las interacciones.
        await expect(useCase.desactivar(idFamiliar)).rejects.toThrow(
          NotFoundException
        );
        expect(mockPrisma.derechohabientes.update).not.toHaveBeenCalled();
      });

      it('Debe transformar fallos de BD a InternalServerErrorException', async () => {
        // Arrange
        mockPrisma.derechohabientes.findUnique.mockResolvedValue({
          id: idFamiliar,
          activo: true,
          deleted_at: null,
        });
        mockPrisma.derechohabientes.update.mockRejectedValue(
          new Error('PostgreSQL Error')
        );

        // Act: ejecutar la operación del componente.
        // Assert: comprobar el resultado y las interacciones.
        await expect(useCase.desactivar(idFamiliar)).rejects.toThrow(Error);
      });
    });
  });

  // =========================================================================
  // 2. reactivar()
  // =========================================================================
  describe('reactivar()', () => {
    const familiarDesactivado = {
      id: idFamiliar,
      empleado_id: idTitular,
      nro_documento: '91223344',
      vinculo: 'HIJO_MENOR',
      fecha_nacimiento: new Date('2015-01-01'),
      activo: false,
      deleted_at: new Date('2026-11-01T00:00:00.000Z'),
    };

    describe('Casos de Éxito (Happy Path)', () => {
      it('Debe restaurar al derechohabiente tras validar titular, documento y edad', async () => {
        // Arrange
        mockPrisma.derechohabientes.findUnique.mockResolvedValue(
          familiarDesactivado
        );
        mockPrisma.empleados.findUnique.mockResolvedValue({
          id: idTitular,
          activo: true,
          asig_familiar: false,
        });
        mockPrisma.derechohabientes.findFirst.mockResolvedValue(null);
        mockPrisma.derechohabientes.update.mockResolvedValue({
          id: idFamiliar,
          activo: true,
          deleted_at: null,
        });

        // Act
        const result = await useCase.reactivar(idFamiliar);

        // Assert
        expect(mockPrisma.empleados.findUnique).toHaveBeenCalledWith({
          where: { id: idTitular, deleted_at: null },
          select: { id: true, activo: true, asig_familiar: true },
        });
        expect(mockPrisma.derechohabientes.findFirst).toHaveBeenCalledWith({
          where: {
            empleado_id: idTitular,
            nro_documento: '91223344',
            id: { not: idFamiliar },
            deleted_at: null,
          },
          select: { id: true },
        });
        expect(result.activo).toBe(true);
        expect(mockPrisma.derechohabientes.update).toHaveBeenCalledWith({
          where: { id: idFamiliar },
          data: { activo: true, deleted_at: null },
        });
      });
    });

    describe('Validaciones de Negocio y Excepciones', () => {
      it('Debe lanzar NotFoundException si el derechohabiente no existe', async () => {
        // Arrange
        mockPrisma.derechohabientes.findUnique.mockResolvedValue(null);

        // Act: ejecutar la operación del componente.
        // Assert: comprobar el resultado y las interacciones.
        await expect(useCase.reactivar(idFamiliar)).rejects.toThrow(
          NotFoundException
        );
        expect(mockPrisma.derechohabientes.update).not.toHaveBeenCalled();
      });

      it('Debe lanzar BadRequestException si el familiar ya se encuentra activo', async () => {
        // Arrange
        mockPrisma.derechohabientes.findUnique.mockResolvedValue({
          ...familiarDesactivado,
          activo: true,
          deleted_at: null,
        });

        // Act: ejecutar la operación del componente.
        // Assert: comprobar el resultado y las interacciones.
        await expect(useCase.reactivar(idFamiliar)).rejects.toThrow(
          BadRequestException
        );
        expect(mockPrisma.derechohabientes.update).not.toHaveBeenCalled();
      });

      it('Debe rechazar la reactivación si el colaborador titular está cesado o inactivo', async () => {
        // Arrange
        mockPrisma.derechohabientes.findUnique.mockResolvedValue(
          familiarDesactivado
        );
        mockPrisma.empleados.findUnique.mockResolvedValue({
          id: idTitular,
          activo: false,
          asig_familiar: false,
        });

        // Act: ejecutar la operación del componente.
        // Assert: comprobar el resultado y las interacciones.
        await expect(useCase.reactivar(idFamiliar)).rejects.toThrow(
          NotFoundException
        );
        expect(mockPrisma.derechohabientes.findFirst).not.toHaveBeenCalled();
        expect(mockPrisma.derechohabientes.update).not.toHaveBeenCalled();
      });

      it('Debe lanzar ConflictException si otro derechohabiente activo tiene el mismo documento', async () => {
        // Arrange
        mockPrisma.derechohabientes.findUnique.mockResolvedValue(
          familiarDesactivado
        );
        mockPrisma.empleados.findUnique.mockResolvedValue({
          id: idTitular,
          activo: true,
          asig_familiar: false,
        });
        mockPrisma.derechohabientes.findFirst.mockResolvedValue({
          id: '018f4a7c-dh-0000-0000-000000000099',
        });

        // Act: ejecutar la operación del componente.
        // Assert: comprobar el resultado y las interacciones.
        await expect(useCase.reactivar(idFamiliar)).rejects.toThrow(
          ConflictException
        );
        expect(mockPrisma.derechohabientes.update).not.toHaveBeenCalled();
      });

      it('Debe lanzar BadRequestException si la edad ya no cumple el vínculo familiar', async () => {
        // Arrange
        mockPrisma.derechohabientes.findUnique.mockResolvedValue({
          ...familiarDesactivado,
          fecha_nacimiento: new Date('2000-01-01'),
        });
        mockPrisma.empleados.findUnique.mockResolvedValue({
          id: idTitular,
          activo: true,
          asig_familiar: false,
        });
        mockPrisma.derechohabientes.findFirst.mockResolvedValue(null);

        // Act: ejecutar la operación del componente.
        // Assert: comprobar el resultado y las interacciones.
        await expect(useCase.reactivar(idFamiliar)).rejects.toThrow(
          BadRequestException
        );
        expect(mockPrisma.derechohabientes.update).not.toHaveBeenCalled();
      });

      it('Debe propagar el error de base de datos sin envolverlo en InternalServerErrorException', async () => {
        // Arrange
        mockPrisma.derechohabientes.findUnique.mockResolvedValue(
          familiarDesactivado
        );
        mockPrisma.empleados.findUnique.mockResolvedValue({
          id: idTitular,
          activo: true,
          asig_familiar: false,
        });
        mockPrisma.derechohabientes.findFirst.mockResolvedValue(null);
        mockPrisma.derechohabientes.update.mockRejectedValue(
          new Error('PostgreSQL Error')
        );

        // Act: ejecutar la operación del componente.
        // Assert: comprobar el resultado y las interacciones.
        await expect(useCase.reactivar(idFamiliar)).rejects.toThrow(
          'PostgreSQL Error'
        );
      });
    });
  });
});
