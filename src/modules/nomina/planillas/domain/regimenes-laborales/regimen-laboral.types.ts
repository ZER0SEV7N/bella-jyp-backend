//src/modules/nomina/planillas/domain/regimenes-laborales/regimen-laboral.types.ts
import type Decimal from 'decimal.js';

/** Regímenes comerciales soportados por la empresa. */
export type RegimenLaboral =
  | 'GENERAL'
  | 'PEQUENA_EMPRESA'
  | 'MICROEMPRESA';

/** Cobertura de salud elegida por una microempresa REMYPE. */
export type SaludMicroempresa = 'SIS_MYPE' | 'ESSALUD';

/**
 * Contrato común del patrón Strategy para los beneficios del régimen laboral.
 * Las fórmulas son puras y reciben sus bases ya validadas.
 */
export interface EstrategiaRegimenLaboral {
  readonly codigo: RegimenLaboral;
  readonly diasVacacionesAnuales: number;
  readonly factorCts: string;
  readonly topeCtsDias: number | null;

  permiteAsignacionFamiliar(): boolean;
  factorGratificacion(): Decimal;
  tasaBonificacionGratificacion(eps: boolean): Decimal;
  /** Indica si el régimen aporta a EsSalud y, por tanto, aplica la base mínima de 1 RMV. */
  aplicaPisoEssalud(): boolean;
  calcularAporteSalud(
    base: Decimal,
    rmv: Decimal,
    essaludPct: Decimal
  ): Decimal;
}
