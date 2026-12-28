//src/modules/RRHH/organizacion/use-cases/derechohabiente/expirarSustentosVencidos.useCase.ts
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ServerTime } from '@/common/utils/server-time';

/**
 * Caso de uso para dar de baja automáticamente los sustentos documentales vencidos.
 * Considera vencido un sustento cuya `fecha_vencimiento` es anterior a la fecha
 * calendario actual de Lima (`America/Lima`), manteniendo su registro histórico.
 */
@Injectable()
export class ExpirarSustentosVencidosUseCase {
  private readonly logger = new Logger(ExpirarSustentosVencidosUseCase.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Marca como no vigentes los sustentos activos cuya fecha de vencimiento ya pasó.
   * @param fechaReferencia Fecha de referencia opcional; por defecto la fecha actual de Lima.
   * @returns Cantidad de sustentos dados de baja por vencimiento.
   */
  async execute(
    fechaReferencia: Date = ServerTime.obtenerFechaSimpleActual
  ): Promise<number> {
    const fechaLima = ServerTime.desdeFechaSimple(
      ServerTime.fechaPeru(fechaReferencia)
    );

    const { count } = await this.prisma.derechohabiente_documentos.updateMany({
      where: {
        vigente: true,
        deleted_at: null,
        fecha_vencimiento: { not: null, lt: fechaLima },
      },
      data: { vigente: false },
    });

    if (count > 0)
      this.logger.log(`Sustentos vencidos dados de baja: ${count}.`);

    return count;
  }
}
