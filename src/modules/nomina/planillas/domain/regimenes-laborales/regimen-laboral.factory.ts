//src/modules/nomina/planillas/domain/regimenes-laborales/regimen-laboral.factory.ts
import { MicroempresaStrategy } from './microempresa.strategy';
import { PequenaEmpresaStrategy } from './pequena-empresa.strategy';
import { RegimenGeneralStrategy } from './regimen-general.strategy';
import type {
  EstrategiaRegimenLaboral,
  RegimenLaboral,
  SaludMicroempresa,
} from './regimen-laboral.types';

const GENERAL = new RegimenGeneralStrategy();
const PEQUENA_EMPRESA = new PequenaEmpresaStrategy();
const MICRO_SIS = new MicroempresaStrategy('SIS_MYPE');
const MICRO_ESSALUD = new MicroempresaStrategy('ESSALUD');

/**
 * Selecciona la estrategia de beneficios del régimen laboral configurado.
 * Acepta `GENERAL_PRIVADO` como alias histórico y cae en General si llega vacío.
 */
export function obtenerEstrategiaRegimen(
  regimen: RegimenLaboral | 'GENERAL_PRIVADO' | null | undefined,
  saludMicroempresa: SaludMicroempresa | null | undefined = 'SIS_MYPE'
): EstrategiaRegimenLaboral {
  switch (regimen ?? 'GENERAL') {
    case 'PEQUENA_EMPRESA':
      return PEQUENA_EMPRESA;
    case 'MICROEMPRESA':
      return saludMicroempresa === 'ESSALUD' ? MICRO_ESSALUD : MICRO_SIS;
    case 'GENERAL':
    case 'GENERAL_PRIVADO':
      return GENERAL;
    default:
      throw new RangeError(`Régimen laboral no soportado: ${String(regimen)}.`);
  }
}
