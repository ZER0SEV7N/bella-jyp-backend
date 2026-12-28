//src/modules/RRHH/solicitudes/helpers/acciones-solicitud.helper.ts
import { ConflictException, ForbiddenException } from '@nestjs/common';

/** Acciones permitidas sobre una solicitud de RRHH (COM-M4). */
export interface AccionesSolicitud {
  tomar: string | null;
  aprobar: string | null;
  rechazar: string | null;
  anular: string | null;
}

/** Campos mínimos de una solicitud necesarios para evaluar sus acciones permitidas. */
export interface SolicitudParaAcciones {
  codigo?: string | null;
  estado: string;
  responsable_id?: string | null;
}

const ROLES_GESTION = new Set(['ADMIN', 'RRHH']);
const MOTIVO_RESPONSABLE = 'Solo el responsable asignado puede evaluar esta solicitud.';

function solicitudAbierta(estado: string): boolean {
  return estado === 'PENDIENTE' || estado === 'EN_REVISION';
}

function motivoSolicitudCerrada(solicitud: SolicitudParaAcciones): string {
  const codigo = solicitud.codigo ? ` ${solicitud.codigo}` : '';
  return `La solicitud${codigo} se encuentra en estado ${solicitud.estado}.`;
}

function motivoRolGestion(rol?: string | null): string | null {
  if (rol && !ROLES_GESTION.has(rol))
    return 'Solo ADMIN o RRHH pueden gestionar solicitudes.';
  return null;
}

/**
 * Motivo por el que no se puede tomar (asignar revisión) una solicitud, o `null` si está permitido.
 */
export function motivoTomarSolicitud(
  solicitud: SolicitudParaAcciones,
  usuarioId: string | null,
  rol?: string | null
): string | null {
  if (!solicitudAbierta(solicitud.estado))
    return motivoSolicitudCerrada(solicitud);
  const motivoRol = motivoRolGestion(rol);
  if (motivoRol) return motivoRol;
  if (solicitud.responsable_id && solicitud.responsable_id !== usuarioId)
    return 'La solicitud ya se encuentra tomada por otro revisor.';
  return null;
}

/**
 * Motivo por el que no se puede evaluar (aprobar o rechazar) una solicitud, o `null` si está permitido.
 */
export function motivoEvaluarSolicitud(
  solicitud: SolicitudParaAcciones,
  usuarioId: string | null,
  rol?: string | null
): string | null {
  if (!solicitudAbierta(solicitud.estado))
    return motivoSolicitudCerrada(solicitud);
  const motivoRol = motivoRolGestion(rol);
  if (motivoRol) return motivoRol;
  if (solicitud.estado !== 'EN_REVISION')
    return 'La solicitud debe encontrarse en EN_REVISION antes de ser evaluada.';
  if (!solicitud.responsable_id)
    return 'La solicitud no tiene un responsable asignado.';
  if (solicitud.responsable_id !== usuarioId) return MOTIVO_RESPONSABLE;
  return null;
}

/**
 * Motivo por el que no se puede anular una solicitud, o `null` si está permitido.
 */
export function motivoAnularSolicitud(
  solicitud: SolicitudParaAcciones,
  rol?: string | null
): string | null {
  if (!solicitudAbierta(solicitud.estado))
    return motivoSolicitudCerrada(solicitud);
  return motivoRolGestion(rol);
}

/**
 * Calcula las acciones permitidas sobre una solicitud con `null` si se permite o el motivo si no (COM-M4).
 *
 * @param solicitud - Estado, código y responsable actual de la solicitud.
 * @param usuarioId - Usuario autenticado que consulta o ejecuta la acción.
 * @param rol - Rol del usuario autenticado, si se conoce.
 * @returns Objeto con el motivo de bloqueo por acción o `null` si está permitida.
 */
export function calcularAccionesSolicitud(
  solicitud: SolicitudParaAcciones,
  usuarioId: string | null = null,
  rol?: string | null
): AccionesSolicitud {
  return {
    tomar: motivoTomarSolicitud(solicitud, usuarioId, rol),
    aprobar: motivoEvaluarSolicitud(solicitud, usuarioId, rol),
    rechazar: motivoEvaluarSolicitud(solicitud, usuarioId, rol),
    anular: motivoAnularSolicitud(solicitud, rol),
  };
}

/**
 * Valida la acción solicitada con el mismo cálculo que se devuelve en `acciones` (COM-M4).
 *
 * @param solicitud - Estado, código y responsable actual de la solicitud.
 * @param accion - Acción que se intenta ejecutar.
 * @param usuarioId - Usuario autenticado que ejecuta la acción.
 * @param rol - Rol del usuario autenticado, si se conoce.
 * @throws {ConflictException} Si la acción no está permitida por el estado o asignación.
 * @throws {ForbiddenException} Si otro usuario intenta evaluar una solicitud tomada por el responsable.
 */
export function validarAccionSolicitud(
  solicitud: SolicitudParaAcciones,
  accion: keyof AccionesSolicitud,
  usuarioId: string | null = null,
  rol?: string | null
): void {
  const motivo = calcularAccionesSolicitud(solicitud, usuarioId, rol)[accion];
  if (!motivo) return;
  if (motivo === MOTIVO_RESPONSABLE) throw new ForbiddenException(motivo);
  throw new ConflictException({ title: 'Acción no permitida', detail: motivo });
}
