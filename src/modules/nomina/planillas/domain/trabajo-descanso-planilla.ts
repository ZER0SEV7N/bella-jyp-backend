//src/modules/nomina/planillas/domain/trabajo-descanso-planilla.ts
import type Decimal from 'decimal.js';

/**
 * Calcula el pago adicional por trabajar un descanso semanal u feriado sin descanso
 * sustitutorio. La remuneración ordinaria del descanso ya está incluida en el sueldo,
 * por lo que el adicional equivale a dos días: la labor efectuada y la sobretasa 100 %.
 *
 * @param baseDia Remuneración diaria ordinaria.
 * @param diasPagados Días de descanso trabajados sin sustituto.
 * @returns Importe adicional a pagar.
 */
export function calcularPagoTrabajoDescanso(
  baseDia: Decimal,
  diasPagados: number
): Decimal {
  if (!Number.isSafeInteger(diasPagados) || diasPagados < 0)
    throw new RangeError('Los días de descanso pagados deben ser enteros no negativos.');

  return baseDia.mul(diasPagados).mul(2);
}
