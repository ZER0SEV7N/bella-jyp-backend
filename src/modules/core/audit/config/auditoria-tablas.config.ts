//src/modules/core/audit/config/auditoria-tablas.config.ts
import type {
  CampoAuditoriaConfig,
  PlantillasResumenAuditoria,
  TablaAuditoriaConfig,
} from './auditoria-tipos.config';
import { TABLAS_AUDITORIA_ASISTENCIA } from './tablas-asistencia.config';
import { TABLAS_AUDITORIA_NOMINA } from './tablas-nomina.config';
import { TABLAS_AUDITORIA_ORGANIZACION } from './tablas-organizacion.config';
import { TABLAS_AUDITORIA_RRHH } from './tablas-rrhh.config';

export type {
  AccionVistaAuditoria,
  CampoAuditoriaConfig,
  EntidadReferenciaAuditoria,
  OrigenAfectadoAuditoria,
  PlantillasResumenAuditoria,
  TablaAuditoriaConfig,
  TipoAfectadoAuditoria,
  TipoCampoAuditoria,
} from './auditoria-tipos.config';
export { ETIQUETAS_ACCION_AUDITORIA } from './auditoria-tipos.config';
export { TABLAS_PERMITIDAS_CONTADOR } from './tablas-nomina.config';

/**
 * Registro único de las tablas que RRHH puede ver en la auditoría (AUD-F4, AUD-M2).
 * Se compone de los catálogos de organización, RRHH y asistencia para mantener
 * cada bloque por debajo del límite de tamaño del proyecto.
 */
export const TABLAS_AUDITORIA: Record<string, TablaAuditoriaConfig> = {
  ...TABLAS_AUDITORIA_ORGANIZACION,
  ...TABLAS_AUDITORIA_RRHH,
  ...TABLAS_AUDITORIA_ASISTENCIA,
  ...TABLAS_AUDITORIA_NOMINA,
};

/**
 * Tablas de auditoría visibles para el rol RRHH (AUD-F4). Lista fija y explícita: agregar una
 * entrada a {@link TABLAS_AUDITORIA} no abre la tabla a RRHH sin decidirlo aquí.
 * Excluye tablas de seguridad o sistema como `usuarios` y `tokens_seguridad`.
 */
export const TABLAS_PERMITIDAS_RRHH = [
  'area',
  'cargo',
  'jornada',
  'jornada_area',
  'empleados',
  'contratos',
  'derechohabientes',
  'derechohabiente_documentos',
  'dato_financiero',
  'solicitud',
  'asistencia_marcacion',
  'asistencia_jornada',
  'asistencia_decision',
  'asistencia_calendario',
  'incidencias_mes',
] as const;

/**
 * Plantillas de resumen para tablas sin configuración propia (por ejemplo `usuarios`).
 */
export const RESUMEN_GENERICO_AUDITORIA: Required<PlantillasResumenAuditoria> =
  {
    CREACION: 'Creó un registro en {modulo}',
    EDICION: 'Editó un registro en {modulo}: {campos}',
    BAJA: 'Dio de baja un registro en {modulo}',
    REACTIVACION: 'Reactivó un registro en {modulo}',
    ELIMINACION: 'Eliminó un registro en {modulo}',
  };

/**
 * Etiquetas de campos de tablas que RRHH no ve pero ADMIN y CONTADOR sí (por ejemplo `usuarios`).
 */
const ETIQUETAS_TABLAS_NO_RRHH: Record<string, string> = {
  rol: 'Rol del sistema',
};

/**
 * Diccionario plano de etiquetas por nombre de campo, derivado de {@link TABLAS_AUDITORIA}
 * (AUD-M2). Cuando dos tablas llaman distinto a un mismo campo, gana la primera; para la etiqueta
 * exacta de una tabla use {@link obtenerEtiquetaCampoAuditoria}.
 */
export const ETIQUETAS_CAMPOS_AUDITORIA: Record<string, string> = (() => {
  const etiquetas: Record<string, string> = { ...ETIQUETAS_TABLAS_NO_RRHH };
  for (const tabla of Object.values(TABLAS_AUDITORIA)) {
    for (const [campo, config] of Object.entries(tabla.campos)) {
      etiquetas[campo] ??= config.etiqueta;
    }
  }
  return etiquetas;
})();

/**
 * Obtiene la configuración de un campo de una tabla auditada.
 *
 * @param tabla - Nombre técnico de la tabla.
 * @param campo - Nombre técnico del campo.
 * @returns La configuración del campo o `undefined` si no está registrado.
 */
export function obtenerConfigCampoAuditoria(
  tabla: string,
  campo: string
): CampoAuditoriaConfig | undefined {
  return TABLAS_AUDITORIA[tabla]?.campos[campo];
}

/**
 * Obtiene la etiqueta legible de un campo; si no existe, devuelve su nombre técnico para que
 * agregar columnas no rompa la vista (AUD-M2).
 *
 * @param tabla - Nombre técnico de la tabla, o `undefined` si no se conoce.
 * @param campo - Nombre técnico del campo.
 * @returns La etiqueta de la tabla, la etiqueta genérica o el nombre del campo.
 */
export function obtenerEtiquetaCampoAuditoria(
  tabla: string | undefined,
  campo: string
): string {
  const propia = tabla
    ? TABLAS_AUDITORIA[tabla]?.campos[campo]?.etiqueta
    : undefined;
  return propia ?? ETIQUETAS_CAMPOS_AUDITORIA[campo] ?? campo;
}
