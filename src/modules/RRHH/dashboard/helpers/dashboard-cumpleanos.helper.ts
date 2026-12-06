//src/modules/RRHH/dashboard/helpers/dashboard-cumpleanos.helper.ts
import type { DashboardRrhhResponseDto } from '@jyp/shared-contracts';
import { DASHBOARD_RRHH_LIMITE_LISTA } from '@jyp/shared-contracts';
import type { PrismaService } from '@/common/prisma/prisma.service';
import type { ContextoFechasDashboard } from './dashboard-fechas.helper';

interface CumpleanosFilaSql {
  empleado_id: string;
  nombre_completo: string;
  dia: number;
  mes: number;
  area: string;
  cargo: string;
  total_mes: number;
}

/**
 * Cumpleaños de colaboradores con vínculo vigente en la fecha de corte.
 *
 * @param prisma Cliente de Prisma.
 * @param fechas Contexto temporal del dashboard.
 * @returns Bloque `cumpleanos`.
 */
export async function obtenerCumpleanosDashboard(
  prisma: PrismaService,
  fechas: ContextoFechasDashboard
): Promise<DashboardRrhhResponseDto['cumpleanos']> {
  const mes = Number(fechas.periodo.slice(5, 7));

  const filas = await prisma.$queryRaw<CumpleanosFilaSql[]>`
    SELECT
      e.id AS empleado_id,
      TRIM(CONCAT(e.nombre, ' ', e.apellido)) AS nombre_completo,
      EXTRACT(DAY FROM e.fecha_nacimiento)::int AS dia,
      EXTRACT(MONTH FROM e.fecha_nacimiento)::int AS mes,
      COALESCE(a.nombre, 'Sin Área') AS area,
      COALESCE(c.nombre, 'Sin Cargo') AS cargo,
      COUNT(*) OVER()::int AS total_mes
    FROM empleados e
    LEFT JOIN area a ON a.id = e.area_id
    LEFT JOIN cargo c ON c.id = e.cargo_id
    WHERE EXISTS (
      SELECT 1
      FROM vinculo_laboral vl
      WHERE vl.empleado_id = e.id
        AND vl.fecha_inicio <= ${fechas.fechaCorte}::date
        AND (vl.fecha_cese IS NULL OR vl.fecha_cese >= ${fechas.fechaCorte}::date)
    )
      AND EXTRACT(MONTH FROM e.fecha_nacimiento)::int = ${mes}
    ORDER BY EXTRACT(DAY FROM e.fecha_nacimiento) ASC, e.nombre ASC, e.apellido ASC
    LIMIT ${DASHBOARD_RRHH_LIMITE_LISTA}
  `;

  return {
    total_mes: filas[0]?.total_mes ?? 0,
    primeros: filas.map((fila) => ({
      empleado_id: fila.empleado_id,
      nombre_completo: fila.nombre_completo,
      dia: fila.dia,
      mes: fila.mes,
      area: fila.area,
      cargo: fila.cargo,
    })),
  };
}
