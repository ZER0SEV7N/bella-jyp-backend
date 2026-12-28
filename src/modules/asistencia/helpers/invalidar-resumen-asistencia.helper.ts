import type { Prisma } from '@prisma/client';

/** Cliente o transacción con acceso al resumen mensual de asistencia. */
export type ClienteInvalidacionResumen = Pick<
  Prisma.TransactionClient,
  'incidencias_mes'
>;

/**
 * Marca como no vigente el resumen mensual pendiente de un colaborador para un período.
 * Se usa dentro de la misma transacción que registra marcaciones o decisiones (ASI-F1).
 *
 * @param tx - Transacción o cliente de Prisma.
 * @param empleadoId - ID del colaborador.
 * @param periodo - Período mensual `YYYY-MM`.
 */
export async function invalidarResumenAsistencia(
  tx: ClienteInvalidacionResumen,
  empleadoId: string,
  periodo: string
): Promise<void> {
  await tx.incidencias_mes.updateMany({
    where: {
      empleado_id: empleadoId,
      periodo,
      estado: 'PENDIENTE',
      vigente: true,
    },
    data: { vigente: false, version: { increment: 1 } },
  });
}

/**
 * Marca como no vigentes los resúmenes pendientes de un colaborador desde un período dado.
 * Se usa cuando un cambio de jornada afecta todos los meses abiertos desde su vigencia (ASI-F1).
 *
 * @param tx - Transacción o cliente de Prisma.
 * @param empleadoId - ID del colaborador.
 * @param periodoDesde - Primer período mensual afectado `YYYY-MM`.
 */
export async function invalidarResumenesDesde(
  tx: ClienteInvalidacionResumen,
  empleadoId: string,
  periodoDesde: string
): Promise<void> {
  await tx.incidencias_mes.updateMany({
    where: {
      empleado_id: empleadoId,
      periodo: { gte: periodoDesde },
      estado: 'PENDIENTE',
      vigente: true,
    },
    data: { vigente: false, version: { increment: 1 } },
  });
}
