//src/modules/nomina/planillas/domain/salud-planilla.ts
import Decimal from 'decimal.js';
import { Dinero, decimal } from './dinero-planilla';
import type { EntradaPlanilla } from './planilla.types';

/** Fracción del aporte de salud que queda en EsSalud cuando el trabajador está en EPS. */
const ESSALUD_EPS_FRACCION = '0.75';
/** Fracción del aporte de salud que se declara como Crédito EPS (casilla 602). */
const CREDITO_EPS_FRACCION = '0.25';

export interface AportesSalud {
  aporteEssalud: Decimal;
  creditoEps: Decimal;
  descuentoEps: Decimal;
}

/** Indica si el régimen de salud corresponde a EPS (solo EPS o EsSalud + EPS). */
export function esModalidadEps(regimenSalud: string): boolean {
  return regimenSalud === 'EPS' || regimenSalud === 'ESSALUD_Y_EPS';
}

/**
 * Divide el aporte patronal de salud ya calculado entre EsSalud y Crédito EPS (Ley 26790 y D.S. 009-97-SA).
 * En EPS el total se reparte 75 % EsSalud (6.75 %) y 25 % Crédito EPS (2.25 %).
 * El copago configurado solo se descuenta cuando el trabajador está en EPS.
 * @throws RangeError si el copago es negativo.
 */
export function calcularAportesSalud(
  entrada: EntradaPlanilla,
  aporteTotal: Decimal
): AportesSalud {
  const copago = decimal(entrada.eps_adicional ?? '0');
  if (copago.lt(0))
    throw new RangeError('El copago o plan adicional de EPS no puede ser negativo.');

  if (!esModalidadEps(entrada.regimen_salud))
    return {
      aporteEssalud: aporteTotal,
      creditoEps: new Dinero(0),
      descuentoEps: new Dinero(0),
    };

  return {
    aporteEssalud: aporteTotal.mul(ESSALUD_EPS_FRACCION),
    creditoEps: aporteTotal.mul(CREDITO_EPS_FRACCION),
    descuentoEps: copago,
  };
}
