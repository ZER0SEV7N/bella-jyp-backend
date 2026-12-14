//src/modules/RRHH/dashboard/use-cases/obtenerDashboardRrhh.useCase.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { CacheCatalogoService } from '@/common/config/redis/cache-catalogo.service';
import {
  DASHBOARD_CACHE_TTL_SEGUNDOS,
  claveDashboardCache,
} from '@/common/config/redis/claves-cache';
import { ContarIncidenciasMesUseCase } from '@/modules/asistencia/use-cases/Incidencias/contarIncidenciasMes.useCase';
import {
  resolverContextoFechasDashboard,
  type ContextoFechasDashboard,
} from '../helpers/dashboard-fechas.helper';
import { obtenerDotacionDashboard } from '../helpers/dashboard-dotacion.helper';
import {
  obtenerAsistenciaSemanaDashboard,
  obtenerCierreAsistenciaDashboard,
} from '../helpers/dashboard-asistencia.helper';
import { obtenerCumpleanosDashboard } from '../helpers/dashboard-cumpleanos.helper';
import { obtenerContratosAlertasDashboard } from '../helpers/dashboard-contratos.helper';
import { obtenerSolicitudesTramiteDashboard } from '../helpers/dashboard-solicitudes.helper';
import type {
  DashboardSemanaQueryDto,
  DashboardSemanaResponseDto,
} from '../dashboard-semana.schema';

/**
 * Caso de uso para construir el resumen integral del dashboard de RRHH.
 * Orquesta los bloques especializados y mantiene la caché por período y semana.
 */
@Injectable()
export class ObtenerDashboardRrhhUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contarIncidenciasMesUseCase: ContarIncidenciasMesUseCase,
    private readonly cache: CacheCatalogoService
  ) {}

  /**
   * Obtiene todos los bloques del dashboard de RRHH para el período y la semana indicados.
   *
   * @param query - Parámetros validados: `periodo` (`YYYY-MM`), `fecha_referencia` (`YYYY-MM-DD`)
   * y `desplazamiento_semanas` (entero relativo a la semana actual).
   * @returns Respuesta completa con `metadata.semana_inicio` y `metadata.semana_fin`.
   * @throws {UnprocessableEntityException} Si el período solicitado corresponde a un mes futuro.
   */
  async execute(
    query: DashboardSemanaQueryDto
  ): Promise<DashboardSemanaResponseDto> {
    const fechas = resolverContextoFechasDashboard(query.periodo, {
      fechaReferencia: query.fecha_referencia,
      desplazamientoSemanas: query.desplazamiento_semanas,
    });

    // Cache-aside por período y semana: evita recalcular los indicadores en cada petición (Mejora 3).
    // Se invalida cuando cambia la asistencia o las planillas del período.
    return this.cache.getOrSet(
      claveDashboardCache(fechas.periodo, fechas.semanaInicio),
      DASHBOARD_CACHE_TTL_SEGUNDOS,
      () => this.construir(fechas)
    );
  }

  /**
   * Ejecuta en paralelo los seis bloques del dashboard.
   *
   * @param fechas Contexto temporal ya resuelto.
   * @returns Respuesta completa del dashboard.
   */
  private async construir(
    fechas: ContextoFechasDashboard
  ): Promise<DashboardSemanaResponseDto> {
    const [
      dotacion,
      asistenciaSemana,
      cierreAsistencia,
      cumpleanos,
      contratosAlertas,
      solicitudesTramite,
    ] = await Promise.all([
      obtenerDotacionDashboard(this.prisma, fechas),
      obtenerAsistenciaSemanaDashboard(this.prisma, fechas),
      obtenerCierreAsistenciaDashboard(
        this.prisma,
        this.contarIncidenciasMesUseCase,
        fechas
      ),
      obtenerCumpleanosDashboard(this.prisma, fechas),
      obtenerContratosAlertasDashboard(this.prisma, fechas),
      obtenerSolicitudesTramiteDashboard(this.prisma),
    ]);

    return {
      dotacion,
      asistencia_semana: asistenciaSemana,
      cierre_asistencia: cierreAsistencia,
      cumpleanos,
      contratos_alertas: contratosAlertas,
      solicitudes_tramite: solicitudesTramite,
      metadata: {
        periodo: fechas.periodo,
        fecha_corte: fechas.fechaCorte,
        semana_inicio: fechas.semanaInicio,
        semana_fin: fechas.semanaFin,
        generado_en: fechas.generadoEn,
      },
    };
  }
}
