//src/modules/RRHH/dashboard/helpers/dashboard-solicitudes.helper.ts
import type { DashboardRrhhResponseDto } from '@jyp/shared-contracts';
import { DASHBOARD_RRHH_LIMITE_LISTA } from '@jyp/shared-contracts';
import { EstadoSolicitud, type Prisma } from '@prisma/client';
import type { PrismaService } from '@/common/prisma/prisma.service';

/**
 * Solicitudes pendientes o en revisión que alimentan el bloque del dashboard.
 *
 * @param prisma Cliente de Prisma.
 * @returns Bloque `solicitudes_tramite`.
 */
export async function obtenerSolicitudesTramiteDashboard(
  prisma: PrismaService
): Promise<DashboardRrhhResponseDto['solicitudes_tramite']> {
  const where: Prisma.solicitudWhereInput = {
    deleted_at: null,
    estado: {
      in: [EstadoSolicitud.PENDIENTE, EstadoSolicitud.EN_REVISION],
    },
  };

  const [gruposPorTipo, proximas] = await Promise.all([
    prisma.solicitud.groupBy({
      by: ['tipo'],
      where,
      _count: { _all: true },
    }),
    prisma.solicitud.findMany({
      where,
      take: DASHBOARD_RRHH_LIMITE_LISTA,
      orderBy: [
        { fecha_limite: { sort: 'asc', nulls: 'last' } },
        { created_at: 'asc' },
        { id: 'asc' },
      ],
      select: {
        id: true,
        codigo: true,
        empleado_id: true,
        tipo: true,
        estado: true,
        fecha_inicio: true,
        fecha_fin: true,
        hora_inicio: true,
        hora_fin: true,
        dias_solicitados: true,
        fecha_limite: true,
        created_at: true,
        empleados: {
          select: {
            nombre: true,
            apellido: true,
            area: { select: { nombre: true } },
          },
        },
      },
    }),
  ]);

  const porTipo = gruposPorTipo
    .map((grupo) => ({
      tipo: grupo.tipo,
      cantidad: grupo._count._all,
    }))
    .sort((a, b) => b.cantidad - a.cantidad || a.tipo.localeCompare(b.tipo));

  const totalPendientes = porTipo.reduce(
    (acumulado, grupo) => acumulado + grupo.cantidad,
    0
  );

  return {
    total_pendientes: totalPendientes,
    por_tipo: porTipo,
    proximas: proximas.map((solicitud) => ({
      id: solicitud.id,
      codigo: solicitud.codigo,
      empleado_id: solicitud.empleado_id,
      tipo: solicitud.tipo,
      estado: solicitud.estado,
      colaborador:
        `${solicitud.empleados.nombre} ${solicitud.empleados.apellido}`.trim(),
      area: solicitud.empleados.area?.nombre ?? 'Sin Área',
      fecha_inicio: solicitud.fecha_inicio
        ? solicitud.fecha_inicio.toISOString().slice(0, 10)
        : null,
      fecha_fin: solicitud.fecha_fin
        ? solicitud.fecha_fin.toISOString().slice(0, 10)
        : null,
      hora_inicio: solicitud.hora_inicio,
      hora_fin: solicitud.hora_fin,
      dias_solicitados: solicitud.dias_solicitados,
      fecha_limite: solicitud.fecha_limite
        ? solicitud.fecha_limite.toISOString().slice(0, 10)
        : null,
      created_at: solicitud.created_at.toISOString(),
    })),
  };
}
