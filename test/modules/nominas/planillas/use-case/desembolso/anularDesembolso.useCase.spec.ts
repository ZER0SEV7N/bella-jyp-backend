import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AnularDesembolsoUseCase } from '@/modules/nomina/planillas/use-case/desembolso/anularDesembolso.useCase';

jest.mock('@/common/utils/transaccion-auditada.util', () => ({
  transaccionAuditada: jest.fn((p, _a, fn) => fn(p)),
  bloquearEmpleado: jest.fn(),
}));

describe('AnularDesembolsoUseCase - PLA-F16', () => {
  const actor = {
    id: '019a0000-0002-7000-8000-000000000003',
    ip: '127.0.0.1',
  };
  const prisma = {
    adelanto_desembolso: { findUnique: jest.fn(), update: jest.fn() },
    historial_planillas: { findUnique: jest.fn() },
  };
  const caso = new AnularDesembolsoUseCase(prisma as never);
  const dto = { motivo: 'Entrega registrada con período incorrecto.' };
  const desembolsoBase = {
    id: 'desembolso-1',
    empleado_id: 'empleado-1',
    periodo_descuento: '2026-09',
    anulado_en: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.adelanto_desembolso.findUnique.mockResolvedValue(desembolsoBase);
    prisma.historial_planillas.findUnique.mockResolvedValue(null);
    prisma.adelanto_desembolso.update.mockImplementation(({ data }) =>
      Promise.resolve({ ...desembolsoBase, ...data })
    );
  });

  it('Debe anular la entrega en una planilla abierta guardando motivo, responsable y fecha', async () => {
    // Arrange: la planilla del período está ABIERTO.
    prisma.historial_planillas.findUnique.mockResolvedValue({ estado: 'ABIERTO' });

    // Act
    const result = await caso.execute('desembolso-1', dto, actor);

    // Assert
    expect(prisma.historial_planillas.findUnique).toHaveBeenCalledWith({
      where: {
        empleado_id_periodo: { empleado_id: 'empleado-1', periodo: '2026-09' },
      },
      select: { estado: true },
    });
    expect(prisma.adelanto_desembolso.update).toHaveBeenCalledWith({
      where: { id: 'desembolso-1' },
      data: {
        anulado_en: expect.any(Date),
        anulado_por: actor.id,
        motivo_anulacion: dto.motivo,
      },
    });
    expect(result.motivo_anulacion).toBe(dto.motivo);
  });

  it('Debe permitir anular cuando la planilla del período todavía no existe', async () => {
    // Arrange: sin planilla previa para el período de descuento.
    prisma.historial_planillas.findUnique.mockResolvedValue(null);

    // Act
    await caso.execute('desembolso-1', dto, actor);

    // Assert
    expect(prisma.adelanto_desembolso.update).toHaveBeenCalledTimes(1);
  });

  it.each(['CONGELADO', 'DECLARADO'])(
    'Debe rechazar con 409 ConflictException si la planilla del período está %s',
    async (estado) => {
      // Arrange: la planilla ya fue validada o declarada.
      prisma.historial_planillas.findUnique.mockResolvedValue({ estado });

      // Act y Assert
      await expect(
        caso.execute('desembolso-1', dto, actor)
      ).rejects.toThrow(ConflictException);
      expect(prisma.adelanto_desembolso.update).not.toHaveBeenCalled();
    }
  );

  it('Debe rechazar un motivo de anulación menor a 5 caracteres antes de consultar la entrega', async () => {
    // Arrange y Act
    const operacion = caso.execute('desembolso-1', { motivo: 'abc' }, actor);

    // Assert
    await expect(operacion).rejects.toThrow(BadRequestException);
    expect(prisma.adelanto_desembolso.findUnique).not.toHaveBeenCalled();
    expect(prisma.adelanto_desembolso.update).not.toHaveBeenCalled();
  });

  it('Debe lanzar NotFoundException si la entrega del adelanto no existe', async () => {
    // Arrange
    prisma.adelanto_desembolso.findUnique.mockResolvedValue(null);

    // Act y Assert
    await expect(
      caso.execute('desembolso-inexistente', dto, actor)
    ).rejects.toThrow(NotFoundException);
    expect(prisma.adelanto_desembolso.update).not.toHaveBeenCalled();
  });

  it('Debe rechazar la anulación si la entrega ya fue anulada previamente', async () => {
    // Arrange
    prisma.adelanto_desembolso.findUnique.mockResolvedValue({
      ...desembolsoBase,
      anulado_en: new Date('2026-09-15T15:00:00.000Z'),
    });

    // Act y Assert
    await expect(
      caso.execute('desembolso-1', dto, actor)
    ).rejects.toThrow(ConflictException);
    expect(prisma.adelanto_desembolso.update).not.toHaveBeenCalled();
  });
});
