import { AsignacionFamiliarCron } from '@/modules/RRHH/organizacion/cron/asignacion-familiar.cron';
import type { DepurarAsignacionFamiliarHijosUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/depurarAsignacionFamiliarHijos.useCase';

describe('AsignacionFamiliarCron - DH-F4', () => {
  const depurar = { execute: jest.fn() };
  const cron = new AsignacionFamiliarCron(
    depurar as unknown as DepurarAsignacionFamiliarHijosUseCase
  );

  beforeEach(() => jest.clearAllMocks());

  it('Debe ejecutar diariamente la depuración de asignación familiar', async () => {
    // Arrange
    depurar.execute.mockResolvedValue(1);

    // Act
    await cron.ejecutar();

    // Assert
    expect(depurar.execute).toHaveBeenCalledTimes(1);
  });
});
