import { VencimientoSustentosCron } from '@/modules/RRHH/organizacion/cron/vencimiento-sustentos.cron';
import type { ExpirarSustentosVencidosUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/expirarSustentosVencidos.useCase';

describe('VencimientoSustentosCron - DH-F1', () => {
  const expirar = { execute: jest.fn() };
  const cron = new VencimientoSustentosCron(
    expirar as unknown as ExpirarSustentosVencidosUseCase
  );

  beforeEach(() => jest.clearAllMocks());

  it('Debe ejecutar diariamente la baja de sustentos vencidos', async () => {
    // Arrange: el caso de uso reporta dos sustentos expirados.
    expirar.execute.mockResolvedValue(2);

    // Act: ejecutar el handler programado del cron.
    await cron.ejecutar();

    // Assert: delega una vez al caso de uso de expiración.
    expect(expirar.execute).toHaveBeenCalledTimes(1);
  });
});
