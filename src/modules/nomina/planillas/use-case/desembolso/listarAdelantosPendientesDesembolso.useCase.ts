//src/modules/nomina/planillas/use-case/desembolso/listarAdelantosPendientesDesembolso.useCase.ts
import { PrismaService } from '@/common/prisma/prisma.service';
import { buscarEmpleadoIdsPorBusqueda } from '@/common/utils/busqueda-normalizada.util';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ListarDesembolsosQueryDto } from '../../schemas/listar-desembolsos.schema';

interface UsuarioDesembolso {
  id?: string | null;
  email?: string | null;
  empleados?: {
    nombre?: string | null;
    apellido?: string | null;
  } | null;
}

/**
 * Mapea el usuario registrador o anulador de una entrega a un objeto legible.
 * @param usuario - Usuario con correo y, si existe, nombre de su legajo.
 * @returns Datos mínimos del usuario o null.
 */
function mapearUsuario(usuario?: UsuarioDesembolso | null) {
  if (!usuario) return null;
  const nombreCompleto =
    `${usuario.empleados?.nombre ?? ''} ${usuario.empleados?.apellido ?? ''}`.trim();
  return {
    id: usuario.id ?? null,
    email: usuario.email ?? null,
    nombre_completo: nombreCompleto || (usuario.email ?? ''),
  };
}

/**
 * Caso de uso para listar adelantos pendientes de desembolso y entregas registradas (PLA-F9/PLA-M12).
 * Filtra por estado (`POR_PAGAR` o `ENTREGADO`), período de descuento y búsqueda del colaborador
 * (EMP-F5), y devuelve una página con la trazabilidad de entrega y anulación PLA-F16.
 */
@Injectable()
export class ListarAdelantosPendientesDesembolsoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lista desembolsos de adelantos de forma paginada.
   * @param query - Filtros y paginación; por defecto `POR_PAGAR`, página 1, límite 20.
   * @returns Página de adelantos pendientes o entregados con metadata.
   */
  async execute(query: Partial<ListarDesembolsosQueryDto> = {}) {
    const estado = query.estado ?? 'POR_PAGAR';
    const page = Number(query.page) > 0 ? Number(query.page) : 1;
    const limit = Number(query.limit) > 0 ? Number(query.limit) : 20;

    const where: Prisma.solicitudWhereInput = {
      tipo: 'ADELANTO_SUELDO',
      estado: 'APROBADA',
      deleted_at: null,
    };

    if (query.periodo_descuento) {
      //Un pendiente no tiene desembolso, por lo que este filtro solo encuentra entregas.
      where.desembolso = {
        is: { periodo_descuento: query.periodo_descuento },
      };
    } else {
      where.desembolso = estado === 'POR_PAGAR' ? { is: null } : { isNot: null };
    }

    if (query.search?.trim()) {
      //EMP-F5: búsqueda multi-palabra sin tildes sobre nombre, apellido y documento.
      const ids = await buscarEmpleadoIdsPorBusqueda(this.prisma, query.search);
      if (ids) where.empleado_id = { in: ids };
    }

    const [total, solicitudes] = await Promise.all([
      this.prisma.solicitud.count({ where }),
      this.prisma.solicitud.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { created_at: 'desc' },
        select: {
          id: true,
          codigo: true,
          empleado_id: true,
          monto: true,
          fecha_limite: true,
          created_at: true,
          empleados: {
            select: { nombre: true, apellido: true, nro_documento: true },
          },
          desembolso: {
            select: {
              id: true,
              fecha: true,
              periodo_descuento: true,
              referencia: true,
              usuario_id: true,
              created_at: true,
              anulado_en: true,
              motivo_anulacion: true,
              usuario: {
                select: {
                  id: true,
                  email: true,
                  empleados: { select: { nombre: true, apellido: true } },
                },
              },
              anulador: {
                select: {
                  id: true,
                  email: true,
                  empleados: { select: { nombre: true, apellido: true } },
                },
              },
            },
          },
        },
      }),
    ]);

    const data = solicitudes.map((solicitud) => {
      const desembolso = solicitud.desembolso as
        | {
            id: string;
            fecha: Date | string;
            periodo_descuento: string;
            referencia: string;
            usuario_id: string;
            created_at: Date | string;
            anulado_en: Date | string | null;
            motivo_anulacion: string | null;
            usuario?: UsuarioDesembolso | null;
            anulador?: UsuarioDesembolso | null;
          }
        | null
        | undefined;

      return {
        id: solicitud.id,
        codigo: solicitud.codigo,
        empleado_id: solicitud.empleado_id,
        colaborador:
          `${solicitud.empleados.nombre} ${solicitud.empleados.apellido}`.trim(),
        nro_documento: solicitud.empleados.nro_documento,
        monto: solicitud.monto,
        fecha_limite: solicitud.fecha_limite,
        created_at: solicitud.created_at,
        estado: desembolso ? ('ENTREGADO' as const) : ('POR_PAGAR' as const),
        desembolso_id: desembolso?.id ?? null,
        fecha_entrega: desembolso?.fecha ?? null,
        referencia: desembolso?.referencia ?? null,
        periodo_descuento: desembolso?.periodo_descuento ?? null,
        usuario_id: desembolso?.usuario_id ?? null,
        registrado_por: mapearUsuario(desembolso?.usuario),
        desembolsado_en: desembolso?.created_at ?? null,
        anulado: Boolean(desembolso?.anulado_en),
        anulado_en: desembolso?.anulado_en ?? null,
        anulado_por: desembolso?.anulado_en
          ? mapearUsuario(desembolso.anulador)
          : null,
        motivo_anulacion: desembolso?.anulado_en
          ? (desembolso.motivo_anulacion ?? null)
          : null,
      };
    });

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
