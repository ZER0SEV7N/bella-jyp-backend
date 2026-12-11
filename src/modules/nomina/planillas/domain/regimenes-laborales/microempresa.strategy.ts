//src/modules/nomina/planillas/domain/regimenes-laborales/microempresa.strategy.ts
import Decimal from 'decimal.js';
import type {
  EstrategiaRegimenLaboral,
  SaludMicroempresa,
} from './regimen-laboral.types';

/** Aporte mensual fijo del SIS semicontributivo para microempresas REMYPE. */
export const APORTE_SIS_MYPE = '15';

/**
 * Microempresa REMYPE (D.S. 013-2013-PRODUCE): sin gratificación ni CTS.
 * La salud puede ser SIS semicontributivo (S/ 15) o EsSalud (9 %).
 */
export class MicroempresaStrategy implements EstrategiaRegimenLaboral {
  readonly codigo = 'MICROEMPRESA' as const;
  readonly diasVacacionesAnuales = 15;
  readonly factorCts = '0';
  readonly topeCtsDias = 0;

  constructor(private readonly salud: SaludMicroempresa = 'SIS_MYPE') {}

  permiteAsignacionFamiliar(): boolean {
    return false;
  }

  factorGratificacion(): Decimal {
    return new Decimal('0');
  }

  tasaBonificacionGratificacion(_eps: boolean): Decimal {
    return new Decimal('0');
  }

  aplicaPisoEssalud(): boolean {
    return this.salud === 'ESSALUD';
  }

  calcularAporteSalud(
    base: Decimal,
    _rmv: Decimal,
    essaludPct: Decimal
  ): Decimal {
    return this.salud === 'ESSALUD'
      ? base.mul(essaludPct)
      : new Decimal(APORTE_SIS_MYPE);
  }
}
