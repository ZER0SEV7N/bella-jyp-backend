import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { RecuperarTrabajosColgadosUseCase } from '../use-cases/recuperarTrabajosColgados.useCase';

/**
 * Cron que recupera periódicamente trabajos de integración colgados en PROCESANDO (INT-F1).
 */
@Injectable()
export class RecuperacionTrabajosCron {
  constructor(
    private readonly recuperarTrabajos: RecuperarTrabajosColgadosUseCase
  ) {}

  /**
   * Ejecuta la recuperación cada 10 minutos.
   */
  @Cron('*/10 * * * *', {
    timeZone: 'America/Lima',
    waitForCompletion: true,
  })
  async ejecutar(): Promise<void> {
    await this.recuperarTrabajos.execute();
  }
}
