import type { Prisma } from '@prisma/client';
import type { PrismaService } from '@/common/prisma/prisma.service';
import type { ListaActividadAuditoria } from '@jyp/shared-contracts';
import {
  INCLUIR_ACTOR_AUDITORIA,
  presentarActividad,
  type FilaAuditoriaActividad,
} from './presentar-actividad.helper';

/** Predicado opcional para filtros de negocio que dependen de los valores auditados. */
export type PredicadoFiltroActividad = (fila: FilaAuditoriaActividad) => boolean;

/** Orden estable de la actividad auditada. */
const ORDEN_ACTIVIDAD = [{ created_at: 'desc' }, { id: 'desc' }] as const;

async function consultarPaginadoEnBase(
  prisma: PrismaService,
  where: Prisma.audit_logWhereInput,
  page: number,
  limit: number
): Promise<ListaActividadAuditoria> {
  const [total, filas] = await Promise.all([
    prisma.audit_log.count({ where }),
    prisma.audit_log.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [...ORDEN_ACTIVIDAD],
      include: INCLUIR_ACTOR_AUDITORIA,
    }),
  ]);

  return {
    data: await presentarActividad(prisma, filas),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
}

async function consultarConPredicado(
  prisma: PrismaService,
  where: Prisma.audit_logWhereInput,
  page: number,
  limit: number,
  predicado: PredicadoFiltroActividad
): Promise<ListaActividadAuditoria> {
  const filas = await prisma.audit_log.findMany({
    where,
    orderBy: [...ORDEN_ACTIVIDAD],
    include: INCLUIR_ACTOR_AUDITORIA,
  });
  const filtradas = filas.filter(predicado);
  const total = filtradas.length;
  const inicio = (page - 1) * limit;
  const pagina = filtradas.slice(inicio, inicio + limit);

  return {
    data: await presentarActividad(prisma, pagina),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
}

/**
 * Lee una página de `audit_log` con su actor y la presenta para RRHH. El total y la página se
 * leen en la misma transacción para que la paginación sea coherente. Si se recibe un predicado
 * de negocio (por ejemplo el filtro `accion` de AUD-M4), se aplica antes de paginar para que
 * `total` y `totalPages` reflejen el resultado filtrado.
 *
 * @param prisma - Cliente de Prisma.
 * @param where - Filtro ya restringido por rol (`construirFiltroBase`).
 * @param page - Número de página, desde 1.
 * @param limit - Filas por página.
 * @param predicado - Filtro opcional en memoria sobre la fila auditada.
 * @returns Las filas de actividad y los metadatos de paginación.
 */
export async function consultarActividadAuditoria(
  prisma: PrismaService,
  where: Prisma.audit_logWhereInput,
  page: number,
  limit: number,
  predicado?: PredicadoFiltroActividad
): Promise<ListaActividadAuditoria> {
  if (predicado)
    return consultarConPredicado(prisma, where, page, limit, predicado);
  return consultarPaginadoEnBase(prisma, where, page, limit);
}
