//src/modules/nomina/planillas/helpers/colaborador-planilla.helper.ts
import type { ColaboradorPlanillaDto } from '@jyp/shared-contracts';

/**
 * Datos mínimos del empleado y sus relaciones actuales usados como respaldo cuando la
 * instantánea de la planilla no contiene cabecera (PLA-M2).
 */
export interface EmpleadoRespaldoPlanilla {
  nombre?: string | null;
  apellido?: string | null;
  nro_documento?: string | null;
  asig_familiar?: boolean | null;
  cargo?: { nombre?: string | null } | null;
  area?: { nombre?: string | null } | null;
  dato_financiero?: {
    regimen_pension?: { nombre?: string | null } | null;
  } | null;
}

function textoLimpio(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

function leerCabeceraSnapshot(snapshot: unknown): Record<string, unknown> | null {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return null;
  const cabecera = (snapshot as { cabecera?: unknown }).cabecera;
  if (!cabecera || typeof cabecera !== 'object' || Array.isArray(cabecera)) return null;
  return cabecera as Record<string, unknown>;
}

function nombreCompletoRespaldo(empleado?: EmpleadoRespaldoPlanilla | null): string {
  return `${empleado?.nombre ?? ''} ${empleado?.apellido ?? ''}`.trim();
}

/**
 * Construye el objeto explícito `colaborador` del detalle de planilla (PLA-M2).
 * Prioriza la cabecera histórica del snapshot (la misma que usa la boleta) y completa
 * cualquier dato ausente con las relaciones actuales del empleado.
 * @param snapshot - Contenido Json de snapshot_calculo de la planilla.
 * @param empleado - Empleado con cargo, área y régimen de pensión para respaldo.
 * @returns Objeto colaborador con los seis campos del contrato compartido.
 */
export function construirColaboradorPlanilla(
  snapshot: unknown,
  empleado?: EmpleadoRespaldoPlanilla | null
): ColaboradorPlanillaDto {
  const cabecera = leerCabeceraSnapshot(snapshot) ?? {};
  const nombreCabecera = textoLimpio(cabecera.nombre_completo);

  return {
    nombre_completo: nombreCabecera || nombreCompletoRespaldo(empleado),
    nro_documento:
      textoLimpio(cabecera.nro_documento) || (empleado?.nro_documento ?? ''),
    cargo: textoLimpio(cabecera.cargo) || (empleado?.cargo?.nombre ?? ''),
    area: textoLimpio(cabecera.area) || (empleado?.area?.nombre ?? ''),
    regimen_pension:
      textoLimpio(cabecera.regimen_pension) ||
      (empleado?.dato_financiero?.regimen_pension?.nombre ?? ''),
    asignacion_familiar:
      typeof cabecera.asignacion_familiar === 'boolean'
        ? cabecera.asignacion_familiar
        : Boolean(empleado?.asig_familiar),
  };
}
