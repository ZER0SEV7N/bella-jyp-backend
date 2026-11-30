//src/modules/core/auth/cron/limpiezaTokensSeguridad.cron.ts
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '@/common/prisma/prisma.service';

/** Días de retención por defecto cuando la variable de entorno no está configurada. */
const RETENCION_POR_DEFECTO_DIAS = 30;
const MILISEGUNDOS_POR_DIA = 24 * 60 * 60 * 1000;

/**
 * Cron de limpieza de `tokens_seguridad` (AUTH-F3).
 * Elimina los tokens expirados y los ya usados cuando superan la antigüedad configurada
 * en `TOKENS_SEGURIDAD_RETENCION_DIAS`, evitando que la tabla crezca sin límite.
 */
@Injectable()
export class LimpiezaTokensSeguridadCron {
  private readonly logger = new Logger(LimpiezaTokensSeguridadCron.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta la limpieza todos los días a las 03:00 (hora de Lima).
   * Conserva los tokens vigentes y los recién expirados o usados dentro del período de retención.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, {
    timeZone: 'America/Lima',
    waitForCompletion: true,
  })
  async limpiarTokensObsoletos(): Promise<void> {
    const corte = this.calcularFechaCorte();

    const { count } = await this.prisma.tokens_seguridad.deleteMany({
      where: {
        OR: [
          // Expirados hace más días que la retención configurada
          { expira_en: { lt: corte } },
          // Usados hace más días que la retención configurada
          { usado: true, created_at: { lt: corte } },
        ],
      },
    });

    if (count > 0)
      this.logger.log(`Limpieza de tokens_seguridad: ${count} registros eliminados.`);
  }

  /**
   * Calcula la fecha de corte según la retención configurada.
   * Si el valor del entorno no es válido, usa el valor por defecto.
   */
  private calcularFechaCorte(): Date {
    const configurados = Number(process.env.TOKENS_SEGURIDAD_RETENCION_DIAS);
    const dias =
      Number.isInteger(configurados) && configurados > 0
        ? configurados
        : RETENCION_POR_DEFECTO_DIAS;

    return new Date(Date.now() - dias * MILISEGUNDOS_POR_DIA);
  }
}
