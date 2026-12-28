//src/modules/nomina/planillas/use-case/planillas/declararPeriodoPlanillas.useCase.ts
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  DeclaracionPlanillaFallidaDto,
  DeclaracionPeriodoPlanillasResponseDto,
  DeclararPeriodoPlanillasDto,
} from '@jyp/shared-contracts';
import { PrismaService } from '@/common/prisma/prisma.service';
import { transaccionAuditada } from '@/common/utils/transaccion-auditada.util';
import type { ActorOperacion } from '@/common/utils/actor-operacion.util';
import {
  diagnosticarDeclaracion,
  type PlanillaDeclarable,
} from '../../helpers/diagnostico-declaracion.helper';

interface PlanillaCongeladaPeriodo extends PlanillaDeclarable {
  id: string;
  version: number;
}

/**
 * Caso de uso para declarar en una sola transacción todas las planillas `CONGELADO`
 * de un período (PLA-M9). Diagnostica cada planilla con PLA-F11 antes de escribir y
 * devuelve cuántas se declararon y el detalle de las que fallaron con su código.
 */
@Injectable()
export class DeclararPeriodoPlanillasUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Declara las planillas congeladas del período en una transacción auditada.
   * Las planillas que no cumplen el diagnóstico no abortan el lote: se informan en `fallidas`.
   * @param dto - Período a declarar en formato `YYYY-MM`.
   * @param actor - Usuario que ejecuta la declaración.
   * @returns Período, cantidad declarada y detalle de fallidas con su código.
   */
  async execute(
    dto: DeclararPeriodoPlanillasDto,
    actor: ActorOperacion
  ): Promise<DeclaracionPeriodoPlanillasResponseDto> {
    return transaccionAuditada(this.prisma, actor, async (tx) => {
      const planillas = await tx.historial_planillas.findMany({
        where: {
          periodo: dto.periodo,
          estado: 'CONGELADO',
          deleted_at: null,
        },
        orderBy: [{ empleado_id: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          empleado_id: true,
          periodo: true,
          version: true,
          validado_por: true,
          snapshot_calculo: true,
          fuente_hash: true,
          validado_en: true,
          incidencia_version: true,
        },
      });

      return this.declararLote(tx, dto.periodo, planillas, actor);
    });
  }

  private async declararLote(
    tx: Prisma.TransactionClient,
    periodo: string,
    planillas: PlanillaCongeladaPeriodo[],
    actor: ActorOperacion
  ): Promise<DeclaracionPeriodoPlanillasResponseDto> {
    const fallidas: DeclaracionPlanillaFallidaDto[] = [];
    let declaradas = 0;
    const declaradoEn = new Date();

    for (const planilla of planillas) {
      const diagnostico = await diagnosticarDeclaracion(tx, planilla);
      if (diagnostico) {
        fallidas.push({
          planilla_id: planilla.id,
          empleado_id: planilla.empleado_id,
          codigo: diagnostico.codigo,
          detalle: diagnostico.detail,
        });
        continue;
      }

      const actualizadas = await tx.historial_planillas.updateMany({
        where: {
          id: planilla.id,
          version: planilla.version,
          estado: 'CONGELADO',
        },
        data: {
          estado: 'DECLARADO',
          declarado_por: actor.id,
          declarado_en: declaradoEn,
          version: { increment: 1 },
        },
      });

      if (actualizadas.count === 0) {
        fallidas.push({
          planilla_id: planilla.id,
          empleado_id: planilla.empleado_id,
          codigo: 'PLANILLA_VERSION',
          detalle: 'La planilla cambió durante la declaración del período.',
        });
        continue;
      }
      declaradas += 1;
    }

    return { periodo, declaradas, fallidas };
  }
}
