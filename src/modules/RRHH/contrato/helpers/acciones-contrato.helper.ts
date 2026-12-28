//src/modules/RRHH/contrato/helpers/acciones-contrato.helper.ts
import {
  puedeTransicionarContrato,
  type EstadoContrato,
} from '../domain/transiciones-contrato';

/** Acciones permitidas sobre un contrato laboral (COM-M4). */
export interface AccionesContrato {
  editar: string | null;
  subir_pdf: string | null;
  renovar: string | null;
  anular: string | null;
}

/** Campos mínimos de un contrato necesarios para evaluar sus acciones permitidas. */
export interface ContratoParaAcciones {
  estado: string;
  url?: string | null;
  fecha_fin?: Date | string | null;
  deleted_at?: Date | string | null;
  empleado_activo?: boolean | null;
}

function tieneArchivo(url?: string | null): boolean {
  return url != null && url !== '';
}

function motivoContratoAnulado(
  deleted_at?: Date | string | null
): string | null {
  return deleted_at ? 'El contrato está anulado y no admite cambios.' : null;
}

/**
 * Motivo por el que no se puede editar un contrato, o `null` si está permitido.
 */
export function motivoEditarContrato(
  contrato: ContratoParaAcciones
): string | null {
  const anulado = motivoContratoAnulado(contrato.deleted_at);
  if (anulado) return anulado;
  if (tieneArchivo(contrato.url))
    return 'El contrato ya cuenta con un documento PDF firmado y sellado. No es editable.';
  return null;
}

/**
 * Motivo por el que no se puede subir el PDF de un contrato, o `null` si está permitido.
 */
export function motivoSubirPdfContrato(
  contrato: ContratoParaAcciones
): string | null {
  const anulado = motivoContratoAnulado(contrato.deleted_at);
  if (anulado) return anulado;
  if (tieneArchivo(contrato.url))
    return 'El contrato ya tiene un PDF asociado. No se puede subir otro.';
  return null;
}

/**
 * Motivo por el que no se puede renovar un contrato, o `null` si está permitido.
 */
export function motivoRenovarContrato(
  contrato: ContratoParaAcciones
): string | null {
  if (contrato.deleted_at)
    return `No se puede renovar un contrato en estado ${contrato.estado}.`;
  if (contrato.empleado_activo === false)
    return 'No se puede prorrogar un contrato para un colaborador inactivo o cesado.';
  if (contrato.estado === 'RENOVADO')
    return 'Este contrato ya fue renovado previamente por otra adenda.';
  if (
    !puedeTransicionarContrato(contrato.estado as EstadoContrato, 'RENOVADO')
  )
    return `No se puede renovar un contrato en estado ${contrato.estado}.`;
  if (!contrato.fecha_fin)
    return 'No se puede renovar un contrato sin fecha de fin; anúlelo o registre uno nuevo.';
  return null;
}

/**
 * Motivo por el que no se puede anular un contrato, o `null` si está permitido.
 */
export function motivoAnularContrato(
  contrato: ContratoParaAcciones
): string | null {
  if (contrato.deleted_at) return motivoContratoAnulado(contrato.deleted_at);
  if (contrato.estado === 'ANULADO')
    return 'El contrato ya se encuentra en estado ANULADO.';
  if (tieneArchivo(contrato.url))
    return 'El contrato ya cuenta con un PDF firmado adjunto y no puede anularse.';
  if (!puedeTransicionarContrato(contrato.estado as EstadoContrato, 'ANULADO'))
    return `No se puede anular un contrato en estado ${contrato.estado}.`;
  return null;
}

/**
 * Calcula las acciones permitidas sobre un contrato con `null` si se permite o el motivo si no (COM-M4).
 *
 * @param contrato - Estado, archivo, fecha de fin y estado del empleado.
 * @returns Objeto con el motivo de bloqueo por acción o `null` si está permitida.
 */
export function calcularAccionesContrato(
  contrato: ContratoParaAcciones
): AccionesContrato {
  return {
    editar: motivoEditarContrato(contrato),
    subir_pdf: motivoSubirPdfContrato(contrato),
    renovar: motivoRenovarContrato(contrato),
    anular: motivoAnularContrato(contrato),
  };
}
