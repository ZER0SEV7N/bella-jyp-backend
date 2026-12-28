//src/modules/nomina/planillas/helpers/reglas-desembolso.helper.ts
import { BadRequestException } from '@nestjs/common';
import { ServerTime } from '@/common/utils/server-time';

export const MAX_MESES_DIFERENCIA_DESCUENTO = 3;

interface SolicitudAprobadaFechas {
  fecha_aprobacion?: Date | null;
  updated_at?: Date | null;
  created_at?: Date | null;
}

interface EmpleadoVigenciaDescuento {
  fecha_inicio?: Date | null;
  fecha_cese?: Date | null;
}

/**
 * Devuelve la fecha de aprobación de la solicitud.
 * Usa `fecha_aprobacion` si el modelo la expone; en el esquema actual la aprobación
 * actualiza `updated_at`, por lo que se usa como fecha de aprobación de una solicitud APROBADA.
 */
export function obtenerFechaAprobacionSolicitud(
  solicitud: SolicitudAprobadaFechas
): Date | null {
  return (
    solicitud.fecha_aprobacion ?? solicitud.updated_at ?? solicitud.created_at ?? null
  );
}

/**
 * Valida que la fecha de entrega no sea anterior a la fecha de aprobación de la solicitud.
 * La aprobación es un instante y se compara por su día calendario en America/Lima.
 */
export function validarFechaEntregaAprobacion(
  fechaEntrega: string,
  fechaAprobacion: Date | null
): void {
  if (!fechaAprobacion) return;
  const fechaAprobacionLima = ServerTime.fechaPeru(fechaAprobacion);
  if (fechaEntrega < fechaAprobacionLima) {
    throw new BadRequestException(
      'La fecha de entrega no puede ser anterior a la fecha de aprobación de la solicitud.'
    );
  }
}

/**
 * Convierte una fecha `@db.Date` o local a su mes calendario `YYYY-MM`.
 */
function mesCalendarioFecha(fecha: Date): string {
  const esMedianocheUtc =
    fecha.getUTCHours() === 0 &&
    fecha.getUTCMinutes() === 0 &&
    fecha.getUTCSeconds() === 0 &&
    fecha.getUTCMilliseconds() === 0;
  const anio = esMedianocheUtc ? fecha.getUTCFullYear() : fecha.getFullYear();
  const mes = (esMedianocheUtc ? fecha.getUTCMonth() : fecha.getMonth()) + 1;
  return `${anio}-${String(mes).padStart(2, '0')}`;
}

/**
 * Convierte un período `YYYY-MM` en un índice mensual comparable.
 */
function indiceMesPeriodo(periodo: string): number {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) {
    throw new BadRequestException(
      'El período de descuento debe tener el formato YYYY-MM.'
    );
  }
  const [anio, mes] = periodo.split('-').map(Number);
  return anio * 12 + mes;
}

/**
 * Valida las reglas del período de descuento de una entrega de adelanto (PLA-F16):
 * - igual o posterior al mes de entrega;
 * - no superior a `MAX_MESES_DIFERENCIA_DESCUENTO` meses;
 * - dentro del vínculo laboral (mes de ingreso y mes de cese).
 */
export function validarPeriodoDescuento(params: {
  periodoDescuento: string;
  fechaEntrega: string;
  empleado?: EmpleadoVigenciaDescuento | null;
}): void {
  const periodoEntrega = params.fechaEntrega.slice(0, 7);
  const indiceDescuento = indiceMesPeriodo(params.periodoDescuento);
  const indiceEntrega = indiceMesPeriodo(periodoEntrega);

  if (indiceDescuento < indiceEntrega) {
    throw new BadRequestException(
      'El período de descuento no puede ser anterior al mes de entrega.'
    );
  }
  if (indiceDescuento - indiceEntrega > MAX_MESES_DIFERENCIA_DESCUENTO) {
    throw new BadRequestException(
      `El período de descuento no puede exceder ${MAX_MESES_DIFERENCIA_DESCUENTO} meses respecto del mes de entrega.`
    );
  }

  const empleado = params.empleado;
  if (empleado?.fecha_inicio) {
    const mesIngreso = mesCalendarioFecha(empleado.fecha_inicio);
    if (params.periodoDescuento < mesIngreso) {
      throw new BadRequestException(
        'El período de descuento no puede ser anterior al mes de ingreso del colaborador.'
      );
    }
  }
  if (empleado?.fecha_cese) {
    const mesCese = mesCalendarioFecha(empleado.fecha_cese);
    if (params.periodoDescuento > mesCese) {
      throw new BadRequestException(
        'El período de descuento no puede ser posterior al mes de cese del colaborador.'
      );
    }
  }
}
