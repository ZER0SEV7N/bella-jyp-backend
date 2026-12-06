//src/modules/RRHH/dashboard/use-cases/obtenerDashboardRrhh.useCase.ts
import { Injectable } from '@nestjs/common';
import type {
  DashboardRrhhQueryDto,
  DashboardRrhhResponseDto,
} from '@jyp/shared-contracts';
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

/**
 * Caso de uso para construir el resumen integral del dashboard de RRHH.
 * Orquesta los bloques especializados y mantiene la caché por período.
 */
@Injectable()
export class ObtenerDashboardRrhhUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contarIncidenciasMesUseCase: ContarIncidenciasMesUseCase,
    private readonly cache: CacheCatalogoService
  ) {}

  /**
   * Obtiene todos los bloques del dashboard de RRHH para el período indicado o el mes en curso.
   *
   * @param query - Parámetros validados de consulta (`periodo` opcional en formato `YYYY-MM`).
   * @returns Respuesta completa ajustada a `DashboardRrhhResponseSchema`.
   * @throws {UnprocessableEntityException} Si el período solicitado corresponde a un mes futuro.
   */
  async execute(
    query: DashboardRrhhQueryDto
  ): Promise<DashboardRrhhResponseDto> {
    const fechas = resolverContextoFechasDashboard(query.periodo);

    // Cache-aside por período: evita recalcular los indicadores en cada petición (Mejora 3).
    // Se invalida cuando cambia la asistencia o las planillas del período.
    return this.cache.getOrSet(
      claveDashboardCache(fechas.periodo),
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
  ): Promise<DashboardRrhhResponseDto> {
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
        generado_en: fechas.generadoEn,
      },
    };
  }
}
