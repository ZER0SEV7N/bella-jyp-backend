//src/modules/nomina/planillas/domain/regimenes-laborales/index.ts
export type {
  EstrategiaRegimenLaboral,
  RegimenLaboral,
  SaludMicroempresa,
} from './regimen-laboral.types';
export { obtenerEstrategiaRegimen } from './regimen-laboral.factory';
export { RegimenGeneralStrategy } from './regimen-general.strategy';
export { PequenaEmpresaStrategy } from './pequena-empresa.strategy';
export { MicroempresaStrategy, APORTE_SIS_MYPE } from './microempresa.strategy';
