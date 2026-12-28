import { RecuperacionTrabajosCron } from '@/modules/integraciones/cron/recuperacion-trabajos.cron';
import type { RecuperarTrabajosColgadosUseCase } from '@/modules/integraciones/use-cases/recuperarTrabajosColgados.useCase';

describe('RecuperacionTrabajosCron - INT-F1', () => {
  const recuperar = { execute: jest.fn() };
  const cron = new RecuperacionTrabajosCron(
    recuperar as unknown as RecuperarTrabajosColgadosUseCase
  );

  beforeEach(() => jest.clearAllMocks());

  it('Debe ejecutar la recuperación periódica de trabajos colgados', async () => {
    // Arrange
    recuperar.execute.mockResolvedValue({ reintentados: 1, fallidos: 0 });

    // Act
    await cron.ejecutar();

    // Assert
    expect(recuperar.execute).toHaveBeenCalledTimes(1);
  });
});
