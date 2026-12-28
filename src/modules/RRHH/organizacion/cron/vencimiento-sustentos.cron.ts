//src/modules/RRHH/organizacion/cron/vencimiento-sustentos.cron.ts
import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ExpirarSustentosVencidosUseCase } from '../use-cases/derechohabiente/expirarSustentosVencidos.useCase';

/**
 * Cron diario que da de baja los sustentos de derechohabientes cuya fecha de vencimiento expiró.
 * Se ejecuta a medianoche en la zona horaria de Lima para calcular el corte con la fecha calendario local.
 */
@Injectable()
export class VencimientoSustentosCron {
  constructor(
    private readonly expirarSustentosVencidos: ExpirarSustentosVencidosUseCase
  ) {}

  /**
   * Ejecuta la baja automática de sustentos vencidos todos los días a medianoche (hora de Lima).
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT, {
    timeZone: 'America/Lima',
    waitForCompletion: true,
  })
  async ejecutar(): Promise<void> {
    await this.expirarSustentosVencidos.execute();
  }
}
