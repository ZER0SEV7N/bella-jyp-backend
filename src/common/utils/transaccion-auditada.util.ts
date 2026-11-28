//src/common/utils/transaccion-auditada.util.ts
import { PrismaService } from '@/common/prisma/prisma.service';
import { Prisma } from '@prisma/client';
import type { ActorOperacion } from '@/common/utils/actor-operacion.util';
import { ConflictException } from '@nestjs/common';

/** Número máximo de intentos antes de informar el conflicto al llamador. */
const MAX_INTENTOS = 3;
/** Rango de espera base (ms) entre reintentos; se multiplica por el intento. */
const ESPERA_MIN_MS = 20;
const ESPERA_MAX_MS = 80;

/**
 * Bloquea un empleado para evitar conflictos de concurrencia durante operaciones de asistencia.
 * Utiliza un bloqueo de transacción basado en un hash del empleado para asegurar que solo una operación pueda modificar la asistencia del empleado a la vez.
 * @param tx - La transacción de Prisma en la que se ejecuta el bloqueo.
 * @param empleadoId - El identificador del empleado que se desea bloquear.
 * @returns - Una promesa que se resuelve cuando el empleado ha sido bloqueado exitosamente.
 * @throws - Error si ocurre un problema al intentar bloquear al empleado.
 */
export async function bloquearEmpleado(
  tx: Prisma.TransactionClient,
  empleadoId: string
): Promise<void> {
  const clave = 'asistencia:' + empleadoId;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${clave}, 0))`;
}

/**
 * Bloquea un período de asistencia en modo compartido. Varias planillas del mismo mes pueden
 * avanzar en paralelo, pero esperan a cambios de calendario o aprobaciones masivas (que toman
 * el candado exclusivo) y éstas esperan a las planillas en curso.
 *
 * @param tx - La transacción de Prisma en la que se ejecuta el bloqueo.
 * @param periodo - El período de asistencia en formato 'YYYY-MM'.
 */
export async function bloquearPeriodoCompartido(
  tx: Prisma.TransactionClient,
  periodo: string
): Promise<void> {
  const clave = 'asistencia-periodo:' + periodo;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${clave}, 0))`;
}

/**
 * Bloquea un período de asistencia para serializar cambios globales de calendario y aprobaciones del mismo mes (ASI-F3).
 *
 * @param tx - La transacción de Prisma en la que se ejecuta el bloqueo.
 * @param periodo - El período de asistencia en formato 'YYYY-MM'.
 * @returns Una promesa que se resuelve cuando el período ha sido bloqueado exitosamente.
 */
export async function bloquearPeriodo(
  tx: Prisma.TransactionClient,
  periodo: string
): Promise<void> {
  const clave = 'asistencia-periodo:' + periodo;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${clave}, 0))`;
}

/**
 * Reconoce tanto el código de Prisma como el error del adaptador `@prisma/adapter-pg`
 * (`TransactionWriteConflict`, SQLSTATE 40001/40P01) como conflictos reintentables.
 */
function esConflictoConcurrencia(error: unknown): boolean {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2034'
  )
    return true;
  if (!error || typeof error !== 'object') return false;

  const candidato = error as { name?: unknown; code?: unknown; message?: unknown };
  const señales = [candidato.name, candidato.code, candidato.message]
    .filter((valor): valor is string => typeof valor === 'string')
    .join(' ');

  return (
    señales.includes('TransactionWriteConflict') ||
    señales.includes('40001') ||
    señales.includes('40P01')
  );
}

/** Espera con jitter para que los choques concurrentes no se repitan en la misma ventana. */
async function esperarReintento(intento: number): Promise<void> {
  const rango = ESPERA_MAX_MS - ESPERA_MIN_MS + 1;
  const base = ESPERA_MIN_MS + Math.floor(Math.random() * rango);
  await new Promise((resolver) => setTimeout(resolver, base * (intento + 1)));
}

/** Opciones de aislamiento de `transaccionAuditada`; por defecto se mantiene `Serializable`. */
export interface OpcionesTransaccionAuditada {
  isolationLevel?: Prisma.TransactionIsolationLevel;
}

/**
 * Ejecuta una operación dentro de una transacción de Prisma, asegurando la atomicidad y consistencia de los cambios.
 * Se establecen configuraciones de contexto para el actor que realiza la operación y se manejan reintentos en caso de conflictos de concurrencia.
 * @param prisma - La instancia de PrismaService utilizada para acceder a la base de datos.
 * @param actor - El actor que realiza la operación, incluyendo su identificador y dirección IP.
 * @param trabajo - Una función que contiene la lógica de la operación de asistencia a ejecutar dentro de la transacción.
 * @param opciones - Nivel de aislamiento; `Serializable` salvo indicación explícita (solo `generarPlanilla` usa `ReadCommitted`).
 * @returns - Una promesa que se resuelve con el resultado de la operación si es exitosa.
 * @throws - ConflictException si ocurre un conflicto de concurrencia durante la operación y no se puede completar después de varios intentos.
 */
export async function transaccionAuditada<T>(
  prisma: PrismaService,
  actor: ActorOperacion,
  trabajo: (tx: Prisma.TransactionClient) => Promise<T>,
  opciones: OpcionesTransaccionAuditada = {}
): Promise<T> {
  const ejecutar = async (intento: number): Promise<T> => {
    try {
      return await prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT set_config('app.usuario_id', ${actor.id}, true), set_config('app.ip', ${actor.ip}, true)`;
          return trabajo(tx);
        },
        {
          isolationLevel:
            opciones.isolationLevel ?? Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 10000,
          timeout: 20000,
        }
      );
    } catch (error) {
      const conflicto = esConflictoConcurrencia(error);
      if (!conflicto) throw error;
      if (intento >= MAX_INTENTOS - 1)
        throw new ConflictException(
          'Conflicto de concurrencia al guardar la operación. Vuelva a intentarlo.'
        );

      await esperarReintento(intento);
      return ejecutar(intento + 1);
    }
  };

  return ejecutar(0);
}
