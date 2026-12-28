import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ServerTime } from '@/common/utils/server-time';
import { recalcularAsignacionFamiliar } from './helper/asignacion-familiar.helper';

/**
 * Caso de uso diario para retirar la asignación familiar de titulares cuyo único hijo
 * calificado (`HIJO_MENOR`) ya cumplió 18 años sin sustento vigente de estudios o incapacidad.
 */
@Injectable()
export class DepurarAsignacionFamiliarHijosUseCase {
  private readonly logger = new Logger(
    DepurarAsignacionFamiliarHijosUseCase.name
  );

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Recalcula los titulares con asignación familiar y al menos un hijo menor que ya alcanzó
   * la mayoría de edad, usando la fecha calendario de Lima.
   *
   * @param fechaReferencia - Fecha de referencia; por defecto la fecha actual de Lima.
   * @returns Cantidad de titulares a los que se retiró la asignación familiar.
   */
  async execute(
    fechaReferencia: Date = ServerTime.obtenerFechaSimpleActual
  ): Promise<number> {
    const referencia = ServerTime.desdeFechaSimple(
      ServerTime.fechaPeru(fechaReferencia)
    );
    const limiteMayoria = new Date(referencia);
    limiteMayoria.setUTCFullYear(limiteMayoria.getUTCFullYear() - 18);

    const titulares = await this.prisma.empleados.findMany({
      where: {
        asig_familiar: true,
        deleted_at: null,
        derechohabientes: {
          some: {
            activo: true,
            deleted_at: null,
            vinculo: 'HIJO_MENOR',
            fecha_nacimiento: { lte: limiteMayoria },
          },
        },
      },
      select: { id: true },
    });

    let bajas = 0;
    for (const titular of titulares) {
      const mantieneAsignacion = await this.prisma.$transaction((tx) =>
        recalcularAsignacionFamiliar(tx, titular.id, referencia)
      );
      if (!mantieneAsignacion) bajas += 1;
    }

    if (bajas > 0)
      this.logger.log(
        `Asignación familiar retirada a ${bajas} titular(es) por mayoría de edad del hijo.`
      );
    return bajas;
  }
}
