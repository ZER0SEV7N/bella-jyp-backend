//src/modules/RRHH/organizacion/use-cases/derechohabiente/helper/acciones-derechohabiente.helper.ts
/** Acciones permitidas sobre un derechohabiente (COM-M4). */
export interface AccionesDerechohabiente {
  desactivar: string | null;
  reactivar: string | null;
}

/** Campos mínimos para evaluar las acciones de un derechohabiente. */
export interface DerechohabienteParaAcciones {
  activo: boolean;
  titular_activo?: boolean | null;
}

/**
 * Motivo por el que no se puede reactivar un derechohabiente, o `null` si está permitido.
 */
export function motivoReactivarDerechohabiente(
  datos: DerechohabienteParaAcciones
): string | null {
  if (datos.activo) return 'El familiar ya se encuentra activo en el sistema.';
  if (datos.titular_activo === false)
    return 'El colaborador titular no existe, ha sido cesado o está inactivo.';
  return null;
}

/**
 * Calcula las acciones permitidas sobre un derechohabiente con `null` si se permite o el motivo si no (COM-M4).
 *
 * @param datos - Estado del familiar y de su titular.
 * @returns Objeto con el motivo de bloqueo por acción o `null` si está permitida.
 */
export function calcularAccionesDerechohabiente(
  datos: DerechohabienteParaAcciones
): AccionesDerechohabiente {
  return {
    desactivar: datos.activo
      ? null
      : 'El derechohabiente ya ha sido dado de baja.',
    reactivar: motivoReactivarDerechohabiente(datos),
  };
}
