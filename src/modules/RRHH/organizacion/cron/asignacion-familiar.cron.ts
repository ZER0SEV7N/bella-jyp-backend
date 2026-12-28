import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DepurarAsignacionFamiliarHijosUseCase } from '../use-cases/derechohabiente/depurarAsignacionFamiliarHijos.useCase';

/**
 * Cron diario que revisa la asignación familiar por mayoría de edad de los hijos.
 * Se ejecuta a medianoche en la zona horaria de Lima para evaluar el corte con la fecha local.
 */
@Injectable()
export class AsignacionFamiliarCron {
  constructor(
    private readonly depurarAsignacion: DepurarAsignacionFamiliarHijosUseCase
  ) {}

  /**
   * Ejecuta la depuración diaria de asignación familiar a medianoche (hora de Lima).
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT, {
    timeZone: 'America/Lima',
    waitForCompletion: true,
  })
  async ejecutar(): Promise<void> {
    await this.depurarAsignacion.execute();
  }
}
