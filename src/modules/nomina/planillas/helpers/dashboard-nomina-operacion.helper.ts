//src/modules/nomina/planillas/helpers/dashboard-nomina-operacion.helper.ts
import { Prisma } from '@prisma/client';
import {
  DASHBOARD_NOMINA_LIMITE_COLABORADORES,
  DASHBOARD_NOMINA_LIMITE_EXPORTACIONES,
  type DashboardNominaResponseDto,
} from '@jyp/shared-contracts';
import type { PrismaService } from '@/common/prisma/prisma.service';
import { montoDashboard } from './dashboard-nomina-planillas.helper';

function fechaIsoDashboard(valor: Date | string): string {
  return valor instanceof Date ? valor.toISOString() : String(valor);
}

/**
 * Agrega las novedades de planilla pendientes de un período (cantidad y monto).
 * @param prisma - Cliente de Prisma.
 * @param periodo - Período en formato `YYYY-MM`.
 * @returns Bloque `novedades_pendientes`.
 */
export async function obtenerNovedadesPendientesDashboard(
  prisma: PrismaService,
  periodo: string
): Promise<DashboardNominaResponseDto['novedades_pendientes']> {
  const resumen = await prisma.novedad_planilla.aggregate({
    where: { periodo, estado: 'PENDIENTE' },
    _count: { _all: true },
    _sum: { monto: true },
  });
  return {
    cantidad: resumen?._count?._all ?? 0,
    monto: montoDashboard(resumen?._sum?.monto),
  };
}

/**
 * Agrega los adelantos de sueldo aprobados que aún no tienen desembolso registrado.
 * @param prisma - Cliente de Prisma.
 * @returns Bloque `adelantos_por_pagar` con cantidad y monto.
 */
export async function obtenerAdelantosPorPagarDashboard(
  prisma: PrismaService
): Promise<DashboardNominaResponseDto['adelantos_por_pagar']> {
  const resumen = await prisma.solicitud.aggregate({
    where: {
      tipo: 'ADELANTO_SUELDO',
      estado: 'APROBADA',
      deleted_at: null,
      desembolso: { is: null },
    },
    _count: { _all: true },
    _sum: { monto: true },
  });
  return {
    cantidad: resumen?._count?._all ?? 0,
    monto: montoDashboard(resumen?._sum?.monto),
  };
}

/**
 * Cuenta los cierres mensuales de asistencia del período que no están aprobados.
 * @param prisma - Cliente de Prisma.
 * @param periodo - Período en formato `YYYY-MM`.
 * @returns Conteo de pendientes, rechazados y total sin aprobar.
 */
export async function obtenerCierresSinAprobarDashboard(
  prisma: PrismaService,
  periodo: string
): Promise<DashboardNominaResponseDto['cierres_sin_aprobar']> {
  const grupos = await prisma.incidencias_mes.groupBy({
    by: ['estado'],
    where: { periodo },
    _count: { _all: true },
  });
  const porEstado = new Map<string, number>();
  for (const grupo of grupos) {
    porEstado.set(grupo.estado, grupo._count._all);
  }
  const pendientes = porEstado.get('PENDIENTE') ?? 0;
  const rechazados = porEstado.get('RECHAZADO') ?? 0;
  return { pendientes, rechazados, total: pendientes + rechazados };
}

/**
 * Lista los colaboradores con asistencia aprobada y vigente en el período que aún no
 * tienen planilla generada. Devuelve la cantidad total y los primeros colaboradores.
 * @param prisma - Cliente de Prisma.
 * @param periodo - Período en formato `YYYY-MM`.
 * @returns Bloque `asistencia_aprobada_sin_planilla`.
 */
export async function obtenerAsistenciaAprobadaSinPlanillaDashboard(
  prisma: PrismaService,
  periodo: string
): Promise<DashboardNominaResponseDto['asistencia_aprobada_sin_planilla']> {
  const where: Prisma.empleadosWhereInput = {
    incidencias: {
      some: { periodo, estado: 'APROBADO', vigente: true },
    },
    historial_planillas: { none: { periodo, deleted_at: null } },
  };
  const [cantidad, filas] = await Promise.all([
    prisma.empleados.count({ where }),
    prisma.empleados.findMany({
      where,
      orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }, { id: 'asc' }],
      take: DASHBOARD_NOMINA_LIMITE_COLABORADORES,
      select: { id: true, nombre: true, apellido: true, nro_documento: true },
    }),
  ]);

  return {
    cantidad,
    colaboradores: filas.map((fila) => ({
      empleado_id: fila.id,
      nombre_completo: `${fila.nombre} ${fila.apellido}`.trim(),
      nro_documento: fila.nro_documento,
    })),
  };
}

/**
 * Obtiene las últimas exportaciones registradas para el período consultado.
 * @param prisma - Cliente de Prisma.
 * @param periodo - Período en formato `YYYY-MM`.
 * @returns Lista corta de exportaciones con su estado.
 */
export async function obtenerUltimasExportacionesDashboard(
  prisma: PrismaService,
  periodo: string
): Promise<DashboardNominaResponseDto['ultimas_exportaciones']> {
  const filas = await prisma.integracionTrabajo.findMany({
    where: { periodo, tipo: { not: 'RESET_PASSWORD' } },
    orderBy: [{ creado_en: 'desc' }, { id: 'desc' }],
    take: DASHBOARD_NOMINA_LIMITE_EXPORTACIONES,
    select: {
      id: true,
      tipo: true,
      estado: true,
      periodo: true,
      creado_en: true,
      finalizado_en: true,
    },
  });

  return filas.map((fila) => ({
    id: fila.id,
    tipo: fila.tipo,
    estado: fila.estado,
    periodo: fila.periodo,
    creado_en: fechaIsoDashboard(fila.creado_en),
    finalizado_en: fila.finalizado_en
      ? fechaIsoDashboard(fila.finalizado_en)
      : null,
  }));
}
