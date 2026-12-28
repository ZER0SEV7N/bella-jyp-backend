import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';

/** Minutos que un trabajo puede permanecer en PROCESANDO antes de considerarse colgado. */
export const MINUTOS_TRABAJO_COLGADO = 65;

/** Cantidad máxima de despachos/intentos antes de marcar un trabajo colgado como FALLIDO. */
export const MAX_INTENTOS_TRABAJO = 3;

/** Resultado de una pasada de recuperación de trabajos. */
export interface ResultadoRecuperacionTrabajos {
  reintentados: number;
  fallidos: number;
}

/**
 * Caso de uso que recupera trabajos de integración colgados en estado PROCESANDO (INT-F1).
 * Los devuelve a PENDIENTE si aún tienen intentos disponibles o los marca FALLIDO al superar el tope.
 */
@Injectable()
export class RecuperarTrabajosColgadosUseCase {
  private readonly logger = new Logger(RecuperarTrabajosColgadosUseCase.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Busca trabajos en PROCESANDO cuyo inicio sea anterior al umbral y los reinicia o falla.
   *
   * @param ahora - Instante de referencia; por defecto la hora actual del servidor.
   * @returns Cantidad de trabajos reintentados y marcados como fallidos.
   */
  async execute(
    ahora: Date = new Date()
  ): Promise<ResultadoRecuperacionTrabajos> {
    const limite = new Date(
      ahora.getTime() - MINUTOS_TRABAJO_COLGADO * 60_000
    );
    const colgados = await this.prisma.integracionTrabajo.findMany({
      where: { estado: 'PROCESANDO', iniciado_en: { lt: limite } },
      select: { id: true, ejecucion_id: true, intentos: true },
    });

    const resultado: ResultadoRecuperacionTrabajos = {
      reintentados: 0,
      fallidos: 0,
    };
    for (const trabajo of colgados) {
      const superaTope = trabajo.intentos >= MAX_INTENTOS_TRABAJO;
      const actualizados = await this.prisma.integracionTrabajo.updateMany({
        where: {
          id: trabajo.id,
          estado: 'PROCESANDO',
          ejecucion_id: trabajo.ejecucion_id,
        },
        data: superaTope
          ? {
              estado: 'FALLIDO',
              error:
                'El trabajo superó el máximo de intentos tras quedar en proceso.',
              finalizado_en: ahora,
              ejecucion_id: null,
            }
          : {
              estado: 'PENDIENTE',
              ejecucion_id: null,
              iniciado_en: null,
              despachado_en: null,
              error: null,
            },
      });
      if (actualizados.count !== 1) continue;
      if (superaTope) resultado.fallidos += 1;
      else resultado.reintentados += 1;
    }

    if (resultado.reintentados > 0 || resultado.fallidos > 0) {
      this.logger.log(
        `Trabajos colgados recuperados: ${resultado.reintentados} reintentados, ${resultado.fallidos} fallidos.`
      );
    }
    return resultado;
  }
}
