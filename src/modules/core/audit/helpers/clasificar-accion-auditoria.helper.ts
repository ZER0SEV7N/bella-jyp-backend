//src/modules/core/audit/helpers/clasificar-accion-auditoria.helper.ts
import type { AccionVistaAuditoria } from '../config/auditoria-tablas.config';
import { ACCION_MASIVA } from './auditoria-referencias.constants';
import type { FilaAuditoriaActividad } from './fila-auditoria-actividad.helper';

type Valores = Record<string, unknown>;

/** Normaliza un valor JSONB a un objeto plano o `null`. */
export function comoValores(valor: unknown): Valores | null {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
    ? (valor as Valores)
    : null;
}

function estaDadoDeBaja(valores: Valores | null): boolean {
  return Boolean(valores && (valores.deleted_at || valores.activo === false));
}

function textoONada(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}

function esUpsertNuevo(despues: Valores | null): boolean {
  const creado = Date.parse(textoONada(despues?.created_at));
  const actualizado = Date.parse(textoONada(despues?.updated_at));
  return (
    Number.isFinite(creado) &&
    Number.isFinite(actualizado) &&
    Math.abs(actualizado - creado) < 2000
  );
}

/**
 * Traduce la acción técnica a la acción de negocio que ve RRHH. Un `UPDATE` que llena `deleted_at`
 * o pasa `activo` a `false` es una baja, y el inverso es una reactivación. Un `UPSERT` no guarda el
 * estado previo, así que se considera creación si la fila tiene `created_at` igual a `updated_at`.
 *
 * @param fila - Fila de auditoría.
 * @returns La acción de negocio.
 */
export function clasificarAccionAuditoria(
  fila: Pick<
    FilaAuditoriaActividad,
    'accion' | 'valores_antes' | 'valores_despues'
  >
): AccionVistaAuditoria {
  const accion = fila.accion.toUpperCase();
  if (accion === 'CREATE') return 'CREACION';
  if (accion === 'DELETE') return 'ELIMINACION';
  if (ACCION_MASIVA[accion]) return ACCION_MASIVA[accion];

  const antes = comoValores(fila.valores_antes);
  const despues = comoValores(fila.valores_despues);
  if (accion === 'UPSERT')
    return esUpsertNuevo(despues) ? 'CREACION' : 'EDICION';
  if (accion !== 'UPDATE' || !antes || !despues) return 'EDICION';

  const antesDeBaja = estaDadoDeBaja(antes);
  const despuesDeBaja = estaDadoDeBaja(despues);
  if (!antesDeBaja && despuesDeBaja) return 'BAJA';
  if (antesDeBaja && !despuesDeBaja) return 'REACTIVACION';
  return 'EDICION';
}
