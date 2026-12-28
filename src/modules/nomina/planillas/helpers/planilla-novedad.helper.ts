//src/modules/nomina/planillas/helpers/planilla-novedad.helper.ts
import type { PrismaService } from '@/common/prisma/prisma.service';

//Estado de la planilla de un colaborador para el período de una novedad.
export type EstadoPlanillaNovedad =
  | 'ABIERTO'
  | 'EN_REVISION'
  | 'CONGELADO'
  | 'DECLARADO';

//Par empleado/período usado para consultar el estado de sus planillas.
export interface ParEmpleadoPeriodo {
  empleado_id: string;
  periodo: string;
}

/**
 * Construye la clave interna empleado + período para mapear estados de planilla.
 * @param empleadoId - Identificador del colaborador.
 * @param periodo - Período en formato `YYYY-MM`.
 * @returns Clave única del par.
 */
export function claveEmpleadoPeriodo(
  empleadoId: string,
  periodo: string
): string {
  return `${empleadoId}:${periodo}`;
}

/**
 * Indica si una novedad puede resolverse según el estado de la planilla del período.
 * Coincide con `verificarPlanillaAbierta`: solo CONGELADO y DECLARADO bloquean cambios.
 * @param estadoPlanilla - Estado de la planilla o null si aún no existe.
 * @returns true si la novedad es editable.
 */
export function esNovedadEditable(
  estadoPlanilla: EstadoPlanillaNovedad | null | undefined
): boolean {
  return estadoPlanilla !== 'CONGELADO' && estadoPlanilla !== 'DECLARADO';
}

/**
 * Obtiene en una sola consulta el estado de las planillas de los pares empleado/período
 * de una página de novedades (PLA-M11).
 * @param prisma - Cliente de Prisma con acceso a `historial_planillas`.
 * @param pares - Pares empleado/período de las novedades listadas.
 * @returns Mapa clave empleado:período → estado de planilla.
 */
export async function obtenerEstadosPlanillaNovedades(
  prisma: Pick<PrismaService, 'historial_planillas'>,
  pares: ParEmpleadoPeriodo[]
): Promise<Map<string, EstadoPlanillaNovedad>> {
  const unicos = Array.from(
    new Map(
      pares.map((par) => [claveEmpleadoPeriodo(par.empleado_id, par.periodo), par])
    ).values()
  );
  if (unicos.length === 0) return new Map();

  const filas = await prisma.historial_planillas.findMany({
    where: {
      deleted_at: null,
      OR: unicos.map(({ empleado_id, periodo }) => ({ empleado_id, periodo })),
    },
    select: { empleado_id: true, periodo: true, estado: true },
  });

  return new Map(
    filas.map((fila) => [
      claveEmpleadoPeriodo(fila.empleado_id, fila.periodo),
      fila.estado as EstadoPlanillaNovedad,
    ])
  );
}
