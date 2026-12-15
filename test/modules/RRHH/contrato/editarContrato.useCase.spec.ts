//test/modules/RRHH/contrato/editarContrato.useCase.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { EditarContratoUseCase } from '@/modules/RRHH/contrato/use-cases/editarContrato.useCase';
import { EditarContratoDto } from '@jyp/shared-contracts';

/**
 * Pruebas unitarias para el caso de uso EditarContratoUseCase.
 * Verifican edición sin PDF, bloqueo de PDF firmado, prohibición de cambiar estado
 * y validación estricta de fecha_inicio <= fecha_fin (CON-F2).
 */
describe('EditarContratoUseCase - Pruebas Unitarias Exhaustivas', () => {
  let useCase: EditarContratoUseCase;
  let prismaService: PrismaService;

  const mockContratoId = '018f4a3c-7b2a-7123-8901-0123456789ad';

  const dtoEditar: EditarContratoDto = {
    tipo_modalidad: 'SUPLENCIA',
    fecha_fin: '2027-01-31',
    observacion: 'Cambio de modalidad laboral',
  };

  const mockPrismaService = {
    contratos: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EditarContratoUseCase,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    useCase = module.get<EditarContratoUseCase>(EditarContratoUseCase);
    prismaService = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('execute()', () => {
    it('Debe permitir la edición cuando el contrato no está sellado (url === null)', async () => {
      // Arrange
      const mockContrato = {
        id: mockContratoId,
        url: null,
        deleted_at: null,
      };
      mockPrismaService.contratos.findUnique.mockResolvedValue(mockContrato);
      mockPrismaService.contratos.update.mockResolvedValue({
        ...mockContrato,
        ...dtoEditar,
      });

      // Act
      const result = await useCase.execute(mockContratoId, dtoEditar);

      // Assert
      expect(prismaService.contratos.update).toHaveBeenCalledWith({
        where: { id: mockContratoId },
        data: expect.objectContaining({ tipo_modalidad: 'SUPLENCIA' }),
      });
      expect(result.tipo_modalidad).toBe('SUPLENCIA');
    });

    it('Debe rechazar con BadRequestException si el contrato ya posee PDF (url !== null)', async () => {
      // Arrange
      mockPrismaService.contratos.findUnique.mockResolvedValue({
        id: mockContratoId,
        url: '/archivos/contratos/12345.pdf',
        deleted_at: null,
      });

      // Act y Assert
      await expect(useCase.execute(mockContratoId, dtoEditar)).rejects.toThrow(
        new BadRequestException(
          'El contrato ya cuenta con un documento PDF firmado y sellado. No es editable.'
        )
      );
      expect(prismaService.contratos.update).not.toHaveBeenCalled();
    });

    it('Debe rechazar el cambio directo de estado en la edición', async () => {
      // Arrange: el cliente intenta cambiar el estado aunque no pertenece al DTO de edición.
      const dtoConEstado = {
        observacion: 'Intento de anulación',
        estado: 'ANULADO',
      } as unknown as EditarContratoDto;

      // Act y Assert: se rechaza antes de actualizar el contrato.
      await expect(
        useCase.execute(mockContratoId, dtoConEstado)
      ).rejects.toThrow(BadRequestException);
      expect(prismaService.contratos.findUnique).not.toHaveBeenCalled();
      expect(prismaService.contratos.update).not.toHaveBeenCalled();
    });

    it('Debe rechazar una edición con fecha_inicio posterior a la fecha_fin resultante', async () => {
      // Arrange: el contrato a plazo termina el 31-12-2026 y se intenta mover el inicio a 2027.
      mockPrismaService.contratos.findUnique.mockResolvedValue({
        id: mockContratoId,
        url: null,
        deleted_at: null,
        tipo_modalidad: 'PLAZO_FIJO',
        fecha_inicio: new Date('2026-01-01'),
        fecha_fin: new Date('2026-12-31'),
      });

      // Act y Assert
      await expect(
        useCase.execute(mockContratoId, { fecha_inicio: '2027-01-15' })
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          detail:
            'La fecha de inicio no puede ser posterior a la fecha de fin.',
        }),
      });
      expect(prismaService.contratos.update).not.toHaveBeenCalled();
    });

    it('Debe aceptar una edición cuando fecha_inicio y fecha_fin son iguales en contrato a plazo', async () => {
      // Arrange: rango de un solo día es válido porque inicio <= fin.
      mockPrismaService.contratos.findUnique.mockResolvedValue({
        id: mockContratoId,
        url: null,
        deleted_at: null,
        tipo_modalidad: 'PLAZO_FIJO',
        fecha_inicio: new Date('2026-01-01'),
        fecha_fin: new Date('2026-12-31'),
      });
      mockPrismaService.contratos.update.mockResolvedValue({
        id: mockContratoId,
        fecha_inicio: new Date('2027-01-15'),
        fecha_fin: new Date('2027-01-15'),
      });

      // Act
      const result = await useCase.execute(mockContratoId, {
        fecha_inicio: '2027-01-15',
        fecha_fin: '2027-01-15',
      });

      // Assert
      expect(prismaService.contratos.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            fecha_inicio: expect.any(Date),
            fecha_fin: expect.any(Date),
          }),
        })
      );
      expect(result.fecha_fin).toEqual(new Date('2027-01-15'));
    });

    it('Debe lanzar NotFoundException si el contrato no existe o fue deshabilitado', async () => {
      // Arrange
      mockPrismaService.contratos.findUnique.mockResolvedValue(null);

      // Act y Assert
      await expect(useCase.execute(mockContratoId, dtoEditar)).rejects.toThrow(
        new NotFoundException(
          'El contrato especificado no existe o ha sido eliminado.'
        )
      );
    });

    it('Debe retornar InternalServerErrorException ante fallos al guardar en base de datos', async () => {
      // Arrange
      mockPrismaService.contratos.findUnique.mockResolvedValue({
        id: mockContratoId,
        url: null,
        deleted_at: null,
      });
      mockPrismaService.contratos.update.mockRejectedValue(
        new Error('PostgreSQL Driver Error')
      );

      // Act y Assert
      await expect(useCase.execute(mockContratoId, dtoEditar)).rejects.toThrow(
        Error
      );
    });

    it('Debe rechazar una modalidad fuera del catálogo sin actualizar', async () => {
      // Arrange
      mockPrismaService.contratos.findUnique.mockResolvedValue({
        id: mockContratoId,
        url: null,
        deleted_at: null,
      });
      const dtoInvalido = {
        tipo_modalidad: 'INDETERMINADO',
      } as EditarContratoDto;

      // Act y Assert
      await expect(
        useCase.execute(mockContratoId, dtoInvalido)
      ).rejects.toThrow(BadRequestException);
      expect(prismaService.contratos.update).not.toHaveBeenCalled();
    });
  });
});
