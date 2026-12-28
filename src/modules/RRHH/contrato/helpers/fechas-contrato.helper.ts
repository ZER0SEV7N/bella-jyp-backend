//src/modules/RRHH/contrato/helpers/fechas-contrato.helper.ts
import { BadRequestException } from '@nestjs/common';

/**
 * Normaliza una fecha de contrato a su día calendario en milisegundos UTC.
 * Acepta tanto fechas `@db.Date` de Prisma (medianoche UTC) como fechas
 * producidas por `sanitizarFecha` (medianoche local) sin desfases por zona horaria.
 */
function normalizarDiaCalendario(fecha: Date): number {
  const esMedianocheUtc =
    fecha.getUTCHours() === 0 &&
    fecha.getUTCMinutes() === 0 &&
    fecha.getUTCSeconds() === 0 &&
    fecha.getUTCMilliseconds() === 0;

  return esMedianocheUtc
    ? Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate())
    : Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
}

/**
 * Compara dos fechas de contrato por día calendario: negativo si `a < b`, 0 si son el mismo día.
 */
export function compararFechasContrato(a: Date, b: Date): number {
  return normalizarDiaCalendario(a) - normalizarDiaCalendario(b);
}

/**
 * Valida que `fecha_inicio <= fecha_fin` en contratos a plazo (CON-F2).
 * Los contratos INDEFINIDOS no se comparan porque no tienen fecha de fin.
 */
export function validarRangoFechasContrato(
  tipoModalidad: string | null | undefined,
  fechaInicio: Date | null | undefined,
  fechaFin: Date | null | undefined
): void {
  if (tipoModalidad === 'INDEFINIDO' || !fechaInicio || !fechaFin) return;
  if (compararFechasContrato(fechaInicio, fechaFin) > 0) {
    throw new BadRequestException({
      title: 'Rango de fechas inválido',
      detail:
        'La fecha de inicio no puede ser posterior a la fecha de fin.',
      campo: 'fecha_fin',
    });
  }
}
