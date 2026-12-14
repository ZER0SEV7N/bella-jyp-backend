//src/modules/nomina/planillas/use-case/planillas/declararPlanilla.useCase.ts
import { PrismaService } from '@/common/prisma/prisma.service';
import { transaccionAuditada } from '@/common/utils/transaccion-auditada.util';
import type { ActorOperacion } from '@/common/utils/actor-operacion.util';
import type { DeclararPlanillaDto } from '../../schemas/declarar-planilla.schema';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { diagnosticarDeclaracion } from '../../helpers/diagnostico-declaracion.helper';

/**
 * Caso de uso para declarar una planilla congelada (PLA-F3).
 * La declaración es terminal: pasa CONGELADO → DECLARADO y no admite reapertura (D4).
 * Antes de escribir diagnostica las causas de rechazo para responder un código de negocio
 * específico en lugar del 409 genérico del trigger (PLA-F11).
 */
@Injectable()
export class DeclararPlanillaUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta la declaración terminal de una planilla congelada.
   * @param id Identificador de la planilla.
   * @param dto Versión esperada y motivo opcional.
   * @param actor Usuario contador que declara.
   * @returns La planilla declarada.
   * @throws NotFoundException Si la planilla no existe.
   * @throws ConflictException Si el estado, la versión o el diagnóstico de declaración no son válidos.
   */
  async execute(id: string, dto: DeclararPlanillaDto, actor: ActorOperacion) {
    return transaccionAuditada(this.prisma, actor, async (tx) => {
      const planilla = await tx.historial_planillas.findUnique({
        where: { id },
      });

      if (!planilla) throw new NotFoundException('La planilla no existe.');

      //La declaración solo procede desde CONGELADO; DECLARADO es terminal y no se reabre (D4).
      if (planilla.estado !== 'CONGELADO')
        throw new ConflictException({
          codigo: 'PLANILLA_ESTADO_INVALIDO',
          title: 'Estado no declarable',
          detail: 'Solo se puede declarar una planilla validada.',
        });

      //La versión optimista evita declarar sobre una planilla que cambió desde su consulta.
      if (planilla.version !== dto.version)
        throw new ConflictException({
          codigo: 'PLANILLA_VERSION',
          title: 'Planilla desactualizada',
          detail: 'La planilla cambió desde que fue consultada.',
        });

      //PLA-F11: cada causa de rechazo se informa con su propio código estable.
      const diagnostico = await diagnosticarDeclaracion(tx, planilla);
      if (diagnostico) throw new ConflictException(diagnostico);

      //El motivo del congelamiento se conserva; el de la declaración se agrega al historial.
      const motivoDeclaracion = dto.motivo?.trim();
      const comentarios = motivoDeclaracion
        ? [planilla.comentarios, `Declaración: ${motivoDeclaracion}`]
            .filter(Boolean)
            .join('\n')
        : planilla.comentarios;

      return tx.historial_planillas.update({
        where: { id, version: dto.version, estado: 'CONGELADO' },
        data: {
          estado: 'DECLARADO',
          declarado_por: actor.id,
          declarado_en: new Date(),
          comentarios,
          version: { increment: 1 },
        },
      });
    });
  }
}
