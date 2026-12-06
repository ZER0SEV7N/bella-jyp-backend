//src/modules/core/audit/helpers/formatear-valor-auditoria.helper.ts
/**
 * Punto de entrada de compatibilidad para formateo de valores de auditoría.
 * La implementación vive en módulos pequeños por responsabilidad.
 */
export type {
  NombreResueltoAuditoria,
  NombresResueltosAuditoria,
} from './nombres-auditoria.helper';
export {
  crearNombresResueltosVacios,
  humanizarAuditoria,
} from './nombres-auditoria.helper';
export {
  formatearValorAuditoria,
  inferirConfigCampoAuditoria,
} from './formatear-valor-campo.helper';
export {
  compararListaAuditoria,
  ordenarSegunConfig,
} from './comparar-lista-auditoria.helper';
