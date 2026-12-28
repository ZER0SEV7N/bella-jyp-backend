//src/modules/nomina/planillas/helpers/dashboard-nomina-periodo.helper.ts
import { UnprocessableEntityException } from '@nestjs/common';
import { ServerTime } from '@/common/utils/server-time';

/**
 * Contexto temporal del dashboard de nómina en hora de Lima.
 */
export interface ContextoPeriodoNomina {
  periodo: string;
  periodoAnterior: string;
  esMesActual: boolean;
  generadoEn: string;
}

/**
 * Calcula el período calendario inmediatamente anterior a uno dado (`YYYY-MM`).
 * @param periodo - Período base validado.
 * @returns Período anterior en formato `YYYY-MM`.
 */
export function obtenerPeriodoAnteriorNomina(periodo: string): string {
  const { year, month } = ServerTime.validarPeriodo(periodo);
  const yearAnterior = month === 1 ? year - 1 : year;
  const mesAnterior = month === 1 ? 12 : month - 1;
  return `${String(yearAnterior).padStart(4, '0')}-${String(mesAnterior).padStart(2, '0')}`;
}

/**
 * Resuelve el período solicitado y su comparativo anterior para el dashboard de nómina.
 * Si no llega período, usa el mes actual en Lima; rechaza meses futuros con 422.
 * @param periodoSolicitado - Período opcional en formato `YYYY-MM`.
 * @param ahora - Instante de referencia (inyectable en pruebas).
 * @returns Contexto temporal validado.
 * @throws UnprocessableEntityException Si el período corresponde a un mes futuro.
 */
export function resolverContextoPeriodoNomina(
  periodoSolicitado?: string,
  ahora: Date = ServerTime.obtenerFechaServidor
): ContextoPeriodoNomina {
  const periodoActual = ServerTime.periodoDeInstante(ahora);
  const periodo = periodoSolicitado?.trim() || periodoActual;
  ServerTime.validarPeriodo(periodo);

  if (periodo > periodoActual) {
    throw new UnprocessableEntityException({
      title: 'Periodo no disponible',
      detail: 'No se puede consultar un mes futuro.',
      campo: 'periodo',
    });
  }

  return {
    periodo,
    periodoAnterior: obtenerPeriodoAnteriorNomina(periodo),
    esMesActual: periodo === periodoActual,
    generadoEn: ahora.toISOString(),
  };
}
