//src/modules/RRHH/contrato/use-cases/editarContrato.useCase.ts
import { BadRequestException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import type { EditarContratoDto } from '@jyp/shared-contracts';
import { sanitizarFecha } from '@/common/utils/transformacion.util';
import { validarFechasSegunModalidad, validarModalidadContrato } from '../helpers/modalidad-contrato.helper';

/**
 * Caso de uso para editar un contrato en el módulo de RRHH
 * Contiene la lógica de negocio para actualizar un contrato en la base de datos utilizando Prisma.
 * Se encarga de recibir el ID del contrato y los datos a actualizar, validar la existencia del contrato y realizar la actualización.
 * En caso de error, lanza una excepción interna del servidor con un mensaje descriptivo.
 */
@Injectable()
export class EditarContratoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta el caso de uso para editar un contrato
   * Regla de negocio: No se permite cambiar el empleado_id del contrato para evitar fraudes.
   * Regla de negocio: Solo se permite actualizar mientras el pdf del contrato no haya sido subido, es decir, si el campo url es null.
   * @param idContrato El ID del contrato a editar
   * @param dto Los datos del contrato a actualizar
   * @returns Una promesa que resuelve con el contrato actualizado
   * @throws NotFoundException si el contrato no existe o ha sido eliminado
   * @throws BadRequestException si el contrato ya tiene un documento físico adjunto (url no es null)
   * @throws InternalServerErrorException si ocurre un error al actualizar el contrato
   */
  async execute(idContrato: string, dto: EditarContratoDto) {
    //Validar la existencia del contrato antes de intentar actualizarlo
    const contrato = await this.prisma.contratos.findUnique({where: { id: idContrato, deleted_at: null }});

    //Regla de negocio: No se permite cambiar el empleado_id del contrato para evitar fraudes.
    if (!contrato) throw new NotFoundException('El contrato especificado no existe o ha sido eliminado.');
    if (contrato.url !== null) throw new BadRequestException('El contrato ya cuenta con un documento PDF firmado y sellado. No es editable.');

    //Normalizar fechas de inicio y fin si se proporcionan
    const fechaInicio = dto.fecha_inicio ? sanitizarFecha(dto.fecha_inicio) : undefined;
    const fechaFin = dto.fecha_fin !== undefined ? sanitizarFecha(dto.fecha_fin) : undefined;

    // CON-M1: validar la modalidad y la fecha de fin resultantes del contrato
    const modalidadFinal = dto.tipo_modalidad ?? contrato.tipo_modalidad;
    if (modalidadFinal) {
      validarModalidadContrato(modalidadFinal);
      validarFechasSegunModalidad(
        modalidadFinal,
        fechaFin !== undefined ? fechaFin : contrato.fecha_fin
      );
    }

    try {
      return await this.prisma.contratos.update({
        where: { id: idContrato },
        data: {
          tipo_modalidad: dto.tipo_modalidad ?? undefined,
          observacion: dto.observacion !== undefined ? dto.observacion?.trim() : undefined,
          ...(fechaInicio && { fecha_inicio: fechaInicio }),
          ...(fechaFin !== undefined && { fecha_fin: fechaFin }),
        },
      });
    } catch {
      throw new InternalServerErrorException('Error al actualizar los datos del contrato.');
    }
  }
}