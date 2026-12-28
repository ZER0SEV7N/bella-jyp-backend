//src/modules/RRHH/organizacion/use-cases/empleado/listarOpcionesEmpleado.useCase.ts
import { Injectable } from '@nestjs/common';
import type { EmpleadoOpcionDto, OpcionesEmpleadoQueryDto } from '@jyp/shared-contracts';
import { PrismaService } from '@/common/prisma/prisma.service';
import { construirConsultaOpcionesEmpleado } from './helper/opciones-empleado.helper';

interface FilaOpcionEmpleado {
  id: string;
  nombre_completo: string | null;
  nro_documento: string;
}

/**
 * Caso de uso para listar el catálogo liviano de colaboradores (EMP-M6).
 * Devuelve solo id, nombre_completo y nro_documento, aplicando búsqueda multi-palabra
 * insensible a tildes, filtro opcional de estado activo, selección por ids y límite acotado.
 */
@Injectable()
export class ListarOpcionesEmpleadoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta la consulta liviana de opciones de colaboradores.
   * @param query - Filtros validados del catálogo (search, activo, ids y limit).
   * @returns Lista de opciones con id, nombre_completo y nro_documento.
   */
  async execute(query: OpcionesEmpleadoQueryDto): Promise<EmpleadoOpcionDto[]> {
    const filas = await this.prisma.$queryRaw<FilaOpcionEmpleado[]>(
      construirConsultaOpcionesEmpleado(query)
    );

    return filas.map((fila) => ({
      id: fila.id,
      nombre_completo: fila.nombre_completo?.trim() ?? '',
      nro_documento: fila.nro_documento,
    }));
  }
}
