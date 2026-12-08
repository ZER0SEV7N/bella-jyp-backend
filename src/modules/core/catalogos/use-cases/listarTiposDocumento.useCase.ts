//src/modules/core/catalogos/use-cases/listarTiposDocumento.useCase.ts
import { Injectable } from '@nestjs/common';
import type { TipoDocumentoCatalogoDto } from '@jyp/shared-contracts';
import { PrismaService } from '@/common/prisma/prisma.service';

/**
 * Caso de uso de solo lectura para el catálogo dinámico de tipos de documento.
 * La tabla `tipo_documento` puede crecer sin cambiar el enum ni el contrato.
 */
@Injectable()
export class ListarTiposDocumentoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lista los tipos de documento ordenados por código.
   *
   * @param incluirInactivos - Si es `true`, devuelve también los tipos desactivados.
   * @returns Catálogo con código, nombre legible, longitudes y estado.
   */
  async execute(
    incluirInactivos = false
  ): Promise<TipoDocumentoCatalogoDto[]> {
    const filas = await this.prisma.tipo_documento.findMany({
      where: incluirInactivos ? {} : { activo: true },
      orderBy: { tipo_documento: 'asc' },
      select: {
        id: true,
        tipo_documento: true,
        nombre: true,
        longitud_min: true,
        longitud_max: true,
        activo: true,
      },
    });

    return filas.map((fila) => ({
      id: fila.id,
      codigo: fila.tipo_documento,
      nombre: fila.nombre?.trim() || fila.tipo_documento,
      longitud_min: fila.longitud_min,
      longitud_max: fila.longitud_max,
      activo: fila.activo,
    }));
  }
}
