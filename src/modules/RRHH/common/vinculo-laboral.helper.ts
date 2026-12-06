// src/modules/RRHH/common/vinculo-laboral.helper.ts
import type { Prisma } from '@prisma/client';
import { IdentityGenerator } from '@/common/utils/uuid.util';

/**
 * Abre el vínculo laboral inicial de un colaborador al darlo de alta.
 * Es idempotente por empleado: si ya existe cualquier vínculo (por ejemplo, en un reintento
 * o en una recarga masiva del mismo legajo), no crea un duplicado.
 *
 * @param tx Transacción activa de Prisma.
 * @param empleadoId Identificador del colaborador.
 * @param fechaInicio Fecha de ingreso que abre el vínculo.
 * @returns `true` si creó el vínculo; `false` si el empleado ya tenía uno.
 */
export async function registrarVinculoLaboralInicial(
  tx: Prisma.TransactionClient,
  empleadoId: string,
  fechaInicio: Date
): Promise<boolean> {
  const existente = await tx.vinculo_laboral.findFirst({
    where: { empleado_id: empleadoId },
    select: { id: true },
  });
  if (existente) return false;

  await tx.vinculo_laboral.create({
    data: {
      id: IdentityGenerator.generateId(),
      empleado_id: empleadoId,
      fecha_inicio: fechaInicio,
    },
  });
  return true;
}
