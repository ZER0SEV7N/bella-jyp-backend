//src/modules/nomina/planillas/use-case/novedades/listarNovedadesGlobales.useCase.ts
import { PrismaService } from '@/common/prisma/prisma.service';
import { buscarEmpleadoIdsPorBusqueda } from '@/common/utils/busqueda-normalizada.util';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ListarNovedadesGlobalesQuery } from '../../schemas/listar-novedades-globales.schema';
import {
  claveEmpleadoPeriodo,
  esNovedadEditable,
  obtenerEstadosPlanillaNovedades,
} from '../../helpers/planilla-novedad.helper';

/**
 * Caso de uso para listar las novedades de planilla de todos los colaboradores (PLA-F5/PLA-M11).
 * Permite filtrar por empleado, período, estado, tipo y búsqueda multi-palabra sin tildes sobre
 * el colaborador; ordena por apellido y nombre e incluye versión, evidencia y estado de la planilla.
 */
@Injectable()
export class ListarNovedadesGlobalesUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lista novedades de forma paginada con el estado de la planilla del período y el flag editable.
   * @param query - Filtros y paginación validados.
   * @returns Página de novedades con metadata de paginación.
   */
  async execute(query: ListarNovedadesGlobalesQuery) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.novedad_planillaWhereInput = {};
    if (query.empleado_id) where.empleado_id = query.empleado_id;
    if (query.periodo) where.periodo = query.periodo;
    if (query.estado) where.estado = query.estado;
    if (query.tipo) where.tipo = query.tipo;
    if (query.search?.trim()) {
      //EMP-F5: búsqueda multi-palabra sin tildes sobre el colaborador.
      const ids = await buscarEmpleadoIdsPorBusqueda(this.prisma, query.search);
      if (ids) {
        if (query.empleado_id) {
          where.AND = [{ empleado_id: { in: ids } }];
        } else {
          where.empleado_id = { in: ids };
        }
      }
    }

    const [total, novedades] = await Promise.all([
      this.prisma.novedad_planilla.count({ where }),
      this.prisma.novedad_planilla.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { empleado: { apellido: 'asc' } },
          { empleado: { nombre: 'asc' } },
          { created_at: 'desc' },
        ],
        select: {
          id: true,
          empleado_id: true,
          periodo: true,
          tipo: true,
          monto: true,
          estado: true,
          motivo: true,
          referencia_evidencia: true,
          version: true,
          created_at: true,
          empleado: { select: { nombre: true, apellido: true } },
        },
      }),
    ]);

    const estadosPlanilla = await obtenerEstadosPlanillaNovedades(
      this.prisma,
      novedades.map((novedad) => ({
        empleado_id: novedad.empleado_id,
        periodo: novedad.periodo,
      }))
    );

    return {
      data: novedades.map((novedad) => {
        const estadoPlanilla =
          estadosPlanilla.get(
            claveEmpleadoPeriodo(novedad.empleado_id, novedad.periodo)
          ) ?? null;
        return {
          id: novedad.id,
          empleado_id: novedad.empleado_id,
          colaborador:
            `${novedad.empleado.nombre} ${novedad.empleado.apellido}`.trim(),
          periodo: novedad.periodo,
          tipo: novedad.tipo,
          monto: novedad.monto,
          estado: novedad.estado,
          motivo: novedad.motivo,
          referencia_evidencia: novedad.referencia_evidencia,
          version: novedad.version,
          planilla_estado: estadoPlanilla,
          editable: esNovedadEditable(estadoPlanilla),
          created_at: novedad.created_at,
        };
      }),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
