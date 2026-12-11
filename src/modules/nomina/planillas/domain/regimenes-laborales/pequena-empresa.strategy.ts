//src/modules/nomina/planillas/domain/regimenes-laborales/pequena-empresa.strategy.ts
import Decimal from 'decimal.js';
import type { EstrategiaRegimenLaboral } from './regimen-laboral.types';

/**
 * Pequeña Empresa REMYPE (D.S. 013-2013-PRODUCE): beneficios al 50 %,
 * sin asignación familiar y con tope de CTS.
 */
export class PequenaEmpresaStrategy implements EstrategiaRegimenLaboral {
  readonly codigo = 'PEQUENA_EMPRESA' as const;
  readonly diasVacacionesAnuales = 15;
  readonly factorCts = '0.5';
  readonly topeCtsDias = 90;

  permiteAsignacionFamiliar(): boolean {
    return false;
  }

  factorGratificacion(): Decimal {
    return new Decimal('0.5');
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
