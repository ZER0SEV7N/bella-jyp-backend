//src/modules/RRHH/dashboard/helpers/dashboard-vinculo.helper.ts
import type { Prisma } from '@prisma/client';
import { ServerTime } from '@/common/utils/server-time';

/**
 * Filtro Prisma para los vínculos laborales vigentes en una fecha civil.
 * Se usa como fuente única en dotación, cierre de asistencia y alertas de contratos.
 *
 * @param fecha Fecha civil en formato `YYYY-MM-DD`.
 * @returns Condición sobre `vinculo_laboral` vigente en esa fecha.
 */
export function whereVinculoActivoEnDia(
  fecha: string
): Prisma.vinculo_laboralWhereInput {
  const dia = ServerTime.desdeFechaSimple(fecha);
  return {
    fecha_inicio: { lte: dia },
    OR: [{ fecha_cese: null }, { fecha_cese: { gte: dia } }],
  };
}
