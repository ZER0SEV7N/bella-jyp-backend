//src/modules/nomina/planillas/helpers/diagnostico-declaracion.helper.ts
import type { Prisma } from '@prisma/client';

/**
 * Datos mínimos de una planilla congelada para diagnosticar si puede declararse (PLA-F11).
 */
export interface PlanillaDeclarable {
  empleado_id: string;
  periodo: string;
  validado_por: string | null;
  snapshot_calculo: unknown;
  fuente_hash: string | null;
  validado_en: Date | null;
  incidencia_version: number | null;
}

/**
 * Causa concreta por la que una planilla validada no puede declararse.
 */
export interface DiagnosticoDeclaracion {
  codigo: 'VALIDADOR_INACTIVO' | 'SNAPSHOT_FALTANTE' | 'ASISTENCIA_MODIFICADA';
  title: string;
  detail: string;
}

type Verificacion = DiagnosticoDeclaracion & {
  cumple: (
    tx: Prisma.TransactionClient,
    planilla: PlanillaDeclarable
  ) => Promise<boolean>;
};

/**
 * Comprueba que quien validó siga siendo un contador activo.
 */
async function validadorSigueActivo(
  tx: Prisma.TransactionClient,
  planilla: PlanillaDeclarable
): Promise<boolean> {
  if (!planilla.validado_por) return false;

  const validador = await tx.usuarios.findFirst({
    where: {
      id: planilla.validado_por,
      rol: 'CONTADOR',
      activo: true,
      deleted_at: null,
    },
    select: { id: true },
  });
  return Boolean(validador);
}

/**
 * Comprueba que la planilla conserve la instantánea y la huella de validación.
 */
async function conservaSnapshot(
  _tx: Prisma.TransactionClient,
  planilla: PlanillaDeclarable
): Promise<boolean> {
  return Boolean(
    planilla.snapshot_calculo && planilla.fuente_hash && planilla.validado_en
  );
}

/**
 * Comprueba que la asistencia aprobada siga vigente, completa y con la misma versión.
 */
async function asistenciaSigueVigente(
  tx: Prisma.TransactionClient,
  planilla: PlanillaDeclarable
): Promise<boolean> {
  const incidencia = await tx.incidencias_mes.findUnique({
    where: {
      empleado_id_periodo: {
        empleado_id: planilla.empleado_id,
        periodo: planilla.periodo,
      },
    },
  });

  return Boolean(
    incidencia &&
    incidencia.estado === 'APROBADO' &&
    incidencia.vigente &&
    incidencia.completo &&
    incidencia.pendientes === 0 &&
    incidencia.version === planilla.incidencia_version
  );
}

/**
 * Tabla declarativa de diagnósticos: el primero que no se cumple explica el rechazo.
 */
const VERIFICACIONES: readonly Verificacion[] = [
  {
    codigo: 'VALIDADOR_INACTIVO',
    title: 'Validación sin contador activo',
    detail:
      'La planilla fue validada por un usuario que ya no es un contador activo. Vuelva a validarla con un contador activo.',
    cumple: validadorSigueActivo,
  },
  {
    codigo: 'SNAPSHOT_FALTANTE',
    title: 'Planilla sin instantánea',
    detail:
      'La planilla no conserva la instantánea del cálculo. Vuelva a validarla antes de declararla.',
    cumple: conservaSnapshot,
  },
  {
    codigo: 'ASISTENCIA_MODIFICADA',
    title: 'Asistencia modificada',
    detail:
      'La asistencia aprobada del período cambió. Vuelva a generar y validar la planilla.',
    cumple: asistenciaSigueVigente,
  },
];

/**
 * Diagnostica una planilla congelada antes de declararla, para no responder un 409 genérico
 * cuando la base la rechaza. Devuelve la primera causa que no se cumple (PLA-F11).
 *
 * @param tx Cliente de la transacción auditada.
 * @param planilla Fila congelada que se intenta declarar.
 * @returns La causa del rechazo, o `null` si puede declararse.
 */
export async function diagnosticarDeclaracion(
  tx: Prisma.TransactionClient,
  planilla: PlanillaDeclarable
): Promise<DiagnosticoDeclaracion | null> {
  for (const verificacion of VERIFICACIONES) {
    if (!(await verificacion.cumple(tx, planilla))) {
      const { codigo, title, detail } = verificacion;
      return { codigo, title, detail };
    }
  }
  return null;
}
