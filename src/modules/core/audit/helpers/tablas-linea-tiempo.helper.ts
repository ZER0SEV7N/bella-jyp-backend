import {
  MODULOS_LINEA_TIEMPO,
  type ModuloLineaTiempo,
} from '../schemas/linea-tiempo-afectado.schema';
import { TABLAS_AUDITORIA } from '../config/auditoria-tablas.config';

/** Tabla de marcaciones excluida cuando se pide `excluir_marcaciones=true`. */
export const TABLA_MARCACIONES = 'asistencia_marcacion';

/**
 * Tablas de auditoría que agrupa cada módulo de la línea de tiempo del colaborador (AUD-M4).
 * Respeta las tablas configuradas en el registro de auditoría y se intersecta con los permisos
 * del rol dentro de `construirFiltroBase`.
 */
export const TABLAS_POR_MODULO_LINEA_TIEMPO: Record<
  ModuloLineaTiempo,
  readonly string[]
> = {
  FICHA: ['empleados'],
  CONTRATOS: ['contratos'],
  FAMILIARES: ['derechohabientes', 'derechohabiente_documentos'],
  DATOS_PAGO: ['dato_financiero'],
  SOLICITUDES: ['solicitud'],
  ASISTENCIA: [
    'asistencia_marcacion',
    'asistencia_decision',
    'asistencia_jornada',
    'incidencias_mes',
  ],
};

/**
 * Resuelve las tablas que debe consultar la línea de tiempo según el módulo y la exclusión
 * de marcaciones.
 *
 * @param modulo - Módulo agrupado seleccionado.
 * @param excluirMarcaciones - Si es `true`, quita `asistencia_marcacion`.
 * @returns Lista de tablas o `undefined` si no se pidió ningún filtro de tablas.
 */
export function resolverTablasLineaTiempo(
  modulo?: ModuloLineaTiempo,
  excluirMarcaciones = false
): string[] | undefined {
  if (!modulo && !excluirMarcaciones) return undefined;

  const base = modulo
    ? TABLAS_POR_MODULO_LINEA_TIEMPO[modulo]
    : Object.keys(TABLAS_AUDITORIA);
  const tablas = [...base];
  return excluirMarcaciones
    ? tablas.filter((tabla) => tabla !== TABLA_MARCACIONES)
    : tablas;
}

export { MODULOS_LINEA_TIEMPO };
