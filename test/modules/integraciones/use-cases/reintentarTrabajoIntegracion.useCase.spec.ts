import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ReintentarTrabajoIntegracionUseCase } from '@/modules/integraciones/use-cases/reintentarTrabajoIntegracion.useCase';

describe('ReintentarTrabajoIntegracionUseCase - INT-F1', () => {
  const prisma = {
    integracionTrabajo: { findUnique: jest.fn(), updateMany: jest.fn() },
  };
  const caso = new ReintentarTrabajoIntegracionUseCase(prisma as never);
  const trabajoBase = {
    id: 'job-1',
    tipo: 'BOLETAS',
    estado: 'FALLIDO',
    periodo: '2026-09',
    creado_en: new Date('2026-12-28T10:00:00.000Z'),
  };

  beforeEach(() => jest.clearAllMocks());

  it('Debe devolver a PENDIENTE un trabajo FALLIDO y reiniciar sus intentos', async () => {
    // Arrange
    prisma.integracionTrabajo.findUnique.mockResolvedValue(trabajoBase);
    prisma.integracionTrabajo.updateMany.mockResolvedValue({ count: 1 });

    // Act
    const resultado = await caso.execute('job-1');

    // Assert
    expect(prisma.integracionTrabajo.updateMany).toHaveBeenCalledWith({
      where: { id: 'job-1', estado: 'FALLIDO' },
      data: expect.objectContaining({
        estado: 'PENDIENTE',
        intentos: 0,
        ejecucion_id: null,
        iniciado_en: null,
        despachado_en: null,
        finalizado_en: null,
        error: null,
      }),
    });
    expect(resultado).toEqual({
      id: 'job-1',
      tipo: 'BOLETAS',
      estado: 'PENDIENTE',
      periodo: '2026-09',
      creado_en: trabajoBase.creado_en,
    });
  });

  it('Debe permitir reintentar un trabajo colgado en PROCESANDO', async () => {
    // Arrange
    prisma.integracionTrabajo.findUnique.mockResolvedValue({
      ...trabajoBase,
      estado: 'PROCESANDO',
    });
    prisma.integracionTrabajo.updateMany.mockResolvedValue({ count: 1 });

    // Act
    const resultado = await caso.execute('job-1');

    // Assert
    expect(resultado.estado).toBe('PENDIENTE');
  });

  it('Debe rechazar con 404 un trabajo inexistente', async () => {
    // Arrange
    prisma.integracionTrabajo.findUnique.mockResolvedValue(null);

    // Act y Assert
    await expect(caso.execute('job-x')).rejects.toThrow(NotFoundException);
    expect(prisma.integracionTrabajo.updateMany).not.toHaveBeenCalled();
  });

  it('Debe rechazar con 409 un trabajo COMPLETADO', async () => {
    // Arrange
    prisma.integracionTrabajo.findUnique.mockResolvedValue({
      ...trabajoBase,
      estado: 'COMPLETADO',
    });

    // Act y Assert
    await expect(caso.execute('job-1')).rejects.toThrow(ConflictException);
    expect(prisma.integracionTrabajo.updateMany).not.toHaveBeenCalled();
  });

  it('Debe responder 409 si el estado cambió antes de actualizar', async () => {
    // Arrange
    prisma.integracionTrabajo.findUnique.mockResolvedValue(trabajoBase);
    prisma.integracionTrabajo.updateMany.mockResolvedValue({ count: 0 });

    // Act y Assert
    await expect(caso.execute('job-1')).rejects.toThrow(ConflictException);
  });
});
