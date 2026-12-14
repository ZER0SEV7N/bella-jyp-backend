//src/modules/nomina/planillas/use-case/novedades/resolverNovedadPlanilla.useCase.ts
import { PrismaService } from '@/common/prisma/prisma.service';
import {
  bloquearEmpleado,
  transaccionAuditada,
} from '@/common/utils/transaccion-auditada.util';
import type { ResolverNovedadPlanillaDto } from '@jyp/shared-contracts';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ActorOperacion } from '@/common/utils/actor-operacion.util';
import { verificarPlanillaAbierta } from '../../helpers/verificar-planilla-abierta.helper';

/**
 * Datos mínimos de una novedad para validar su resolución.
 */
interface NovedadResoluble {
  id: string;
  empleado_id: string;
  periodo: string;
  tipo: string;
  estado: string;
  version: number;
}

/**
 * Conflicto de negocio cuando ya existe un descuento por descanso semanal aprobado
 * en el mismo período (índice parcial `uq_novedad_dso_aprobada`, PLA-F8).
 */
function conflictoDso() {
  return new ConflictException({
    codigo: 'DSO_YA_APROBADO',
    title: 'Descuento por descanso semanal ya aprobado',
    detail:
      'Ya existe un descuento por descanso semanal aprobado para este colaborador en el período. Anule el anterior antes de aprobar otro.',
  });
}

/**
 * Indica si el error corresponde a la restricción única del DSO aprobado.
 */
function esViolacionDso(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

/**
 * Valida que la novedad siga pendiente y que la versión coincida.
 */
function validarNovedadResoluble(
  novedad: NovedadResoluble,
  dto: ResolverNovedadPlanillaDto
): void {
  const transicionValida =
    novedad.estado === 'PENDIENTE' ||
    (novedad.estado === 'APROBADO' && dto.estado === 'ANULADO');

  if (!transicionValida || novedad.version !== dto.version)
    throw new ConflictException({
      codigo: 'NOVEDAD_VERSION',
      title: 'Novedad desactualizada',
      detail: 'La novedad ya se resolvió o cambió de versión.',
    });
}

/**
 * Impide aprobar un segundo DSO en el mismo período antes de escribir (PLA-F8).
 */
async function asegurarDsoUnico(
  tx: Prisma.TransactionClient,
  novedad: NovedadResoluble,
  dto: ResolverNovedadPlanillaDto
): Promise<void> {
  if (dto.estado !== 'APROBADO' || novedad.tipo !== 'DESCUENTO_DSO') return;

  const dsoExistente = await tx.novedad_planilla.findFirst({
    where: {
      empleado_id: novedad.empleado_id,
      periodo: novedad.periodo,
      tipo: 'DESCUENTO_DSO',
      estado: 'APROBADO',
      id: { not: novedad.id },
    },
    select: { id: true },
  });
  if (dsoExistente) throw conflictoDso();
}

/**
 * Caso de uso para resolver una novedad de planilla.
 * Permite aprobar, rechazar o anular una novedad pendiente, validando la versión y que la
 * planilla siga abierta. La aprobación de un segundo descuento por descanso semanal se
 * traduce a un 409 de negocio con código estable (PLA-F8).
 */
@Injectable()
export class ResolverNovedadPlanillaUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta la resolución de una novedad de planilla.
   * @param id Identificador de la novedad.
   * @param dto Nuevo estado, motivo y versión esperada.
   * @param actor Usuario contador que resuelve.
   * @returns La novedad actualizada.
   * @throws NotFoundException Si la novedad no existe.
   * @throws ConflictException Si ya se resolvió, cambió de versión, la planilla está cerrada o ya hay un DSO aprobado.
   */
  execute(id: string, dto: ResolverNovedadPlanillaDto, actor: ActorOperacion) {
    return transaccionAuditada(this.prisma, actor, async (tx) => {
      const novedad = await tx.novedad_planilla.findUnique({ where: { id } });

      if (!novedad) throw new NotFoundException('La novedad no existe.');

      await bloquearEmpleado(tx, novedad.empleado_id);
      await verificarPlanillaAbierta(tx, novedad.empleado_id, novedad.periodo);
      validarNovedadResoluble(novedad, dto);
      await asegurarDsoUnico(tx, novedad, dto);

      try {
        return await tx.novedad_planilla.update({
          where: { id, estado: novedad.estado, version: dto.version },
          data: {
            estado: dto.estado,
            motivo_resolucion: dto.motivo,
            resuelto_por: actor.id,
            version: { increment: 1 },
          },
        });
      } catch (error) {
        //Una carrera contra el índice parcial se traduce al mismo 409 de negocio.
        if (esViolacionDso(error)) throw conflictoDso();
        throw error;
      }
    });
  }
}
