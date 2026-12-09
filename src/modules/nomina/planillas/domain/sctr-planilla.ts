//src/modules/nomina/planillas/domain/sctr-planilla.ts
import Decimal from 'decimal.js';
import { Dinero, decimal } from './dinero-planilla';
import type { EntradaPlanilla } from './planilla.types';

export type SctrCondicion = 'PUBLICO' | 'PRIVADO';

export interface AportesSctr {
  aporteSalud: Decimal;
  aportePension: Decimal;
}

/**
 * Calcula el aporte SCTR de una cobertura (D.S. 009-97-SA, Anexo 5).
 * Es 100 % a cargo del empleador: no se agrega a los descuentos del trabajador.
 * @throws RangeError si la cobertura está activa sin condición válida o con tasa fuera de rango.
 */
function calcularAporteSctr(
  activo: boolean | undefined,
  condicion: SctrCondicion | null | undefined,
  tasa: string | null | undefined,
  base: Decimal,
  etiqueta: string
): Decimal {
  if (!activo) return new Dinero(0);

  if (condicion !== 'PUBLICO' && condicion !== 'PRIVADO')
    throw new RangeError(`El SCTR ${etiqueta} requiere una condición PUBLICO o PRIVADO.`);

  const porcentaje = decimal(tasa ?? '0');
  if (porcentaje.lte(0) || porcentaje.gt(100))
    throw new RangeError(`La tasa SCTR ${etiqueta} debe ser mayor a cero y no exceder 100 %.`);

  return base.mul(porcentaje).div(100);
}

/**
 * Calcula SCTR Salud y SCTR Pensión sobre la remuneración del período.
 * Ambas coberturas son independientes y pueden coexistir con EPS.
 */
export function calcularAportesSctr(
  entrada: EntradaPlanilla,
  base: Decimal
): AportesSctr {
  return {
    aporteSalud: calcularAporteSctr(
      entrada.sctr_salud,
      entrada.sctr_salud_condicion,
      entrada.sctr_salud_tasa,
      base,
      'Salud'
    ),
    aportePension: calcularAporteSctr(
      entrada.sctr_pension,
      entrada.sctr_pension_condicion,
      entrada.sctr_pension_tasa,
      base,
      'Pensión'
    ),
  };
}
