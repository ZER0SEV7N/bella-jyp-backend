//src/modules/RRHH/organizacion/use-cases/carga-masiva/consultarEstadoCargaMasiva.useCase.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import {
  paginarErroresCarga,
  resumirErroresCarga,
  type ErrorCargaPaginable,
} from './helpers/paginacion-errores-carga.helper';

/**
 * Caso de uso para consultar el estado de una carga masiva de empleados.
 * Este caso de uso realiza una consulta ligera de solo lectura a la tabla de jobs de carga masiva.
 * Se asegura de que el usuario que realiza la consulta sea el mismo que inició el job, para mantener la seguridad y privacidad.  
 */
@Injectable()
export class ConsultarEstadoCargaMasivaUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta una consulta ligera de solo lectura y pagina los errores del job (CMA-M2).
   * @param jobId - ID del trabajo de carga masiva.
   * @param usuarioId - Usuario que lanzó el trabajo.
   * @param opciones - Paginación de `errores_detalle` (`pagina` y `limite`, por defecto 1 y 100).
   * @returns Estado del job con total, resumen por causa y página de errores.
   */
  async execute(
    jobId: string,
    usuarioId: string,
    opciones: { pagina?: number; limite?: number } = {}
  ) {
    const job = await this.prisma.cargaMasivaJob.findFirst({
      where: {
        id: jobId,
        usuario_id: usuarioId // Medida de seguridad: un RRHH solo puede ver sus propios jobs
      },
      select: {
        id: true,
        estado: true,
        total_registros: true,
        procesados: true,
        fallidos: true,
        errores_detalle: true,
        updated_at: true
      }
    });

    //Si no se encuentra el job, se lanza una excepción NotFoundException con un mensaje que indica que el lote de carga masiva no existe o no pertenece al usuario.
    if (!job) throw new NotFoundException(`El lote de carga masiva con ID ${jobId} no existe o no te pertenece.`);

    const errores = Array.isArray(job.errores_detalle)
      ? (job.errores_detalle as ErrorCargaPaginable[])
      : [];
    const { errores: erroresPagina, paginacion } = paginarErroresCarga(
      errores,
      opciones.pagina ?? 1,
      opciones.limite ?? 100
    );
    return {
      ...job,
      errores_detalle: erroresPagina,
      total_errores: errores.length,
      resumen_errores: resumirErroresCarga(errores),
      paginacion_errores: paginacion,
    };
  }
}
