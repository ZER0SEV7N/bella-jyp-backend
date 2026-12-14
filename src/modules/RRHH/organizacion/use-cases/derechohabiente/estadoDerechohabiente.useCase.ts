//src/modules/RRHH/organizacion/use-cases/derechohabiente/estadoDerechohabiente.useCase.ts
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

/**
 * Caso de uso para cambiar el estado de un derechohabiente, permitiendo su desactivación.
 * Este caso de uso valida la existencia del derechohabiente y su estado actual antes de proceder a la desactivación.
 * La desactivación implica marcar el derechohabiente como inactivo y registrar la fecha de eliminación.
 */
@Injectable()
export class EstadoDerechohabienteUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Metodo principal para ejecutar el caso de uso de desactivación de un derechohabiente.
   * @param id - ID del derechohabiente a desactivar.
   * @returns - El derechohabiente desactivado con su estado actualizado.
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

    return await this.prisma.derechohabientes.update({
      where: { id },
      data: { activo: false, deleted_at: new Date() },
    });
  }

  /**
   * Metodo para reactivar un derechohabiente previamente desactivado.
   * Aplica las mismas validaciones que el registro inicial: titular activo,
   * documento no duplicado y edad coherente con el vínculo familiar.
   * @param id - ID del derechohabiente a reactivar.
   * @returns - El derechohabiente reactivado con su estado actualizado.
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

    if (familiar.activo && familiar.deleted_at === null)
      throw new BadRequestException({
        title: 'Derechohabiente ya activo',
        detail: 'El familiar ya se encuentra activo en el sistema.',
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

    return await this.prisma.derechohabientes.update({
      where: { id },
      data: { activo: true, deleted_at: null },
    });
  }
}
