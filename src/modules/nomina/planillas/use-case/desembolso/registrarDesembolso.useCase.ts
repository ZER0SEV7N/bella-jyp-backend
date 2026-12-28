//src/modules/nomina/planillas/use-case/desembolso/registrarDesembolso.useCase.ts
import { PrismaService } from '@/common/prisma/prisma.service';
import { ServerTime } from '@/common/utils/server-time';
import { IdentityGenerator } from '@/common/utils/uuid.util';
import { bloquearEmpleado, transaccionAuditada } from '@/common/utils/transaccion-auditada.util';
import type { RegistrarDesembolsoDto } from '@jyp/shared-contracts';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { ActorOperacion } from '@/common/utils/actor-operacion.util';
import { verificarPlanillaAbierta } from '../../helpers/verificar-planilla-abierta.helper';
import {
  obtenerFechaAprobacionSolicitud,
  validarFechaEntregaAprobacion,
  validarPeriodoDescuento,
} from '../../helpers/reglas-desembolso.helper';

/**
 * Caso de uso para registrar un desembolso de adelanto de sueldo.
 * Valida la solicitud aprobada, la fecha de entrega respecto de la aprobación y de hoy en Lima,
 * el período de descuento dentro del vínculo y el estado abierto de la planilla (PLA-F16).
 * @requires - PrismaService para acceder a la base de datos y realizar las operaciones de registro del desembolso.
 * @requires - ActorOperacion para registrar la auditoría de la operación realizada por el usuario.
 */
@Injectable()
export class RegistrarDesembolsoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta el caso de uso para registrar un desembolso de adelanto de sueldo.
   * @param dto - Objeto que contiene la solicitud, fecha, periodo de descuento y referencia.
   * @param actor - Objeto que representa al actor que realiza la operación, incluyendo su identificador y rol.
   * @returns - Promesa que se resuelve con el registro del desembolso si la operación es exitosa.
   * @throws BadRequestException si la fecha es futura, anterior a la aprobación o el período de descuento es inválido.
   * @throws ConflictException si la solicitud no está aprobada, ya tiene desembolso o la planilla del período está cerrada.
   */
  async execute(dto: RegistrarDesembolsoDto, actor: ActorOperacion) {
    const fechaActualLima = ServerTime.fechaPeru(new Date());
    if (dto.fecha > fechaActualLima)
      throw new BadRequestException('El desembolso no puede tener una fecha futura.');

    return transaccionAuditada(this.prisma, actor, async (tx) => {
      const solicitud = await tx.solicitud.findUnique({
        where: { id: dto.solicitud_id, deleted_at: null },
        include: {
          empleados: { select: { fecha_inicio: true, fecha_cese: true } },
        },
      });
      if (
        solicitud?.tipo !== 'ADELANTO_SUELDO' ||
        solicitud?.estado !== 'APROBADA' ||
        !solicitud?.monto?.gt(0)
      )
        throw new ConflictException(
          'Se requiere una solicitud de adelanto aprobada con monto válido.'
        );

      await bloquearEmpleado(tx, solicitud.empleado_id);
      //Una entrega ya registrada es un conflicto de negocio; la restricción única conserva la defensa concurrente.
      const existente = await tx.adelanto_desembolso.findUnique({
        where: { solicitud_id: solicitud.id },
        select: { id: true },
      });
      if (existente)
        throw new ConflictException('El adelanto ya tiene un desembolso registrado.');

      const empleado =
        (
          solicitud as unknown as {
            empleados?: { fecha_inicio?: Date | null; fecha_cese?: Date | null };
          }
        ).empleados ??
        (typeof tx.empleados?.findUnique === 'function'
          ? await tx.empleados.findUnique({
              where: { id: solicitud.empleado_id },
              select: { fecha_inicio: true, fecha_cese: true },
            })
          : null);

      validarFechaEntregaAprobacion(
        dto.fecha,
        obtenerFechaAprobacionSolicitud(solicitud)
      );
      validarPeriodoDescuento({
        periodoDescuento: dto.periodo_descuento,
        fechaEntrega: dto.fecha,
        empleado,
      });
      await verificarPlanillaAbierta(tx, solicitud.empleado_id, dto.periodo_descuento);

      return tx.adelanto_desembolso.create({
        data: {
          id: IdentityGenerator.generateId(),
          solicitud_id: solicitud.id,
          empleado_id: solicitud.empleado_id,
          monto: solicitud.monto,
          fecha: ServerTime.desdeFechaSimple(dto.fecha),
          periodo_descuento: dto.periodo_descuento,
          referencia: dto.referencia,
          usuario_id: actor.id,
        },
      });
    });
  }
}
