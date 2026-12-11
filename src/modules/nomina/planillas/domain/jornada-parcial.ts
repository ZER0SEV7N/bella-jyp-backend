//src/modules/nomina/planillas/domain/jornada-parcial.ts
import Decimal from 'decimal.js';

/** Horas diarias promedio que separan la jornada parcial de la jornada completa (D2). */
export const HORAS_DIARIAS_UMBRAL = 4;

/** Datos contractuales necesarios para evaluar una jornada parcial. */
export interface ParametrosJornada {
  horasSemanalesPactadas?: string | null;
  horasOrdinariasSemanalesEmpresa?: string | null;
  diasLaborablesSemana?: number | null;
}

const DIAS_SEMANA = 7;

/**
 * Calcula el promedio diario real de horas a partir de las horas semanales pactadas
 * y los días laborables de la semana. Devuelve null si no hay datos contractuales.
 */
export function promedioDiarioJornada(params: ParametrosJornada): Decimal | null {
  const { horasSemanalesPactadas, diasLaborablesSemana } = params;
  if (horasSemanalesPactadas === undefined || horasSemanalesPactadas === null) return null;
  if (diasLaborablesSemana === undefined || diasLaborablesSemana === null) return null;

  const horas = new Decimal(horasSemanalesPactadas);
  if (
    horas.lte(0) ||
    !Number.isSafeInteger(diasLaborablesSemana) ||
    diasLaborablesSemana < 1 ||
    diasLaborablesSemana > DIAS_SEMANA
  )
    throw new RangeError('Las horas semanales y los días laborables de la jornada no son válidos.');

  return horas.div(diasLaborablesSemana);
}

/**
 * Indica si la jornada es parcial: promedio real menor a 4 horas diarias.
 * Sin datos contractuales se asume jornada completa para conservar el comportamiento previo.
 */
export function esJornadaParcial(params: ParametrosJornada): boolean {
  const promedio = promedioDiarioJornada(params);
  return promedio !== null && promedio.lt(HORAS_DIARIAS_UMBRAL);
}

/**
 * Calcula la RMV mínima aplicable (D2):
 * - Si el promedio alcanza 4 h/día, corresponde la RMV completa.
 * - Si es jornada parcial, corresponde (horas pactadas / horas de la empresa) × RMV.
 *
 * @throws RangeError si las horas de la empresa no son positivas.
 */
export function rmvMinimaJornada(rmv: Decimal, params: ParametrosJornada): Decimal {
  if (!esJornadaParcial(params)) return rmv;

  const empresa = new Decimal(params.horasOrdinariasSemanalesEmpresa ?? '48');
  if (empresa.lte(0))
    throw new RangeError('Las horas ordinarias semanales de la empresa deben ser mayores que cero.');

  const pactadas = new Decimal(params.horasSemanalesPactadas as string);
  //La RMV proporcional nunca puede superar la RMV completa.
  return Decimal.min(rmv, rmv.mul(pactadas).div(empresa));
}
