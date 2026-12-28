import type { AccionVistaAuditoria } from '../config/auditoria-tablas.config';
import { clasificarAccionAuditoria } from './clasificar-accion-auditoria.helper';
import type { FilaAuditoriaActividad } from './fila-auditoria-actividad.helper';

/** Acciones de negocio visibles para RRHH y usadas por el filtro `accion`. */
export const ACCIONES_NEGOCIO_AUDITORIA: readonly AccionVistaAuditoria[] = [
  'CREACION',
  'EDICION',
  'BAJA',
  'REACTIVACION',
  'ELIMINACION',
];

/** Resultado de interpretar el filtro `accion` de la línea de tiempo. */
export interface FiltroAccionAuditoria {
  /** Acción técnica exacta que se puede filtrar directamente en Prisma. */
  accionTecnica?: string;
  /** Predicado para acciones de negocio que dependen de los valores auditados. */
  predicado?: (
    fila: Pick<
      FilaAuditoriaActividad,
      'accion' | 'valores_antes' | 'valores_despues'
    >
  ) => boolean;
}

/**
 * Normaliza el texto de acción recibido: quita tildes, pasa a mayúsculas y unifica espacios.
 *
 * @param valor - Acción solicitada en la query.
 * @returns La acción normalizada o `undefined` si no se envió.
 */
export function normalizarAccionAuditoria(
  valor?: string | null
): string | undefined {
  const normalizada = valor
    ?.trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, '_');
  return normalizada || undefined;
}

/**
 * Interpreta el filtro `accion` aceptando tanto acciones de negocio (`CREACION`, `EDICION`,
 * `BAJA`, `REACTIVACION`, `ELIMINACION`) como acciones técnicas (`CREATE`, `UPDATE`, etc.).
 * Las acciones de negocio se evalúan con la misma clasificación que presenta `/actividad`.
 *
 * @param valor - Acción solicitada en la query.
 * @returns La acción técnica a filtrar en Prisma o el predicado de negocio.
 */
export function resolverFiltroAccionAuditoria(
  valor?: string | null
): FiltroAccionAuditoria {
  const normalizada = normalizarAccionAuditoria(valor);
  if (!normalizada) return {};
  if (
    (ACCIONES_NEGOCIO_AUDITORIA as readonly string[]).includes(normalizada)
  ) {
    const esperada = normalizada as AccionVistaAuditoria;
    return {
      predicado: (fila) => clasificarAccionAuditoria(fila) === esperada,
    };
  }
  return { accionTecnica: normalizada };
}
