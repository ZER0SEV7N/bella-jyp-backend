//test/modules/RRHH/contrato/anularContrato.useCase.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { AnularContratoUseCase } from '@/modules/RRHH/contrato/use-cases/anularContrato.useCase';

/**
 * Pruebas unitarias para el caso de uso AnularContratoUseCase.
 * Verifican la baja lógica, el bloqueo con PDF firmado y la reversión del contrato origen
 * a VIGENTE al anular una prórroga (CON-F2).
 */
describe('AnularContratoUseCase', () => {
  let useCase: AnularContratoUseCase;
  let prismaService: PrismaService;

  const mockContratoId = '018f4a3c-7b2a-7123-8901-0123456789ad';
  const mockOrigenId = '018f4a3c-7b2a-7123-8901-0123456789a0';

  const mockPrisma = {
    contratos: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnularContratoUseCase,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    useCase = module.get<AnularContratoUseCase>(AnularContratoUseCase);
    prismaService = module.get<PrismaService>(PrismaService);
    mockPrisma.$transaction.mockImplementation((cb) => cb(mockPrisma));
  });

  afterEach(() => jest.clearAllMocks());

  describe('execute', () => {
    it('Debe anular un contrato VIGENTE estableciendo ANULADO y la fecha de borrado lógico', async () => {
      // Arrange
      const mockContrato = {
        id: mockContratoId,
        empleado_id: '018f4a3c-7b2a-7123-8901-0123456789ab',
        estado: 'VIGENTE',
        url: null,
        contrato_origen_id: null,
        deleted_at: null,
      };
      const fechaBaja = new Date().toISOString();
      mockPrisma.contratos.findUnique.mockResolvedValue(mockContrato);
      mockPrisma.contratos.update.mockResolvedValue({
        ...mockContrato,
        estado: 'ANULADO',
        deleted_at: fechaBaja,
      });

      // Act
      const result = await useCase.execute(mockContratoId);

      // Assert
      expect(prismaService.contratos.findUnique).toHaveBeenCalledWith({
        where: { id: mockContratoId },
      });
      expect(prismaService.contratos.update).toHaveBeenCalledTimes(1);
      expect(prismaService.contratos.update).toHaveBeenCalledWith({
        where: { id: mockContratoId },
        data: { deleted_at: expect.any(Date), estado: 'ANULADO' },
      });
      expect(result.deleted_at).toEqual(fechaBaja);
    });

    it('Debe rechazar la anulación si el contrato tiene un PDF firmado adjunto', async () => {
      // Arrange: el contrato ya cuenta con archivo PDF.
      mockPrisma.contratos.findUnique.mockResolvedValue({
        id: mockContratoId,
        estado: 'VIGENTE',
        url: '/archivos/contratos/firmado.pdf',
        contrato_origen_id: null,
        deleted_at: null,
      });

      // Act y Assert
      await expect(useCase.execute(mockContratoId)).rejects.toThrow(
        BadRequestException
      );
      expect(prismaService.$transaction).not.toHaveBeenCalled();
      expect(prismaService.contratos.update).not.toHaveBeenCalled();
    });

    it('Debe devolver el contrato origen a VIGENTE al anular una prórroga en la misma transacción', async () => {
      // Arrange: el contrato anulado es una prórroga enlazada a un contrato origen RENOVADO.
      mockPrisma.contratos.findUnique.mockResolvedValue({
        id: mockContratoId,
        estado: 'VIGENTE',
        url: null,
        contrato_origen_id: mockOrigenId,
        deleted_at: null,
      });
      mockPrisma.contratos.update
        .mockResolvedValueOnce({
          id: mockContratoId,
          estado: 'ANULADO',
          deleted_at: new Date(),
        })
        .mockResolvedValueOnce({ id: mockOrigenId, estado: 'VIGENTE' });

      // Act
      const result = await useCase.execute(mockContratoId);

      // Assert: ambas actualizaciones ocurren dentro de la misma transacción.
      expect(prismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(prismaService.contratos.update).toHaveBeenNthCalledWith(1, {
        where: { id: mockContratoId },
        data: { estado: 'ANULADO', deleted_at: expect.any(Date) },
      });
      expect(prismaService.contratos.update).toHaveBeenNthCalledWith(2, {
        where: { id: mockOrigenId },
        data: { estado: 'VIGENTE' },
      });
      expect(result.estado).toBe('ANULADO');
    });

    it('Debe rechazar la anulación de un contrato en estado terminal distinto de VIGENTE', async () => {
      // Arrange
      mockPrisma.contratos.findUnique.mockResolvedValue({
        id: mockContratoId,
        estado: 'FINALIZADO',
        url: null,
        contrato_origen_id: null,
        deleted_at: null,
      });

      // Act y Assert
      await expect(useCase.execute(mockContratoId)).rejects.toThrow(
        'No se puede anular un contrato en estado FINALIZADO.'
      );
      expect(prismaService.contratos.update).not.toHaveBeenCalled();
    });

    it('Debe lanzar NotFoundException si el contrato no existe en la BD', async () => {
      // Arrange
      mockPrisma.contratos.findUnique.mockResolvedValue(null);

      // Act y Assert
      await expect(useCase.execute(mockContratoId)).rejects.toThrow(
        new NotFoundException('Contrato no encontrado o ya anulado.')
      );
    });

    it('Debe rechazar con NotFoundException si el contrato ya se encontraba deshabilitado', async () => {
      // Arrange
      mockPrisma.contratos.findUnique.mockResolvedValue({
        id: mockContratoId,
        deleted_at: new Date('2026-01-01'),
      });

      // Act y Assert
      await expect(useCase.execute(mockContratoId)).rejects.toThrow(
        new NotFoundException('Contrato no encontrado o ya anulado.')
      );
      expect(prismaService.contratos.update).not.toHaveBeenCalled();
    });

    it('Debe propagar errores imprevistos del motor de base de datos', async () => {
      // Arrange
      mockPrisma.contratos.findUnique.mockResolvedValue({
        id: mockContratoId,
        estado: 'VIGENTE',
        url: null,
        contrato_origen_id: null,
        deleted_at: null,
      });
      mockPrisma.contratos.update.mockRejectedValue(
        new Error('PostgreSQL Lock Timeout')
      );

      // Act y Assert
      await expect(useCase.execute(mockContratoId)).rejects.toThrow(Error);
    });
  });
});
