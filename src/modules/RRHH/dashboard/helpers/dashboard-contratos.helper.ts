//src/modules/RRHH/dashboard/helpers/dashboard-contratos.helper.ts
import type { DashboardRrhhResponseDto } from '@jyp/shared-contracts';
import { DASHBOARD_RRHH_LIMITE_LISTA } from '@jyp/shared-contracts';
import {
  estado_contrato_enum,
  type Prisma,
} from '@prisma/client';
import type { PrismaService } from '@/common/prisma/prisma.service';
import { ServerTime } from '@/common/utils/server-time';
import {
  diferenciaDiasSimples,
  sumarDiasFechaSimple,
  type ContextoFechasDashboard,
} from './dashboard-fechas.helper';
import { whereVinculoActivoEnDia } from './dashboard-vinculo.helper';

const DIAS_ALERTA_CRITICA = 15;
const DIAS_VENTANA_ALERTAS_CONTRATO = 30;

/**
 * Obtiene los contratos próximos a vencer dentro de los 30 días posteriores a `fechaCorte`
 * para colaboradores con vínculo vigente en esa fecha. En el mes en curso solo considera
 * estado `VIGENTE`; en meses pasados incluye `VIGENTE`, `RENOVADO`, `VENCIDO` y `FINALIZADO`
 * (excluye `ANULADO`), ya que el contrato pudo cambiar de estado luego de la fecha de corte.
 *
 * @param prisma Cliente de Prisma.
 * @param fechas Contexto temporal resuelto del dashboard.
 * @returns Totales de alertas críticas/preventivas y los primeros contratos próximos a vencer.
 */
export async function obtenerContratosAlertasDashboard(
  prisma: PrismaService,
  fechas: ContextoFechasDashboard
): Promise<DashboardRrhhResponseDto['contratos_alertas']> {
  // Convertir fechas de corte y topes a objetos Date para consultas
  const fechaCorteDate = ServerTime.desdeFechaSimple(fechas.fechaCorte);

  // Calcular fechas tope para alertas críticas y preventivas
  const fechaTope15Date = ServerTime.desdeFechaSimple(
    sumarDiasFechaSimple(fechas.fechaCorte, DIAS_ALERTA_CRITICA)
  );

  // Calcular fecha tope para alertas preventivas (30 días)
  const fechaTope30Date = ServerTime.desdeFechaSimple(
    sumarDiasFechaSimple(fechas.fechaCorte, DIAS_VENTANA_ALERTAS_CONTRATO)
  );

  // Determinar el filtro de estado de contrato según si es mes actual o pasado
  const estadoFiltro: Prisma.contratosWhereInput['estado'] =
    fechas.esMesActual
      ? estado_contrato_enum.VIGENTE
      : {
          in: [
            estado_contrato_enum.VIGENTE,
            estado_contrato_enum.RENOVADO,
            estado_contrato_enum.VENCIDO,
            estado_contrato_enum.FINALIZADO,
          ],
        };

  // Construir la condición base para la consulta de contratos
  const whereBase: Prisma.contratosWhereInput = {
    estado: estadoFiltro,
    deleted_at: null,
    empleados: {
      vinculos_laborales: {
        some: whereVinculoActivoEnDia(fechas.fechaCorte),
      },
    },
  };

  // Ejecutar consultas en paralelo para obtener totales y lista de contratos próximos a vencer
  const [criticos15d, preventivos30d, contratos] = await Promise.all([

    // Contar contratos críticos (vencen en los próximos 15 días)
    prisma.contratos.count({
      where: {
        ...whereBase,
        fecha_fin: { gte: fechaCorteDate, lte: fechaTope15Date },
      },
    }),

    // Contar contratos preventivos (vencen entre 16 y 30 días)
    prisma.contratos.count({
      where: {
        ...whereBase,
        fecha_fin: { gt: fechaTope15Date, lte: fechaTope30Date },
      },
    }),

    // Obtener lista de contratos próximos a vencer (hasta 30 días)
    prisma.contratos.findMany({
      where: {
        ...whereBase,
        fecha_fin: { gte: fechaCorteDate, lte: fechaTope30Date },
      },
      take: DASHBOARD_RRHH_LIMITE_LISTA,
      orderBy: [{ fecha_fin: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        empleado_id: true,
        fecha_fin: true,
        empleados: {
          select: {
            nombre: true,
            apellido: true,
            nro_documento: true,
            area: { select: { nombre: true } },
            cargo: { select: { nombre: true } },
          },
        },
      },
    }),
  ]);

  const proximosAVencer = contratos.map((contrato) => {
    const fechaFin = contrato.fecha_fin.toISOString().slice(0, 10);
    const diasRestantes = diferenciaDiasSimples(fechas.fechaCorte, fechaFin);
    return {
      id: contrato.id,
      empleado_id: contrato.empleado_id,
      colaborador:
        `${contrato.empleados.nombre} ${contrato.empleados.apellido}`.trim(),
      nro_documento: contrato.empleados.nro_documento,
      area: contrato.empleados.area?.nombre ?? 'Sin Área',
      cargo: contrato.empleados.cargo?.nombre ?? 'Sin Cargo',
      fecha_fin: fechaFin,
      dias_restantes: diasRestantes,
      nivel_alerta:
        diasRestantes <= DIAS_ALERTA_CRITICA
          ? ('CRITICO' as const)
          : ('PREVENTIVO' as const),
    };
  });

  return {
    total_por_vencer_30d: criticos15d + preventivos30d,
    criticos_15d: criticos15d,
    preventivos_30d: preventivos30d,
    proximos_a_vencer: proximosAVencer,
  };
}
