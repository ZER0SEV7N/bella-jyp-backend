//src/modules/core/audit/helpers/obtener-afectado-fila.helper.ts
import type { TipoAfectadoAuditoria } from '../config/auditoria-tablas.config';
import {
  extraerAfectadoAuditoria,
  type AfectadoAuditoria,
} from './resolver-afectado-auditoria.helper';
import type { FilaAuditoriaActividad } from './fila-auditoria-actividad.helper';

/**
 * Obtiene el afectado de una fila: usa las columnas `afectado_tipo` y `afectado_id` y, si están
 * vacías (registros anteriores al relleno), lo deduce de los valores guardados.
 *
 * @param fila - Fila de auditoría.
 * @returns El afectado, o `null` si no se puede determinar.
 */
export function obtenerAfectadoFila(
  fila: FilaAuditoriaActividad
): AfectadoAuditoria | null {
  if (fila.afectado_tipo) {
    return {
      tipo: fila.afectado_tipo as TipoAfectadoAuditoria,
      id: fila.afectado_id,
    };
  }
  const deducido = extraerAfectadoAuditoria(
    fila.tabla_afectada,
    fila.registro_id,
    fila.valores_antes,
    fila.valores_despues
  );
  //Sin el relleno no se conoce el empleado de un documento de derechohabiente: es mejor no
  //mostrar afectado que mostrar uno incompleto.
  if (!deducido || deducido.derechohabienteId) return null;
  return { tipo: deducido.tipo, id: deducido.id };
}
