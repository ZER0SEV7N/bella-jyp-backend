import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import {
  validarEmpleadoTitular,
  validarDocumentoDerechohabiente,
  validarEdadSegunVinculo,
} from './helper/validarDerechoHabiente.helper';
import { recalcularAsignacionFamiliar } from './helper/asignacion-familiar.helper';
import { motivoReactivarDerechohabiente } from './helper/acciones-derechohabiente.helper';

/**
 * Caso de uso para cambiar el estado de un derechohabiente, permitiendo su desactivación
 * y reactivación. Cada cambio recalcula `asig_familiar` del titular en la misma transacción (DH-F4).
 */
@Injectable()
export class EstadoDerechohabienteUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Metodo principal para ejecutar el caso de uso de desactivación de un derechohabiente.
   * @param id - ID del derechohabiente a desactivar.
   * @returns - El derechohabiente desactivado con su estado actualizado y `asig_familiar` del titular.
   * @throws NotFoundException si el derechohabiente no existe o ya está inactivo.
   */
  async desactivar(id: string) {
    const familiar = await this.prisma.derechohabientes.findUnique({
      where: { id, deleted_at: null },
    });

    if (!familiar || !familiar.activo)
      throw new NotFoundException({
        title: 'Derechohabiente no encontrado',
        detail: 'El derechohabiente no existe o ya ha sido dado de baja.',
      });

    return await this.prisma.$transaction(async (tx) => {
      const desactivado = await tx.derechohabientes.update({
        where: { id },
        data: { activo: false, deleted_at: new Date() },
      });
      const asigFamiliar = await recalcularAsignacionFamiliar(
        tx,
        familiar.empleado_id
      );
      return { ...desactivado, asig_familiar: asigFamiliar };
    });
  }

  /**
   * Metodo para reactivar un derechohabiente previamente desactivado.
   * Aplica las mismas validaciones que el registro inicial: titular activo,
   * documento no duplicado y edad coherente con el vínculo familiar; luego recalcula
   * `asig_familiar` del titular dentro de la misma transacción.
   * @param id - ID del derechohabiente a reactivar.
   * @returns - El derechohabiente reactivado con su estado actualizado y `asig_familiar` del titular.
   * @throws NotFoundException si el derechohabiente no existe o el titular está cesado.
   * @throws BadRequestException si el derechohabiente ya está activo o la edad no es válida.
   * @throws ConflictException si otro derechohabiente activo ya tiene el mismo documento.
   */
  async reactivar(id: string) {
    const familiar = await this.prisma.derechohabientes.findUnique({
      where: { id },
      select: {
        id: true,
        empleado_id: true,
        nro_documento: true,
        vinculo: true,
        fecha_nacimiento: true,
        activo: true,
        deleted_at: true,
      },
    });

    if (!familiar)
      throw new NotFoundException({
        title: 'Derechohabiente no encontrado',
        detail: 'El registro especificado no existe.',
      });

    const motivoReactivacion = motivoReactivarDerechohabiente({
      activo: familiar.activo && familiar.deleted_at === null,
      titular_activo: true,
    });
    if (motivoReactivacion)
      throw new BadRequestException({
        title: 'Derechohabiente ya activo',
        detail: motivoReactivacion,
      });

    //Mismas validaciones de negocio que el registro inicial
    await validarEmpleadoTitular(this.prisma, familiar.empleado_id);
    await validarDocumentoDerechohabiente(
      this.prisma,
      familiar.empleado_id,
      familiar.nro_documento,
      familiar.id
    );
    validarEdadSegunVinculo(familiar.vinculo, familiar.fecha_nacimiento);

    return await this.prisma.$transaction(async (tx) => {
      const reactivado = await tx.derechohabientes.update({
        where: { id },
        data: { activo: true, deleted_at: null },
      });
      const asigFamiliar = await recalcularAsignacionFamiliar(
        tx,
        familiar.empleado_id
      );
      return { ...reactivado, asig_familiar: asigFamiliar };
    });
  }
}
