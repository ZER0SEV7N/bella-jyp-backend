//src/modules/nomina/planillas/use-case/desembolso/anularDesembolso.useCase.ts
import { PrismaService } from '@/common/prisma/prisma.service';
import { bloquearEmpleado, transaccionAuditada } from '@/common/utils/transaccion-auditada.util';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { ActorOperacion } from '@/common/utils/actor-operacion.util';
import { verificarPlanillaAbierta } from '../../helpers/verificar-planilla-abierta.helper';
import type { AnularDesembolsoDto } from '../../schemas/anular-desembolso.schema';

/**
 * Caso de uso para anular de forma controlada una entrega de adelanto registrada (PLA-F16).
 * Solo permite anular mientras la planilla del período de descuento siga abierta o aún no exista,
 * guardando motivo, responsable y fecha de anulación en la misma transacción auditada.
 */
@Injectable()
export class AnularDesembolsoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta la anulación de una entrega de adelanto.
   * @param id - Identificador del registro en `adelanto_desembolso`.
   * @param dto - Motivo obligatorio de la anulación.
   * @param actor - Usuario que anula, para la auditoría.
   * @returns La entrega actualizada con los datos de anulación.
   * @throws BadRequestException si el motivo no es válido.
   * @throws NotFoundException si la entrega no existe.
   * @throws ConflictException si la entrega ya fue anulada o la planilla del período está congelada/declarada.
   */
  async execute(id: string, dto: AnularDesembolsoDto, actor: ActorOperacion) {
    const motivo = dto?.motivo?.trim();
    if (!motivo || motivo.length < 5 || motivo.length > 1000)
      throw new BadRequestException(
        'Ingrese un motivo de anulación de 5 a 1000 caracteres.'
      );

    return transaccionAuditada(this.prisma, actor, async (tx) => {
      const desembolso = await tx.adelanto_desembolso.findUnique({
        where: { id },
        select: {
          id: true,
          empleado_id: true,
          periodo_descuento: true,
          anulado_en: true,
        },
      });
      if (!desembolso)
        throw new NotFoundException('La entrega del adelanto no existe.');
      if (desembolso.anulado_en)
        throw new ConflictException('La entrega del adelanto ya fue anulada.');

      await bloquearEmpleado(tx, desembolso.empleado_id);
      //409 si la planilla del período ya está CONGELADO o DECLARADO; si no existe, se permite anular.
      await verificarPlanillaAbierta(
        tx,
        desembolso.empleado_id,
        desembolso.periodo_descuento
      );

      return tx.adelanto_desembolso.update({
        where: { id },
        data: {
          anulado_en: new Date(),
          anulado_por: actor.id,
          motivo_anulacion: motivo,
        },
      });
    });
  }
}
