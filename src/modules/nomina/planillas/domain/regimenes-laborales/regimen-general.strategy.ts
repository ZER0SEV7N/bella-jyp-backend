//src/modules/nomina/planillas/domain/regimenes-laborales/regimen-general.strategy.ts
import Decimal from 'decimal.js';
import type { EstrategiaRegimenLaboral } from './regimen-laboral.types';

/**
 * Régimen General (TUO D.L. 728): beneficios completos.
 */
export class RegimenGeneralStrategy implements EstrategiaRegimenLaboral {
  readonly codigo = 'GENERAL' as const;
  readonly diasVacacionesAnuales = 30;
  readonly factorCts = '1';
  readonly topeCtsDias = null;

  permiteAsignacionFamiliar(): boolean {
    return true;
  }

  factorGratificacion(): Decimal {
    return new Decimal('1');
  }

  tasaBonificacionGratificacion(eps: boolean): Decimal {
    return new Decimal(eps ? '0.0675' : '0.09');
  }

  aplicaPisoEssalud(): boolean {
    return true;
  }

  calcularAporteSalud(
    base: Decimal,
    _rmv: Decimal,
    essaludPct: Decimal
  ): Decimal {
    return base.mul(essaludPct);
  }
}
