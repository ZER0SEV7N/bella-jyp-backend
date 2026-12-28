//src/modules/nomina/planillas/helpers/dashboard-nomina-planillas.helper.ts
import { Prisma } from '@prisma/client';
import type {
  ComparativaMontoDashboardDto,
  DashboardNominaResponseDto,
} from '@jyp/shared-contracts';
import type { PrismaService } from '@/common/prisma/prisma.service';
import type { ContextoPeriodoNomina } from './dashboard-nomina-periodo.helper';

const ESTADOS_PLANILLA = [
  'ABIERTO',
  'EN_REVISION',
  'CONGELADO',
  'DECLARADO',
] as const;

type EstadoPlanilla = (typeof ESTADOS_PLANILLA)[number];
type PlanillasPorEstado = DashboardNominaResponseDto['planillas_por_estado'];

const CAMPOS_SUMA_PLANILLA = {
  neto_a_pagar: true,
  total_ingresos: true,
  aporte_essalud: true,
  credito_eps: true,
  aporte_sctr_salud: true,
  aporte_sctr_pension: true,
  aporte_vida_ley: true,
} as const;

interface SumaPlanilla {
  neto_a_pagar?: unknown;
  total_ingresos?: unknown;
  aporte_essalud?: unknown;
  credito_eps?: unknown;
  aporte_sctr_salud?: unknown;
  aporte_sctr_pension?: unknown;
  aporte_vida_ley?: unknown;
}

interface ResumenPlanillasDashboard {
  planillas_por_estado: PlanillasPorEstado;
  neto_a_pagar: ComparativaMontoDashboardDto;
  costo_empleador: ComparativaMontoDashboardDto;
}

function decimalDashboard(valor: unknown): Prisma.Decimal {
  if (valor === null || valor === undefined || valor === '') {
    return new Prisma.Decimal(0);
  }
  return new Prisma.Decimal(valor as Prisma.Decimal.Value);
}

/**
 * Convierte un valor monetario a cadena decimal con dos decimales para el dashboard.
 * @param valor - Decimal de Prisma, cadena, número o nulo.
 * @returns Importe formateado con dos decimales.
 */
export function montoDashboard(valor: unknown): string {
  return decimalDashboard(valor).toFixed(2);
}

/**
 * Calcula la variación porcentual entre dos importes; devuelve null si el período
 * anterior es cero (no existe una base de comparación válida).
 * @param actual - Importe del período consultado.
 * @param anterior - Importe del período anterior.
 * @returns Porcentaje redondeado a dos decimales o null.
 */
export function calcularVariacionPorcentual(
  actual: Prisma.Decimal,
  anterior: Prisma.Decimal
): number | null {
  if (anterior.isZero()) return null;
  const variacion = Number(actual.minus(anterior).div(anterior).mul(100).toFixed(2));
  return Object.is(variacion, -0) ? 0 : variacion;
}

/**
 * Construye la comparativa de un monto (actual, anterior, variación absoluta y porcentual).
 * @param actual - Importe del período consultado.
 * @param anterior - Importe del período anterior.
 * @returns Bloque comparativo listo para el contrato compartido.
 */
export function construirComparativaMonto(
  actual: unknown,
  anterior: unknown
): ComparativaMontoDashboardDto {
  const actualDecimal = decimalDashboard(actual);
  const anteriorDecimal = decimalDashboard(anterior);
  return {
    actual: actualDecimal.toFixed(2),
    anterior: anteriorDecimal.toFixed(2),
    variacion: actualDecimal.minus(anteriorDecimal).toFixed(2),
    variacion_porcentual: calcularVariacionPorcentual(
      actualDecimal,
      anteriorDecimal
    ),
  };
}

/**
 * Calcula el costo total del empleador de un conjunto de planillas:
 * `total_ingresos + aporte_essalud + credito_eps + aporte_sctr_salud + aporte_sctr_pension + aporte_vida_ley`.
 * @param suma - Totales agregados de `historial_planillas`.
 * @returns Costo total del empleador como Decimal.
 */
export function calcularCostoEmpleador(
  suma?: SumaPlanilla | null
): Prisma.Decimal {
  const totales = suma ?? {};
  return decimalDashboard(totales.total_ingresos)
    .add(decimalDashboard(totales.aporte_essalud))
    .add(decimalDashboard(totales.credito_eps))
    .add(decimalDashboard(totales.aporte_sctr_salud))
    .add(decimalDashboard(totales.aporte_sctr_pension))
    .add(decimalDashboard(totales.aporte_vida_ley));
}

function construirPlanillasPorEstado(
  grupos: Array<{ estado: EstadoPlanilla; _count: { _all: number } }>
): PlanillasPorEstado {
  const porEstado: Record<EstadoPlanilla, number> = {
    ABIERTO: 0,
    EN_REVISION: 0,
    CONGELADO: 0,
    DECLARADO: 0,
  };
  for (const grupo of grupos) {
    porEstado[grupo.estado] = grupo._count._all;
  }
  const total = ESTADOS_PLANILLA.reduce(
    (acumulado, estado) => acumulado + porEstado[estado],
    0
  );
  return { ...porEstado, total };
}

/**
 * Obtiene los conteos por estado y la comparativa de neto y costo del empleador
 * del período actual contra el período anterior.
 * @param prisma - Cliente de Prisma.
 * @param contexto - Período consultado y período anterior.
 * @returns Bloque de planillas, neto y costo del empleador.
 */
export async function obtenerResumenPlanillasDashboard(
  prisma: PrismaService,
  contexto: ContextoPeriodoNomina
): Promise<ResumenPlanillasDashboard> {
  const [grupos, sumaActual, sumaAnterior] = await Promise.all([
    prisma.historial_planillas.groupBy({
      by: ['estado'],
      where: { periodo: contexto.periodo, deleted_at: null },
      _count: { _all: true },
    }),
    prisma.historial_planillas.aggregate({
      where: { periodo: contexto.periodo, deleted_at: null },
      _sum: CAMPOS_SUMA_PLANILLA,
    }),
    prisma.historial_planillas.aggregate({
      where: { periodo: contexto.periodoAnterior, deleted_at: null },
      _sum: CAMPOS_SUMA_PLANILLA,
    }),
  ]);

  const actual = (sumaActual as { _sum?: SumaPlanilla } | null)?._sum ?? {};
  const anterior = (sumaAnterior as { _sum?: SumaPlanilla } | null)?._sum ?? {};

  return {
    planillas_por_estado: construirPlanillasPorEstado(
      grupos as Array<{ estado: EstadoPlanilla; _count: { _all: number } }>
    ),
    neto_a_pagar: construirComparativaMonto(
      actual.neto_a_pagar,
      anterior.neto_a_pagar
    ),
    costo_empleador: construirComparativaMonto(
      calcularCostoEmpleador(actual),
      calcularCostoEmpleador(anterior)
    ),
  };
}
