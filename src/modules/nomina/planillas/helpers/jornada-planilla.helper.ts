//src/modules/nomina/planillas/helpers/jornada-planilla.helper.ts
import { ConflictException } from '@nestjs/common';
import type { ContextoAsistencia } from '@/modules/asistencia/domain/asistencia.types';
import { Dinero } from '../domain/dinero-planilla';
import { minutosEfectivos } from '@/modules/asistencia/domain/validar-jornada';

/**
 * Calcula las horas diarias uniformes de la jornada del empleado para el periodo especificado.
 * Si la jornada no es uniforme, lanza una excepción de conflicto indicando que los cambios de duración deben liquidarse por tramos.
 * @param contexto - Contexto de asistencia del empleado para el periodo.
 * @returns Las horas diarias uniformes como cadena decimal.
 * @throws ConflictException si la jornada no es uniforme y requiere liquidación por tramos.
 */
export function horasDiariasPlanilla(contexto: ContextoAsistencia): string {
  //Calcula el inicio del periodo y filtra las jornadas para obtener la anterior y las vigentes
  const inicio = `${contexto.periodo}-01`;

  //Filtra las jornadas para obtener la jornada anterior y las vigentes, asegurando que la jornada diaria sea uniforme
  const anterior = contexto.jornadas.findLast(
    (jornada) => jornada.desde <= inicio
  );
  //Filtra las jornadas para obtener las vigentes, asegurando que la jornada diaria sea uniforme
  const vigencias = contexto.jornadas.filter(
    (jornada) => jornada.desde > inicio
  );

  //Si existe una jornada anterior, la agrega al inicio de las vigencias para asegurar que se considere en el cálculo de horas diarias
  if (anterior) vigencias.unshift(anterior);

  //Calcula los minutos efectivos de cada jornada y verifica que todos sean iguales, asegurando que la jornada diaria sea uniforme
  const minutos = new Set(
    vigencias.flatMap((jornada) =>
      jornada.horario.filter((dia) => dia.laborable).map(minutosEfectivos)
    )
  );
  if (minutos.size !== 1)
    throw new ConflictException(
      'El período requiere una jornada diaria uniforme; los cambios de duración deben liquidarse por tramos.'
    );

  //Convierte los minutos efectivos a horas diarias uniformes utilizando la clase Dinero y devuelve el resultado como cadena decimal
  return new Dinero([...minutos][0]).div(60).toString();
}

/**
 * Obtiene las horas semanales pactadas y los días laborables de la jornada vigente al inicio del período.
 * La jornada diaria uniforme ya se valida en `horasDiariasPlanilla`; aquí solo se expone la referencia contractual
 * que usa el motor para la RMV proporcional de la jornada parcial (D2).
 * @param contexto - Contexto de asistencia del empleado para el período.
 * @returns Horas semanales pactadas y cantidad de días laborables de la semana.
 * @throws ConflictException si no existe una jornada vigente al inicio del período.
 */
export function parametrosJornadaPlanilla(contexto: ContextoAsistencia): {
  horas_semanales_pactadas: string;
  dias_laborables_semana: number;
} {
  //Selecciona la jornada vigente al inicio del período, igual que la jornada que rige la asistencia.
  const inicio = `${contexto.periodo}-01`;
  //Si el colaborador ingresó a mitad de mes, la primera jornada asignada empieza después del día 1 (PLA-F15).
  const jornada =
    contexto.jornadas.findLast((j) => j.desde <= inicio) ??
    contexto.jornadas[0];
  if (!jornada)
    throw new ConflictException({
      codigo: 'SIN_JORNADA',
      title: 'Jornada no asignada',
      detail:
        'No hay una jornada vigente para calcular la planilla del período.',
    });

  //Usa los minutos semanales registrados; si el origen no los trae, suma los días laborables del horario.
  const diasLaborables = jornada.horario.filter((dia) => dia.laborable);
  const minutosSemanales =
    Number(jornada.minutos_semana) > 0
      ? Number(jornada.minutos_semana)
      : diasLaborables.reduce((total, dia) => total + minutosEfectivos(dia), 0);

  return {
    horas_semanales_pactadas: new Dinero(minutosSemanales).div(60).toString(),
    dias_laborables_semana: Math.max(1, diasLaborables.length),
  };
}
