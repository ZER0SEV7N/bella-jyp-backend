import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/common/prisma/prisma.service';

/** Estados desde los que ADMIN puede relanzar un trabajo de integración. */
const ESTADOS_REINTENTABLES = new Set(['FALLIDO', 'PROCESANDO']);

/**
 * Caso de uso para que ADMIN reintente manualmente un trabajo FALLIDO o colgado en PROCESANDO (INT-F1).
 * Lo devuelve a PENDIENTE limpiando marcas de ejecución y reiniciando el contador de intentos.
 */
@Injectable()
export class ReintentarTrabajoIntegracionUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reintenta un trabajo de integración.
   *
   * @param id - ID del trabajo.
   * @returns Resumen del trabajo reiniciado en estado PENDIENTE.
   * @throws {NotFoundException} Si el trabajo no existe.
   * @throws {ConflictException} Si el estado actual no permite reintento o cambió durante la operación.
   */
  async execute(id: string) {
    const trabajo = await this.prisma.integracionTrabajo.findUnique({
      where: { id },
      select: {
        id: true,
        tipo: true,
        estado: true,
        periodo: true,
        creado_en: true,
      },
    });
    if (!trabajo) throw new NotFoundException('Trabajo inexistente.');
    if (!ESTADOS_REINTENTABLES.has(trabajo.estado))
      throw new ConflictException(
        'Solo se puede reintentar un trabajo FALLIDO o colgado en PROCESANDO.'
      );

    const actualizado = await this.prisma.integracionTrabajo.updateMany({
      where: { id, estado: trabajo.estado },
      data: {
        estado: 'PENDIENTE',
        intentos: 0,
        ejecucion_id: null,
        iniciado_en: null,
        despachado_en: null,
        finalizado_en: null,
        resultado: Prisma.DbNull,
        error: null,
      },
    });
    if (actualizado.count !== 1)
      throw new ConflictException(
        'El trabajo cambió de estado antes de poder reintentarlo.'
      );

    return {
      id: trabajo.id,
      tipo: trabajo.tipo,
      estado: 'PENDIENTE' as const,
      periodo: trabajo.periodo,
      creado_en: trabajo.creado_en,
    };
  }
}
