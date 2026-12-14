// src/modules/nomina/planillas/services/procesamiento-lote-planilla.base.ts
import { mapConLimite } from '@/common/utils/concurrencia.util';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ServerTime } from '@/common/utils/server-time';
import type { JobPayrollData } from '@/workers/calculo-masivo/payroll.processor';
import { HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Job } from 'bullmq';
import type { ComunesPlanilla } from '../helpers/comunes-planilla.helper';
import { cargarComunesPlanilla } from '../helpers/comunes-planilla.helper';
import {
  codigoObservacionPlanilla,
  detalleObservacion,
  registrarObservacion,
  type ObservacionPlanilla,
  type ResumenObservacionesPlanilla,
} from '../helpers/observaciones-planilla.helper';
import { GenerarPlanillaUseCase } from '../use-case/planillas/generarPlanilla.useCase';

/**
 * Resultado de procesar un colaborador dentro del lote.
 * `OMITIDA_POR_ESTADO` indica que su planilla ya estaba congelada o declarada y no se recalculó (PLA-F6).
 */
export type ResultadoEmpleado =
  | { tipo: 'PROCESADA' }
  | { tipo: 'OMITIDA_POR_ESTADO' }
  | { tipo: 'ERROR'; error: ObservacionPlanilla };

/**
 * Acumulador mutable del progreso y resultado del cálculo masivo.
 */
export interface ResumenLotePlanilla {
  procesados: number;
  correctos: number;
  fallidos: number;
  omitidasPorEstado: number;
  errores: ObservacionPlanilla[];
  observaciones: ResumenObservacionesPlanilla;
}

/**
 * Fila precargada del historial de planillas para decidir si un colaborador se recalcula.
 */
type PlanillaPrevia = {
  empleado_id: string;
  estado: string;
  snapshot_calculo: Prisma.JsonValue | null;
};

const MAX_ERRORES_INFORME = 100;
const ESTADOS_INMUTABLES = new Set(['CONGELADO', 'DECLARADO']);

/**
 * Concurrencia por defecto del cálculo masivo. Se mantiene por debajo de `DB_POOL_MAX / 2`
 * (20/2) para dejar margen a las peticiones HTTP y al trigger de auditoría (RNF-01/RNF-02).
 */
export const CONCURRENCIA_DEFECTO = 6;

/**
 * Clase base protegida con las operaciones unitarias y de lote del procesamiento masivo de planillas.
 * Separa el cálculo por colaborador y la construcción de filtros para mantener cohesivo el servicio orquestador.
 */
export abstract class ProcesamientoLotePlanillaBase {
  protected constructor(
    protected readonly prisma: PrismaService,
    protected readonly generarPlanilla: GenerarPlanillaUseCase,
    private readonly concurrencia: number = CONCURRENCIA_DEFECTO
  ) {}

  /**
   * Construye el filtro Prisma de colaboradores vigentes en el período solicitado.
   * @param data Datos del trabajo BullMQ (período, empleado y/o área).
   */
  protected construirFiltros({ dto }: JobPayrollData) {
    const { year, month } = ServerTime.validarPeriodo(dto.periodo);
    const inicio = ServerTime.desdeFechaSimple(`${dto.periodo}-01`);
    const fin = new Date(Date.UTC(year, month, 0));

    return {
      deleted_at: null,
      fecha_inicio: { lte: fin },
      OR: [{ fecha_cese: null }, { fecha_cese: { gte: inicio } }],
      ...(dto.empleado_id ? { id: dto.empleado_id } : {}),
      ...(dto.area_id ? { area_id: dto.area_id } : {}),
    };
  }

  /**
   * Procesa en paralelo un lote acotado de colaboradores con un tope de concurrencia.
   * Precarga el historial de planillas del lote en una sola consulta (Bulk Fetch) para erradicar
   * el patrón N+1 y actualiza el progreso del job una sola vez por lote.
   */
  protected async procesarLote(
    job: Job<JobPayrollData>,
    empleados: Array<{ id: string }>,
    total: number,
    resumen: ResumenLotePlanilla
  ): Promise<void> {
    const { periodo } = job.data.dto;

    // Precarga del lote: una consulta reemplaza a los findUnique por colaborador.
    const previas = await this.prisma.historial_planillas.findMany({
      where: { empleado_id: { in: empleados.map((e) => e.id) }, periodo },
      select: { empleado_id: true, estado: true, snapshot_calculo: true },
    });
    const mapa = new Map(previas.map((p) => [p.empleado_id, p]));
    // Parámetros, comisiones y calendario se leen una vez por lote, no una vez por colaborador.
    const comunes = await cargarComunesPlanilla(this.prisma, periodo);

    const resultados = await mapConLimite(
      empleados,
      this.concurrencia,
      (empleado) => this.procesarEmpleado(job, empleado.id, mapa, comunes)
    );

    acumularResultadosLote(resumen, resultados);

    await job.updateProgress({
      total,
      procesados: resumen.procesados,
      correctos: resumen.correctos,
      fallidos: resumen.fallidos,
      omitidas_por_estado: resumen.omitidasPorEstado,
    });
  }

  /**
   * Genera la planilla de un colaborador individual, separando errores de negocio (4xx) de fallos técnicos (5xx).
   * @param mapa - Historial precargado del lote, indexado por `empleado_id`.
   * @param comunes - Datos del período cargados una sola vez por lote.
   * @throws Error si ocurre un fallo técnico para que BullMQ reintente el trabajo.
   */
  protected async procesarEmpleado(
    job: Job<JobPayrollData>,
    empleadoId: string,
    mapa: Map<string, PlanillaPrevia>,
    comunes?: ComunesPlanilla
  ): Promise<ResultadoEmpleado> {
    const { dto, actor } = job.data;

    try {
      const anterior = mapa.get(empleadoId);

      // Una planilla congelada o declarada es inmutable: nunca se recalcula (PLA-F6).
      if (anterior && ESTADOS_INMUTABLES.has(anterior.estado)) {
        return { tipo: 'OMITIDA_POR_ESTADO' };
      }

      const snapshot =
        (anterior?.snapshot_calculo as { trabajo_id?: string } | null) ?? null;
      if (!anterior || snapshot?.trabajo_id !== job.id) {
        await this.generarPlanilla.execute(
          empleadoId,
          dto.periodo,
          actor,
          job.id,
          comunes
        );
      }

      return { tipo: 'PROCESADA' };
    } catch (error) {
      // Los errores técnicos se relanzan para reintento en BullMQ; los de negocio (incluido el
      // ConflictException que devuelve `transaccionAuditada` al agotar reintentos) se registran por empleado.
      if (!(error instanceof HttpException) || error.getStatus() >= 500) {
        throw error;
      }

      return {
        tipo: 'ERROR',
        error: {
          empleado_id: empleadoId,
          codigo: codigoObservacionPlanilla(error),
          detalle: detalleObservacion(error),
        },
      };
    }
  }
}

/**
 * Acumula los resultados de un lote procesado en el resumen global, acotando el listado de errores.
 */
export function acumularResultadosLote(
  resumen: ResumenLotePlanilla,
  resultados: ResultadoEmpleado[]
): void {
  for (const resultado of resultados) {
    if (resultado.tipo === 'ERROR') {
      resumen.fallidos++;
      //El resumen por código cuenta todas las observaciones, aunque el listado se corte en 100.
      registrarObservacion(resumen.observaciones, resultado.error.codigo);
      if (resumen.errores.length < MAX_ERRORES_INFORME) {
        resumen.errores.push(resultado.error);
      }
    } else {
      resumen.correctos++;
      if (resultado.tipo === 'OMITIDA_POR_ESTADO') {
        resumen.omitidasPorEstado++;
      }
    }
    resumen.procesados++;
  }
}

/**
 * Determina el estado final del trabajo según la cantidad de planillas correctas y fallidas.
 */
export function estadoResultado(correctos: number, fallidos: number): string {
  if (!fallidos) return 'COMPLETADO';
  return correctos ? 'PARCIAL' : 'FALLIDO';
}
