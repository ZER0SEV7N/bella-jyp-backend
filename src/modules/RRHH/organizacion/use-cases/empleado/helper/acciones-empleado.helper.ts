//src/modules/RRHH/organizacion/use-cases/empleado/helper/acciones-empleado.helper.ts
/** Acciones permitidas sobre un colaborador según su situación (COM-M4). */
export interface AccionesEmpleado {
  editar: string | null;
  desactivar: string | null;
  reactivar: string | null;
  cambiar_estado: string | null;
  registrar_derechohabiente: string | null;
}

/** Campos mínimos del legajo necesarios para evaluar sus acciones permitidas. */
export interface EmpleadoParaAcciones {
  activo?: boolean | null;
  deleted_at?: Date | string | null;
  estado_laboral?: string | null;
  nro_documento?: string | null;
}

const MOTIVO_BAJA = 'El colaborador ya se encuentra dado de baja.';
const MOTIVO_SOLO_REACTIVAR =
  'Un colaborador dado de baja no se puede editar; solo se puede reactivar.';
const MOTIVO_ESTADO_INACTIVO =
  'No se puede modificar la situación operativa de un colaborador inactivo o cesado. Debe reactivarlo primero.';
const MOTIVO_SIN_FAMILIARES =
  'No se pueden registrar familiares de un colaborador dado de baja.';

/** Indica si el legajo está operativo (activo y sin baja lógica). */
export function esEmpleadoOperativo(empleado: EmpleadoParaAcciones): boolean {
  return Boolean(empleado.activo) && !empleado.deleted_at;
}

/**
 * Motivo por el que un colaborador ya no se puede reactivar, o `null` si procede reactivarlo.
 */
export function motivoReactivarEmpleado(
  empleado: EmpleadoParaAcciones
): string | null {
  if (!esEmpleadoOperativo(empleado)) return null;
  const documento = empleado.nro_documento
    ? ` con documento ${empleado.nro_documento}`
    : '';
  return `El colaborador${documento} ya se encuentra activo.`;
}

/**
 * Calcula las acciones permitidas sobre un colaborador con `null` si se permite o el motivo si no (COM-M4).
 *
 * @param empleado - Situación del legajo (activo, baja lógica, estado laboral y documento).
 * @returns Objeto con el motivo de bloqueo por acción o `null` si está permitida.
 */
export function calcularAccionesEmpleado(
  empleado: EmpleadoParaAcciones
): AccionesEmpleado {
  if (esEmpleadoOperativo(empleado)) {
    return {
      editar: null,
      desactivar: null,
      reactivar: motivoReactivarEmpleado(empleado),
      cambiar_estado: null,
      registrar_derechohabiente: null,
    };
  }
  return {
    editar: MOTIVO_SOLO_REACTIVAR,
    desactivar: MOTIVO_BAJA,
    reactivar: null,
    cambiar_estado: MOTIVO_ESTADO_INACTIVO,
    registrar_derechohabiente: MOTIVO_SIN_FAMILIARES,
  };
}
