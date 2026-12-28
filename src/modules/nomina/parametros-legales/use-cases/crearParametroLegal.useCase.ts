import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ServerTime } from '@/common/utils/server-time';
import { IdentityGenerator } from '@/common/utils/uuid.util';
import { ParametrosLegalesService } from '../../services/parametros-legales.service';
import type { CrearParametroLegalDto } from '../schemas/parametros-legales.schema';
import {
  presentarParametroLegal,
  type ParametroLegalRespuesta,
} from '../helpers/parametro-legal.helper';

/** Fecha civil máxima para comparar una vigencia abierta en PostgreSQL. */
const FECHA_ABIERTA = new Date('9999-12-31T00:00:00.000Z');

/**
 * Registra un valor de parámetro legal con vigencia e invalida la caché del código (PLA-M7).
 * Rechaza superposiciones antes de escribir; el trigger de PostgreSQL conserva el guardarraíl.
 */
@Injectable()
export class CrearParametroLegalUseCase {
  private readonly logger = new Logger(CrearParametroLegalUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly parametrosLegalesService: ParametrosLegalesService
  ) {}

  /**
   * Crea una nueva vigencia de parámetro legal.
   *
   * @param dto - Código, valor, fechas y descripción validados.
   * @returns El parámetro legal creado.
   * @throws {ConflictException} Si el rango se superpone con otra vigencia del mismo código.
   */
  async execute(dto: CrearParametroLegalDto): Promise<ParametroLegalRespuesta> {
    const desde = ServerTime.desdeFechaSimple(dto.vigente_desde);
    const hasta = dto.vigente_hasta
      ? ServerTime.desdeFechaSimple(dto.vigente_hasta)
      : null;

    const superpuesto = await this.prisma.parametro_legal.findFirst({
      where: {
        codigo: dto.codigo,
        vigente_desde: { lte: hasta ?? FECHA_ABIERTA },
        OR: [
          { vigente_hasta: null },
          { vigente_hasta: { gte: desde } },
        ],
      },
      select: { id: true },
    });
    if (superpuesto) {
      throw new ConflictException({
        type: 'https://api.jyp.com/errors/vigencia-parametro',
        title: 'Vigencia superpuesta',
        codigo: 'VIGENCIA_PARAMETRO',
        detail:
          'Las vigencias del parámetro legal se superponen. Ajuste el rango de fechas.',
      });
    }

    const fila = await this.prisma.parametro_legal.create({
      data: {
        id: IdentityGenerator.generateId(),
        codigo: dto.codigo,
        nombre: dto.nombre,
        valor: dto.valor.toFixed(4),
        vigente_desde: desde,
        vigente_hasta: hasta,
        descripcion: dto.descripcion,
      },
    });

    await this.invalidarCache(dto.codigo);
    return presentarParametroLegal(fila);
  }

  /**
   * Invalida las claves cacheadas del código; un fallo de Redis no revierte el alta ya guardada.
   *
   * @param codigo - Código del parámetro legal.
   */
  private async invalidarCache(codigo: string): Promise<void> {
    try {
      await this.parametrosLegalesService.invalidarCache(codigo);
    } catch {
      this.logger.warn(
        `No se pudo invalidar la caché del parámetro ${codigo}; se conservará hasta su expiración.`
      );
    }
  }
}
