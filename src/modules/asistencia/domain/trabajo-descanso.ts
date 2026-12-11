//src/modules/asistencia/domain/trabajo-descanso.ts
import type {
  DecisionAsistencia,
  JornadaHistorica,
  MarcaDia,
} from './asistencia.types';
import {
  minutos,
  minutosNocturnos,
  type Intervalo,
} from './intervalos-asistencia';

export type CompensacionTrabajoDescanso = 'PAGO' | 'DESCANSO_SUSTITUTORIO';

export interface ResolucionTrabajoDescanso {
  compensacion: CompensacionTrabajoDescanso;
  excepcion: boolean;
}

/**
 * Lee la decisión TRABAJO_DESCANSO del día.
 * Si no existe o su compensación es inválida, devuelve `null`.
 */
export function resolverTrabajoDescanso(
  decisiones: DecisionAsistencia[]
): ResolucionTrabajoDescanso | null {
  const decision = decisiones.find((d) => d.tipo === 'TRABAJO_DESCANSO');
  if (!decision) return null;

  const compensacion = decision.datos.compensacion;
  if (compensacion !== 'PAGO' && compensacion !== 'DESCANSO_SUSTITUTORIO')
    return null;

  return {
    compensacion,
    excepcion: decision.datos.excepcion === true,
  };
}

/**
 * Calcula los minutos efectivamente trabajados en un día de descanso.
 * Acepta la secuencia entrada/salida o entrada/salida de refrigerio/retorno/salida.
 * Devuelve `null` si la secuencia no permite calcular una jornada válida.
 */
export function calcularMinutosTrabajadosDescanso(
  marcas: MarcaDia[]
): number | null {
  const intervalos = intervalosTrabajadosDescanso(marcas);
  if (!intervalos) return null;
  return intervalos.reduce((total, [inicio, fin]) => total + fin - inicio, 0);
}

/** Convierte las marcas de un descanso trabajado en intervalos válidos. */
export function intervalosTrabajadosDescanso(
  marcas: MarcaDia[]
): Intervalo[] | null {
  const tipos = marcas.map((m) => m.tipo).join(',');
  if (
    tipos !== 'ENTRADA,SALIDA' &&
    tipos !== 'ENTRADA,SALIDA_ALMUERZO,ENTRADA_ALMUERZO,SALIDA'
  )
    return null;

  const horas = marcas.map((m) => minutos(m.hora));
  if (horas.some((hora, indice) => indice > 0 && hora <= horas[indice - 1]))
    return null;

  if (horas.length === 4) {
    return [
      [horas[0], horas[1]],
      [horas[2], horas[3]],
    ];
  }
  return [[horas[0], horas[1]]];
}

/** Calcula los minutos nocturnos de un descanso trabajado. */
export function calcularMinutosNocturnosDescanso(
  marcas: MarcaDia[]
): number {
  const intervalos = intervalosTrabajadosDescanso(marcas);
  return intervalos ? minutosNocturnos(intervalos) : 0;
}

/**
 * Obtiene la jornada ordinaria diaria de referencia para el sobretiempo.
 * Usa el promedio de la jornada semanal sobre los días laborables configurados.
 */
export function calcularMinutosOrdinariosDescanso(
  jornada?: JornadaHistorica
): number {
  const diasLaborables = jornada?.horario.filter((dia) => dia.laborable).length;
  if (!jornada || !diasLaborables) return 480;

  const promedio = Math.round(jornada.minutos_semana / diasLaborables);
  return promedio > 0 ? promedio : 480;
}

/**
 * Reparte el exceso sobre la jornada ordinaria en los tramos de sobretiempo:
 * 25 % para los primeros 120 minutos y 35 % para los siguientes.
 */
export function calcularExtrasDescanso(
  minutosTrabajados: number,
  minutosOrdinarios: number
): { minutosExtra25: number; minutosExtra35: number } {
  const exceso = Math.max(0, minutosTrabajados - minutosOrdinarios);
  return {
    minutosExtra25: Math.min(120, exceso),
    minutosExtra35: Math.max(0, exceso - 120),
  };
}
