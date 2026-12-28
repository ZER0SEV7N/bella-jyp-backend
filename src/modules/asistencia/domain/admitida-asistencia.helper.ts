//src/modules/asistencia/domain/admitida-asistencia.helper.ts
import { HorarioAsistenciaSchema } from '@jyp/shared-contracts';
import { validarJornadaRegular } from './validar-jornada';

/** Jornada mínima necesaria para saber si el motor mensual de asistencia la admite (JOR-M1). */
export interface JornadaParaAsistencia {
  turno: string;
  horario_semanal: unknown;
  total_horas_semana: number | string | { toNumber: () => number };
}

/** Resultado de evaluar si el motor mensual de asistencia admite la jornada. */
export interface AdmisionJornadaAsistencia {
  admitida_por_asistencia: boolean;
  motivos_no_admitida: string[];
}

/**
 * Convierte `total_horas_semana` (Decimal, número o texto) a minutos semanales.
 */
function minutosSemanales(
  valor: JornadaParaAsistencia['total_horas_semana']
): number {
  if (typeof valor === 'number') return valor * 60;
  if (typeof valor === 'string') return Number(valor) * 60;
  return valor.toNumber() * 60;
}

/**
 * Evalúa si una jornada cumple las reglas del motor mensual de asistencia usando
 * exactamente las mismas validaciones que `asignarJornadaAsistencia` (JOR-M1):
 * turno fijo diurno y `validarJornadaRegular`.
 *
 * @param jornada - Turno, horario semanal y total de horas semanales de la jornada.
 * @returns Si es admitida y la lista de motivos de rechazo.
 */
export function evaluarAdmisionJornada(
  jornada: JornadaParaAsistencia
): AdmisionJornadaAsistencia {
  const motivos: string[] = [];

  if (jornada.turno === 'ROTATIVO' || jornada.turno === 'NOCHE')
    motivos.push('El motor mensual admite jornadas fijas diurnas.');

  const horarioValidado = HorarioAsistenciaSchema.safeParse(
    jornada.horario_semanal
  );
  if (!horarioValidado.success) {
    motivos.push('El horario de la jornada no es válido.');
  } else {
    try {
      validarJornadaRegular(
        horarioValidado.data,
        minutosSemanales(jornada.total_horas_semana)
      );
    } catch (error) {
      motivos.push(
        error instanceof Error ? error.message : 'Jornada inválida.'
      );
    }
  }

  return {
    admitida_por_asistencia: motivos.length === 0,
    motivos_no_admitida: motivos,
  };
}
