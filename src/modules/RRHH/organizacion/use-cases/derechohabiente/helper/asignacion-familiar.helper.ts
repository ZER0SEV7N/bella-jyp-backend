import type { Prisma } from '@prisma/client';
import { ServerTime } from '@/common/utils/server-time';

/** Vínculos que representan hijos y pueden sustentar asignación familiar (Ley 25129). */
export const VINCULOS_HIJO = [
  'HIJO_MENOR',
  'HIJO_MAYOR_ESTUDIANTE',
  'HIJO_MAYOR_INCAPACITADO',
] as const;

type VinculoHijo = (typeof VINCULOS_HIJO)[number];

/** Documento mínimo necesario para evaluar si un sustento sigue vigente. */
export interface SustentoEvaluable {
  tipo_documento: string;
  vigente: boolean;
  deleted_at: Date | null;
  fecha_vencimiento: Date | null;
}

/** Hijo activo con sus sustentos, tal como se carga para recalcular la asignación. */
export interface HijoEvaluable {
  vinculo: string;
  fecha_nacimiento: Date;
  activo: boolean;
  deleted_at: Date | null;
  documentos?: SustentoEvaluable[];
}

/** Cliente o transacción que contiene las tablas necesarias para recalcular. */
export type ClienteRecalculoAsignacionFamiliar = Pick<
  Prisma.TransactionClient,
  'derechohabientes' | 'empleados'
>;

/**
 * Normaliza una fecha a su día calendario UTC para comparar fechas civiles sin horas.
 *
 * @param fecha - Fecha de nacimiento, vencimiento o referencia.
 * @returns La fecha a medianoche UTC.
 */
function diaUtc(fecha: Date): Date {
  return new Date(
    Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate())
  );
}

/**
 * Calcula los años cumplidos de una persona en la fecha de referencia.
 *
 * @param fechaNacimiento - Fecha de nacimiento.
 * @param fechaReferencia - Fecha calendario de evaluación.
 * @returns Edad cumplida en años.
 */
export function edadCumplidaEnFecha(
  fechaNacimiento: Date,
  fechaReferencia: Date
): number {
  const nacimiento = diaUtc(fechaNacimiento);
  const referencia = diaUtc(fechaReferencia);
  let edad = referencia.getUTCFullYear() - nacimiento.getUTCFullYear();
  const mesNacimiento = nacimiento.getUTCMonth();
  const diaNacimiento = nacimiento.getUTCDate();
  const mesReferencia = referencia.getUTCMonth();
  const diaReferencia = referencia.getUTCDate();
  if (
    mesReferencia < mesNacimiento ||
    (mesReferencia === mesNacimiento && diaReferencia < diaNacimiento)
  )
    edad -= 1;
  return edad;
}

/**
 * Indica si un sustento documental está vigente para la fecha de referencia.
 *
 * @param documento - Sustento con su vigencia y vencimiento.
 * @param fechaReferencia - Fecha calendario de evaluación.
 * @returns `true` si está activo, vigente y no vencido.
 */
export function esSustentoVigente(
  documento: SustentoEvaluable,
  fechaReferencia: Date
): boolean {
  if (!documento.vigente || documento.deleted_at) return false;
  if (!documento.fecha_vencimiento) return true;
  return (
    diaUtc(documento.fecha_vencimiento).getTime() >=
    diaUtc(fechaReferencia).getTime()
  );
}

/**
 * Determina si un hijo activo califica para la asignación familiar.
 * Un hijo menor de 18 siempre califica; al cumplir 18 un `HIJO_MENOR` solo sigue
 * calificando con sustento vigente de estudios (hasta 28 años) o de incapacidad.
 *
 * @param hijo - Hijo con su vínculo, nacimiento y documentos.
 * @param fechaReferencia - Fecha calendario de evaluación en Lima.
 * @returns `true` si el hijo mantiene el derecho a la asignación familiar.
 */
export function esHijoCalificado(
  hijo: HijoEvaluable,
  fechaReferencia: Date
): boolean {
  if (!hijo.activo || hijo.deleted_at) return false;
  if (!(VINCULOS_HIJO as readonly string[]).includes(hijo.vinculo))
    return false;

  const edad = edadCumplidaEnFecha(hijo.fecha_nacimiento, fechaReferencia);
  if (edad < 0) return false;
  if (edad < 18) return true;
  if (hijo.vinculo === ('HIJO_MAYOR_ESTUDIANTE' as VinculoHijo))
    return edad <= 28;
  if (hijo.vinculo === ('HIJO_MAYOR_INCAPACITADO' as VinculoHijo))
    return true;

  //Un hijo menor que ya cumplió 18 requiere sustento vigente de estudios o incapacidad.
  const vigentes = (hijo.documentos ?? []).filter((documento) =>
    esSustentoVigente(documento, fechaReferencia)
  );
  const estudia =
    edad <= 28 &&
    vigentes.some(
      (documento) => documento.tipo_documento === 'CONSTANCIA_ESTUDIOS'
    );
  const incapacitado = vigentes.some(
    (documento) => documento.tipo_documento === 'CERTIFICADO_INCAPACIDAD'
  );
  return estudia || incapacitado;
}

/**
 * Recalcula `empleados.asig_familiar` del titular según sus hijos activos y calificados.
 * Se ejecuta dentro de la transacción que registra, desactiva o reactiva al familiar.
 *
 * @param tx - Transacción o cliente con acceso a derechohabientes y empleados.
 * @param empleadoId - ID del empleado titular.
 * @param fechaReferencia - Fecha calendario de evaluación; por defecto hoy en Lima.
 * @returns El nuevo valor de `asig_familiar`.
 */
export async function recalcularAsignacionFamiliar(
  tx: ClienteRecalculoAsignacionFamiliar,
  empleadoId: string,
  fechaReferencia: Date = ServerTime.obtenerFechaSimpleActual
): Promise<boolean> {
  const hijos = await tx.derechohabientes.findMany({
    where: {
      empleado_id: empleadoId,
      activo: true,
      deleted_at: null,
      vinculo: { in: [...VINCULOS_HIJO] },
    },
    select: {
      vinculo: true,
      fecha_nacimiento: true,
      activo: true,
      deleted_at: true,
      documentos: {
        where: { vigente: true, deleted_at: null },
        select: {
          tipo_documento: true,
          vigente: true,
          deleted_at: true,
          fecha_vencimiento: true,
        },
      },
    },
  });

  const debeAsignacion = hijos.some((hijo) =>
    esHijoCalificado(hijo, fechaReferencia)
  );
  const empleado = await tx.empleados.findUnique({
    where: { id: empleadoId },
    select: { asig_familiar: true },
  });
  if (empleado && empleado.asig_familiar !== debeAsignacion) {
    await tx.empleados.update({
      where: { id: empleadoId },
      data: { asig_familiar: debeAsignacion },
    });
  }
  return debeAsignacion;
}
