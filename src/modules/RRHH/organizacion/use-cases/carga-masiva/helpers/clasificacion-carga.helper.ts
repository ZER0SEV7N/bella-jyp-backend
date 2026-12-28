//src/modules/RRHH/organizacion/use-cases/carga-masiva/helpers/clasificacion-carga.helper.ts

export type ClasificacionFilaCarga = 'nuevo' | 'existe' | 'cesado';

export interface EmpleadoClasificableCarga {
  estado_laboral?: string | null;
  deleted_at?: Date | null;
  activo?: boolean | null;
}

/**
 * Indica si el registro de colaborador corresponde a un cesado que la carga masiva no debe tocar.
 * Incluye cese lógico (`deleted_at`), estado laboral CESADO/DESPEDIDO y legajos inactivos.
 */
export function esEmpleadoCesado(empleado: EmpleadoClasificableCarga): boolean {
  return (
    empleado.deleted_at != null ||
    empleado.estado_laboral === 'CESADO' ||
    empleado.estado_laboral === 'DESPEDIDO' ||
    empleado.activo === false
  );
}

/**
 * Clasifica una fila según el documento encontrado en base de datos:
 * `nuevo` si no existe, `cesado` si es un cesado y `existe` si es un colaborador activo.
 */
export function clasificarEmpleadoCarga(
  empleado: EmpleadoClasificableCarga | null
): ClasificacionFilaCarga {
  if (!empleado) return 'nuevo';
  return esEmpleadoCesado(empleado) ? 'cesado' : 'existe';
}

/**
 * Mensaje único para rechazar filas de colaboradores cesados en pre-validación y procesamiento.
 */
export function mensajeEmpleadoCesado(documento: string): string {
  return `El colaborador con documento ${documento} está cesado; la carga masiva no puede modificarlo ni reactivarlo.`;
}
