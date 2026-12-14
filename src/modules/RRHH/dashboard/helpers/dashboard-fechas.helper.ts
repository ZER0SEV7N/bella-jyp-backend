//src/modules/RRHH/dashboard/helpers/dashboard-fechas.helper.ts
import { UnprocessableEntityException } from '@nestjs/common';
import { ServerTime } from '@/common/utils/server-time';

const MS_POR_DIA = 86_400_000;
const DIAS_SEMANA = 7;

/**
 * Contexto temporal calculado en hora de Lima para armar el dashboard de RRHH.
 */
export interface ContextoFechasDashboard {
  periodo: string;
  esMesActual: boolean;
  fechaCorte: string;
  primerDiaMes: string;
  ultimoDiaMes: string;
  periodoAnterior: string;
  primerDiaMesAnterior: string;
  ultimoDiaMesAnterior: string;
  semanaInicio: string;
  semanaFin: string;
  fechasSemanaVisibles: string[];
  periodosSemana: string[];
  generadoEn: string;
}

/**
 * Semana completa del dashboard: lunes a domingo (7 días).
 */
export interface SemanaDashboard {
  desde: string;
  hasta: string;
  fechasVisibles: string[];
  periodos: string[];
}

/**
 * Opciones de navegación semanal del dashboard.
 * - `fechaReferencia`: fecha `YYYY-MM-DD` cuya semana se quiere mostrar.
 * - `desplazamientoSemanas`: semanas a mover desde la semana base (negativo = anteriores).
 * - `ahora`: instante de referencia para pruebas.
 */
export interface OpcionesContextoFechasDashboard {
  fechaReferencia?: string;
  desplazamientoSemanas?: number;
  ahora?: Date;
}

/**
 * Obtiene el último día del mes (`YYYY-MM-DD`) correspondiente a un período `YYYY-MM`.
 *
 * @param periodo - Período en formato `YYYY-MM`.
 * @returns Fecha del último día del mes en formato `YYYY-MM-DD`.
 */
export function obtenerUltimoDiaMes(periodo: string): string {
  const { year, month } = ServerTime.validarPeriodo(periodo);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/**
 * Calcula el período calendario inmediatamente anterior a uno dado.
 *
 * @param periodo - Período base en formato `YYYY-MM`.
 * @returns Período anterior en formato `YYYY-MM`.
 */
export function obtenerPeriodoAnterior(periodo: string): string {
  const { year, month } = ServerTime.validarPeriodo(periodo);
  const yearAnterior = month === 1 ? year - 1 : year;
  const mesAnterior = month === 1 ? 12 : month - 1;
  return `${String(yearAnterior).padStart(4, '0')}-${String(mesAnterior).padStart(2, '0')}`;
}

/**
 * Suma o resta días calendario sobre una fecha civil `YYYY-MM-DD`.
 *
 * @param fecha - Fecha base en formato `YYYY-MM-DD`.
 * @param dias - Cantidad de días a desplazar (puede ser negativa).
 * @returns Nueva fecha en formato `YYYY-MM-DD`.
 */
export function sumarDiasFechaSimple(fecha: string, dias: number): string {
  const base = ServerTime.desdeFechaSimple(fecha);
  base.setUTCDate(base.getUTCDate() + dias);
  return base.toISOString().slice(0, 10);
}

/**
 * Calcula la diferencia entera de días calendario entre dos fechas `YYYY-MM-DD`.
 *
 * @param desde - Fecha inicial en formato `YYYY-MM-DD`.
 * @param hasta - Fecha final en formato `YYYY-MM-DD`.
 * @returns Número entero de días desde `desde` hasta `hasta`.
 */
export function diferenciaDiasSimples(desde: string, hasta: string): number {
  const inicio = ServerTime.desdeFechaSimple(desde).getTime();
  const fin = ServerTime.desdeFechaSimple(hasta).getTime();
  return Math.round((fin - inicio) / MS_POR_DIA);
}

/**
 * Calcula la semana completa (lunes a domingo) que contiene a `fechaReferencia`.
 * El rango abarca sábado y domingo para que el dashboard muestre eventos y
 * asistencia de fin de semana (EMP-M6).
 *
 * @param fechaReferencia - Fecha ancla en formato `YYYY-MM-DD`.
 * @param desplazamientoSemanas - Semanas a desplazar respecto de la semana ancla.
 * @returns Límites lunes-domingo, los 7 días y los períodos `YYYY-MM` que toca.
 */
export function obtenerSemanaDashboard(
  fechaReferencia: string,
  desplazamientoSemanas = 0
): SemanaDashboard {
  const fecha = ServerTime.desdeFechaSimple(fechaReferencia);
  const diaSemana = fecha.getUTCDay();
  const desplazamientoLunes = diaSemana === 0 ? -6 : 1 - diaSemana;
  const lunesAncla = sumarDiasFechaSimple(fechaReferencia, desplazamientoLunes);
  const desde = sumarDiasFechaSimple(
    lunesAncla,
    desplazamientoSemanas * DIAS_SEMANA
  );

  const fechasVisibles = Array.from({ length: DIAS_SEMANA }, (_, indice) =>
    sumarDiasFechaSimple(desde, indice)
  );

  return {
    desde,
    hasta: fechasVisibles[DIAS_SEMANA - 1],
    fechasVisibles,
    periodos: Array.from(new Set(fechasVisibles.map((dia) => dia.slice(0, 7)))),
  };
}

/**
 * Resuelve el período, la fecha de corte, el período anterior y la semana lunes-domingo
 * en hora de Lima.
 *
 * La semana base es `fechaReferencia` si se envía; si solo se envía el desplazamiento,
 * se toma la semana actual; sin parámetros se conserva la semana de la fecha de corte
 * del período (comportamiento anterior a EMP-M6).
 *
 * @param periodoSolicitado - Período opcional enviado por el cliente (`YYYY-MM`).
 * @param opciones - Fecha de referencia, desplazamiento semanal e instante de cálculo.
 * @returns Contexto completo de fechas para consultar el dashboard.
 * @throws {UnprocessableEntityException} Si `periodoSolicitado` corresponde a un mes futuro.
 */
export function resolverContextoFechasDashboard(
  periodoSolicitado?: string,
  opciones: OpcionesContextoFechasDashboard = {}
): ContextoFechasDashboard {
  const ahora = opciones.ahora ?? ServerTime.obtenerFechaServidor;
  const hoyLima = ServerTime.fechaPeru(ahora);
  const periodoActual = hoyLima.slice(0, 7);
  const periodo = periodoSolicitado?.trim() || periodoActual;

  ServerTime.validarPeriodo(periodo);

  if (periodo > periodoActual) {
    throw new UnprocessableEntityException({
      title: 'Periodo no disponible',
      detail: 'No se puede consultar un mes futuro.',
      campo: 'periodo',
    });
  }

  const primerDiaMes = `${periodo}-01`;
  const ultimoDiaMes = obtenerUltimoDiaMes(periodo);
  const esMesActual = periodo === periodoActual;
  const fechaCorte = esMesActual ? hoyLima : ultimoDiaMes;

  const periodoAnterior = obtenerPeriodoAnterior(periodo);
  const primerDiaMesAnterior = `${periodoAnterior}-01`;
  const ultimoDiaMesAnterior = obtenerUltimoDiaMes(periodoAnterior);

  const fechaBaseSemana =
    opciones.fechaReferencia ??
    (opciones.desplazamientoSemanas !== undefined ? hoyLima : fechaCorte);
  const semana = obtenerSemanaDashboard(
    fechaBaseSemana,
    opciones.desplazamientoSemanas ?? 0
  );

  return {
    periodo,
    esMesActual,
    fechaCorte,
    primerDiaMes,
    ultimoDiaMes,
    periodoAnterior,
    primerDiaMesAnterior,
    ultimoDiaMesAnterior,
    semanaInicio: semana.desde,
    semanaFin: semana.hasta,
    fechasSemanaVisibles: semana.fechasVisibles,
    periodosSemana: semana.periodos,
    generadoEn: ahora.toISOString(),
  };
}
