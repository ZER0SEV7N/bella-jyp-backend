//src/modules/RRHH/dashboard/helpers/dashboard-dotacion.helper.ts
import type { DashboardRrhhResponseDto } from '@jyp/shared-contracts';
import type { PrismaService } from '@/common/prisma/prisma.service';
import { ServerTime } from '@/common/utils/server-time';
import type { ContextoFechasDashboard } from './dashboard-fechas.helper';
import { whereVinculoActivoEnDia } from './dashboard-vinculo.helper';

type AreaDistribucionDto =
  DashboardRrhhResponseDto['dotacion']['distribucion_areas'][number];

/**
 * Datos agregados de colaboradores activos agrupados por área.
 */
export interface GrupoAreaDotacion {
  area_id: string;
  nombre: string;
  total_empleados: number;
}

/**
 * Redondea un número a 2 decimales evitando `-0`.
 *
 * @param valor - Número a redondear.
 * @returns Valor redondeado a 2 decimales.
 */
export function redondearDosDecimales(valor: number): number {
  const redondeado = Math.round(valor * 100) / 100;
  return Object.is(redondeado, -0) ? 0 : redondeado;
}

/**
 * Calcula la tasa de rotación mensual en porcentaje:
 * `ceses ÷ ((activosInicio + activosCierre) / 2) × 100`, redondeado a 2 decimales (0 si el promedio es 0).
 *
 * @param ceses - Cantidad de ceses ocurridos en el mes.
 * @param activosInicio - Colaboradores activos el primer día del mes.
 * @param activosCierre - Colaboradores activos en la fecha de corte del mes.
 * @returns Porcentaje de rotación redondeado a 2 decimales.
 */
export function calcularRotacionPorcentaje(
  ceses: number,
  activosInicio: number,
  activosCierre: number
): number {
  const promedioActivos = (activosInicio + activosCierre) / 2;
  if (promedioActivos <= 0) {
    return 0;
  }
  return redondearDosDecimales((ceses / promedioActivos) * 100);
}

/**
 * Construye la distribución de colaboradores por área ordenada de mayor a menor total.
 *
 * @param grupos - Totales de colaboradores activos por área.
 * @param totalActivos - Total de colaboradores activos en la fecha de corte.
 * @returns Lista ordenada de áreas con al menos un colaborador activo y su porcentaje.
 */
export function construirDistribucionAreas(
  grupos: GrupoAreaDotacion[],
  totalActivos: number
): AreaDistribucionDto[] {
  return grupos
    .filter((grupo) => grupo.total_empleados > 0)
    .map((grupo) => ({
      area_id: grupo.area_id,
      nombre: grupo.nombre,
      total_empleados: grupo.total_empleados,
      porcentaje:
        totalActivos > 0
          ? redondearDosDecimales((grupo.total_empleados / totalActivos) * 100)
          : 0,
    }))
    .sort(
      (a, b) =>
        b.total_empleados - a.total_empleados ||
        a.nombre.localeCompare(b.nombre)
    );
}

/**
 * Calcula la dotación y rotación del período sobre `vinculo_laboral`.
 * Cada alta y cada cese corresponde a un vínculo, por lo que un reingreso cuenta
 * como un alta nueva sin perder el cierre anterior (D7).
 *
 * @param prisma Cliente de Prisma.
 * @param fechas Contexto temporal del dashboard.
 * @returns Bloque `dotacion` de la respuesta.
 */
export async function obtenerDotacionDashboard(
  prisma: PrismaService,
  fechas: ContextoFechasDashboard
): Promise<DashboardRrhhResponseDto['dotacion']> {
  const primerDiaMes = ServerTime.desdeFechaSimple(fechas.primerDiaMes);
  const fechaCorte = ServerTime.desdeFechaSimple(fechas.fechaCorte);
  const primerDiaAnterior = ServerTime.desdeFechaSimple(
    fechas.primerDiaMesAnterior
  );
  const ultimoDiaAnterior = ServerTime.desdeFechaSimple(
    fechas.ultimoDiaMesAnterior
  );

  const whereActivosCorte = whereVinculoActivoEnDia(fechas.fechaCorte);

  const [
    totalActivos,
    activosDia1,
    altasMes,
    cesesMes,
    prevActivosCorte,
    prevActivosDia1,
    prevAltas,
    prevCeses,
    vinculosActivosCorte,
  ] = await Promise.all([
    prisma.vinculo_laboral.count({ where: whereActivosCorte }),
    prisma.vinculo_laboral.count({
      where: whereVinculoActivoEnDia(fechas.primerDiaMes),
    }),
    prisma.vinculo_laboral.count({
      where: { fecha_inicio: { gte: primerDiaMes, lte: fechaCorte } },
    }),
    prisma.vinculo_laboral.count({
      where: { fecha_cese: { gte: primerDiaMes, lte: fechaCorte } },
    }),
    prisma.vinculo_laboral.count({
      where: whereVinculoActivoEnDia(fechas.ultimoDiaMesAnterior),
    }),
    prisma.vinculo_laboral.count({
      where: whereVinculoActivoEnDia(fechas.primerDiaMesAnterior),
    }),
    prisma.vinculo_laboral.count({
      where: {
        fecha_inicio: { gte: primerDiaAnterior, lte: ultimoDiaAnterior },
      },
    }),
    prisma.vinculo_laboral.count({
      where: {
        fecha_cese: { gte: primerDiaAnterior, lte: ultimoDiaAnterior },
      },
    }),
    prisma.vinculo_laboral.findMany({
      where: whereActivosCorte,
      select: {
        empleado_id: true,
        empleados: { select: { area_id: true } },
      },
      distinct: ['empleado_id'],
    }),
  ]);

  // Agrupar los colaboradores activos por área a partir de sus vínculos laborales.
  const totalPorArea = new Map<string, number>();
  for (const vinculo of vinculosActivosCorte) {
    const areaId = vinculo.empleados.area_id;
    totalPorArea.set(areaId, (totalPorArea.get(areaId) ?? 0) + 1);
  }

  const areaIds = Array.from(totalPorArea.keys());
  const areas = areaIds.length
    ? await prisma.area.findMany({
        where: { id: { in: areaIds } },
        select: { id: true, nombre: true },
      })
    : [];
  const nombrePorArea = new Map(areas.map((a) => [a.id, a.nombre]));

  const distribucionAreas = construirDistribucionAreas(
    areaIds.map((areaId) => ({
      area_id: areaId,
      nombre: nombrePorArea.get(areaId) ?? 'Sin Área',
      total_empleados: totalPorArea.get(areaId) ?? 0,
    })),
    totalActivos
  );

  const rotacionActual = calcularRotacionPorcentaje(
    cesesMes,
    activosDia1,
    totalActivos
  );
  const rotacionAnterior = calcularRotacionPorcentaje(
    prevCeses,
    prevActivosDia1,
    prevActivosCorte
  );

  return {
    total_activos: totalActivos,
    altas_mes: altasMes,
    ceses_mes: cesesMes,
    rotacion_porcentaje: rotacionActual,
    comparacion: {
      periodo: fechas.periodoAnterior,
      activos: prevActivosCorte,
      altas: prevAltas,
      ceses: prevCeses,
      rotacion_puntos_porcentuales: redondearDosDecimales(
        rotacionActual - rotacionAnterior
      ),
    },
    distribucion_areas: distribucionAreas,
  };
}
