//src/common/notificaciones/use-cases/marcarNotificacionesLeidas.useCase.ts
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '@/common/cls/redis.constants';
import type { Notificacion } from '../notificaciones.service';

/** Prefijo de la marca de última lectura por usuario (COM-M6). */
export const PREFIJO_ULTIMA_LECTURA = 'alertas:ultima-lectura:';
const RETENCION_SEGUNDOS = 90 * 86_400;

/** Resultado de marcar notificaciones como leídas para un usuario. */
export interface ResultadoLecturaNotificaciones {
  leida_hasta: string;
  marcadas: number;
}

/**
 * Caso de uso que guarda en Redis la marca de última lectura de notificaciones por usuario (COM-M6).
 * Las notificaciones del historial del rol se consideran leídas si su timestamp es anterior o igual.
 */
@Injectable()
export class MarcarNotificacionesLeidasUseCase {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /**
   * Marca como leídas las notificaciones del rol hasta la fecha indicada (por defecto ahora).
   *
   * @param usuarioId - ID del usuario autenticado dueño de la marca de lectura.
   * @param hasta - Fecha ISO límite de lectura; si se omite se usa el instante actual.
   * @param rol - Rol del usuario para contar cuántas notificaciones del historial quedan leídas.
   * @returns Fecha ISO guardada como límite de lectura y cantidad de notificaciones marcadas.
   * @throws {BadRequestException} Si el usuario no tiene ID o la fecha no es válida.
   */
  async execute(
    usuarioId: string,
    hasta?: string | null,
    rol?: string | null
  ): Promise<ResultadoLecturaNotificaciones> {
    if (!usuarioId)
      throw new BadRequestException({
        title: 'Usuario no identificado',
        detail: 'No se pudo identificar al usuario autenticado.',
      });

    const fechaLectura = hasta ? new Date(hasta) : new Date();
    if (Number.isNaN(fechaLectura.getTime()))
      throw new BadRequestException({
        title: 'Fecha de lectura inválida',
        detail: 'La fecha de lectura debe ser una fecha ISO válida.',
        campo: 'hasta',
      });

    const leidaHasta = fechaLectura.toISOString();
    await this.redis.set(
      `${PREFIJO_ULTIMA_LECTURA}${usuarioId}`,
      leidaHasta,
      'EX',
      RETENCION_SEGUNDOS
    );

    let marcadas = 0;
    if (rol) {
      const valores = await this.redis.lrange(
        `alertas:historial:${rol}`,
        0,
        49
      );
      for (const raw of valores) {
        try {
          const notificacion = JSON.parse(raw) as Notificacion;
          if (
            notificacion?.timestamp &&
            Date.parse(notificacion.timestamp) <= fechaLectura.getTime()
          )
            marcadas += 1;
        } catch {
          // Las entradas corruptas ya se omiten en el listado; aquí tampoco cortan la operación.
        }
      }
    }

    return { leida_hasta: leidaHasta, marcadas };
  }
}
