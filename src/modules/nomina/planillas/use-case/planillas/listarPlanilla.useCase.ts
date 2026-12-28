//src/modules/nomina/planillas/use-case/listarPlanilla.useCase.ts
import { PrismaService } from '@/common/prisma/prisma.service';
import { buscarEmpleadoIdsPorBusqueda } from '@/common/utils/busqueda-normalizada.util';
import type { ListarPlanillasDto } from '@jyp/shared-contracts';
import type { Prisma } from '@prisma/client';
import { Injectable } from '@nestjs/common';

/**
 * Caso de uso para listar planillas de un período específico (PLA-M5).
 * Permite filtrar por búsqueda de colaborador (nombre, apellido o documento),
 * estado y empleado, ordenar por apellido/nombre e incluir versión y actualización.
 * @requires - PrismaService para acceder a la base de datos y consultar las planillas.
 */
@Injectable()
export class ListarPlanillasUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta el caso de uso para listar planillas de un período específico.
   * @param query - Período, filtros opcionales y paginación.
   * @returns - Promesa con el listado paginado de planillas y su metadata.
   */
  async execute(query: ListarPlanillasDto) {
    const where: Prisma.historial_planillasWhereInput = {
      periodo: query.periodo,
      deleted_at: null,
    };

    if (query.estado) where.estado = query.estado;
    if (query.empleado_id) where.empleado_id = query.empleado_id;
    if (query.search?.trim()) {
      const ids = await buscarEmpleadoIdsPorBusqueda(this.prisma, query.search);
      if (ids) {
        if (query.empleado_id) {
          where.AND = [{ empleado_id: { in: ids } }];
        } else {
          where.empleado_id = { in: ids };
        }
      }
    }

    const [total, data] = await Promise.all([
      this.prisma.historial_planillas.count({ where }),
      this.prisma.historial_planillas.findMany({
        where,
        orderBy: [
          { empleados: { apellido: 'asc' } },
          { empleados: { nombre: 'asc' } },
          { empleado_id: 'asc' },
        ],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        select: {
          id: true,
          empleado_id: true,
          periodo: true,
          estado: true,
          version: true,
          sueldo_base: true,
          total_ingresos: true,
          total_descuentos: true,
          neto_a_pagar: true,
          updated_at: true,
          empleados: { select: { nombre: true, apellido: true } },
        },
      }),
    ]);
    return { data, meta: { total, page: query.page, limit: query.limit } };
  }
}
