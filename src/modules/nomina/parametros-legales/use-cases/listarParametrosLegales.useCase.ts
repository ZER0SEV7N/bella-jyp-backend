import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import type { ListarParametrosLegalesQueryDto } from '../schemas/parametros-legales.schema';
import {
  presentarParametroLegal,
  type ParametroLegalRespuesta,
} from '../helpers/parametro-legal.helper';

/**
 * Lista los parámetros legales con sus vigencias históricas y actuales (PLA-M7).
 * Ordena por código y de la vigencia más reciente a la más antigua.
 */
@Injectable()
export class ListarParametrosLegalesUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta la consulta de parámetros legales.
   *
   * @param query - Filtro opcional por código de parámetro.
   * @returns Los parámetros legales normalizados para la API.
   */
  async execute(
    query: ListarParametrosLegalesQueryDto = {}
  ): Promise<ParametroLegalRespuesta[]> {
    const filas = await this.prisma.parametro_legal.findMany({
      where: query.codigo ? { codigo: query.codigo } : undefined,
      orderBy: [{ codigo: 'asc' }, { vigente_desde: 'desc' }],
    });
    return filas.map(presentarParametroLegal);
  }
}
