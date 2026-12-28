//src/modules/nomina/planillas/use-case/planillas/obtenerDashboardNomina.useCase.ts
import { Injectable } from '@nestjs/common';
import type {
  DashboardNominaQueryDto,
  DashboardNominaResponseDto,
} from '@jyp/shared-contracts';
import { PrismaService } from '@/common/prisma/prisma.service';
import { resolverContextoPeriodoNomina } from '../../helpers/dashboard-nomina-periodo.helper';
import { obtenerResumenPlanillasDashboard } from '../../helpers/dashboard-nomina-planillas.helper';
import {
  obtenerAdelantosPorPagarDashboard,
  obtenerAsistenciaAprobadaSinPlanillaDashboard,
  obtenerCierresSinAprobarDashboard,
  obtenerNovedadesPendientesDashboard,
  obtenerUltimasExportacionesDashboard,
} from '../../helpers/dashboard-nomina-operacion.helper';

/**
 * Caso de uso para construir el resumen agregado del dashboard del contador (PLA-M10).
 * Orquesta en paralelo los helpers de planillas, novedades, adelantos, cierres de
 * asistencia, colaboradores sin planilla y últimas exportaciones del período.
 */
@Injectable()
export class ObtenerDashboardNominaUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Obtiene todos los bloques del dashboard de nómina para el período solicitado.
   * @param query - Período opcional en formato `YYYY-MM`; si se omite, toma el mes actual.
   * @returns Resumen agregado con comparativa contra el período anterior.
   * @throws UnprocessableEntityException Si el período corresponde a un mes futuro.
   */
  async execute(
    query: DashboardNominaQueryDto = {}
  ): Promise<DashboardNominaResponseDto> {
    const contexto = resolverContextoPeriodoNomina(query.periodo);

    const [
      resumenPlanillas,
      novedadesPendientes,
      adelantosPorPagar,
      cierresSinAprobar,
      asistenciaSinPlanilla,
      ultimasExportaciones,
    ] = await Promise.all([
      obtenerResumenPlanillasDashboard(this.prisma, contexto),
      obtenerNovedadesPendientesDashboard(this.prisma, contexto.periodo),
      obtenerAdelantosPorPagarDashboard(this.prisma),
      obtenerCierresSinAprobarDashboard(this.prisma, contexto.periodo),
      obtenerAsistenciaAprobadaSinPlanillaDashboard(
        this.prisma,
        contexto.periodo
      ),
      obtenerUltimasExportacionesDashboard(this.prisma, contexto.periodo),
    ]);

    return {
      periodo: contexto.periodo,
      periodo_anterior: contexto.periodoAnterior,
      generado_en: contexto.generadoEn,
      planillas_por_estado: resumenPlanillas.planillas_por_estado,
      neto_a_pagar: resumenPlanillas.neto_a_pagar,
      costo_empleador: resumenPlanillas.costo_empleador,
      novedades_pendientes: novedadesPendientes,
      adelantos_por_pagar: adelantosPorPagar,
      cierres_sin_aprobar: cierresSinAprobar,
      asistencia_aprobada_sin_planilla: asistenciaSinPlanilla,
      ultimas_exportaciones: ultimasExportaciones,
    };
  }
}
