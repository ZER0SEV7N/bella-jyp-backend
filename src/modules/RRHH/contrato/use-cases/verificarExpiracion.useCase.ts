//src/modules/contrato/use-case/verificarExpiracion.useCase.ts
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ServerTime } from '@/common/utils/server-time';
import { estado_contrato_enum } from '@prisma/client';

/**
 * Caso de uso para vencer contratos cuya fecha fin ya pasó y contar los próximos a expirar.
 * La comparación usa la fecha calendario de Lima (`America/Lima`): un contrato pasa a `VENCIDO`
 * el día siguiente a su `fecha_fin`, nunca el mismo día (CON-F1).
 */
@Injectable()
export class VerificarExpiracionContratosUseCase {
  private readonly logger = new Logger(VerificarExpiracionContratosUseCase.name); //Logger para registrar eventos y errores relacionados con la verificación de expiración de contratos
  private readonly DIAS_ANTICIPACION = 40; //Numero de dias antes de la fecha de fin del contrato para considerarlo próximo a expirar

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Marca como `VENCIDO` los contratos vigentes con `fecha_fin` anterior a la fecha calendario
   * de Lima y cuenta los que vencen dentro de la ventana de anticipación.
   *
   * @returns La cantidad de contratos vigentes próximos a vencer.
   */
  async execute(): Promise<number> {
    const hoy = ServerTime.obtenerFechaSimpleActual;
    const fechaLimite = new Date(hoy);
    fechaLimite.setUTCDate(hoy.getUTCDate() + this.DIAS_ANTICIPACION);

    await this.prisma.contratos.updateMany({
      where: {
        estado: estado_contrato_enum.VIGENTE,
        fecha_fin: { lt: hoy },
        deleted_at: null,
      },
      data: {
        estado: estado_contrato_enum.VENCIDO,
      },
    });
    //Realizar la consulta a la base de datos para contar los contratos que expiran entre hoy y la fecha límite
    const cantidad = await this.prisma.contratos.count({
      where: {
        estado: estado_contrato_enum.VIGENTE,
        fecha_fin: {
          gte: hoy,
          lte: fechaLimite,
        },
        deleted_at: null,
      },
    });

    //Verificar si se encontraron contratos próximos a expirar y registrar la información en el log
    if (cantidad > 0)
      this.logger.log(`Se encontraron ${cantidad} contratos próximos a vencer.`);

    return cantidad;
  }
}
