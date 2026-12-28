import {
  MAX_INTENTOS_TRABAJO,
  MINUTOS_TRABAJO_COLGADO,
  RecuperarTrabajosColgadosUseCase,
} from '@/modules/integraciones/use-cases/recuperarTrabajosColgados.useCase';

describe('RecuperarTrabajosColgadosUseCase - INT-F1', () => {
  const prisma = {
    integracionTrabajo: { findMany: jest.fn(), updateMany: jest.fn() },
  };
  const caso = new RecuperarTrabajosColgadosUseCase(prisma as never);

  beforeEach(() => jest.clearAllMocks());

  it('Debe devolver a PENDIENTE los trabajos colgados con intentos disponibles', async () => {
    // Arrange: un trabajo lleva más de 65 minutos en PROCESANDO y tiene intentos.
    const ahora = new Date('2026-12-28T15:00:00.000Z');
    prisma.integracionTrabajo.findMany.mockResolvedValue([
      { id: 'job-1', ejecucion_id: 'ej-1', intentos: 1 },
    ]);
    prisma.integracionTrabajo.updateMany.mockResolvedValue({ count: 1 });

    // Act
    const resultado = await caso.execute(ahora);

    // Assert
    expect(prisma.integracionTrabajo.findMany).toHaveBeenCalledWith({
      where: {
        estado: 'PROCESANDO',
        iniciado_en: {
          lt: new Date(
            ahora.getTime() - MINUTOS_TRABAJO_COLGADO * 60_000
          ),
        },
      },
      select: { id: true, ejecucion_id: true, intentos: true },
    });
    expect(prisma.integracionTrabajo.updateMany).toHaveBeenCalledWith({
      where: { id: 'job-1', estado: 'PROCESANDO', ejecucion_id: 'ej-1' },
      data: {
        estado: 'PENDIENTE',
        ejecucion_id: null,
        iniciado_en: null,
        despachado_en: null,
        error: null,
      },
    });
    expect(resultado).toEqual({ reintentados: 1, fallidos: 0 });
  });

  it('Debe marcar FALLIDO el trabajo colgado que alcanzó el máximo de intentos', async () => {
    // Arrange: el trabajo ya consumió el tope de intentos.
    const ahora = new Date('2026-12-28T15:00:00.000Z');
    prisma.integracionTrabajo.findMany.mockResolvedValue([
      { id: 'job-2', ejecucion_id: 'ej-2', intentos: MAX_INTENTOS_TRABAJO },
    ]);
    prisma.integracionTrabajo.updateMany.mockResolvedValue({ count: 1 });

    // Act
    const resultado = await caso.execute(ahora);

    // Assert
    expect(prisma.integracionTrabajo.updateMany).toHaveBeenCalledWith({
      where: { id: 'job-2', estado: 'PROCESANDO', ejecucion_id: 'ej-2' },
      data: expect.objectContaining({
        estado: 'FALLIDO',
        finalizado_en: ahora,
        ejecucion_id: null,
      }),
    });
    expect(resultado).toEqual({ reintentados: 0, fallidos: 1 });
  });

  it('Debe omitir el trabajo que otra ejecución ya finalizó durante la recuperación', async () => {
    // Arrange
    prisma.integracionTrabajo.findMany.mockResolvedValue([
      { id: 'job-3', ejecucion_id: 'ej-3', intentos: 1 },
    ]);
    prisma.integracionTrabajo.updateMany.mockResolvedValue({ count: 0 });

    // Act
    const resultado = await caso.execute();

    // Assert
    expect(resultado).toEqual({ reintentados: 0, fallidos: 0 });
  });
});
