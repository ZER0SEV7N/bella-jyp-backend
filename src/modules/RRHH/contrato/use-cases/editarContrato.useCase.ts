//src/modules/RRHH/contrato/use-cases/editarContrato.useCase.ts
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import type { EditarContratoDto } from '@jyp/shared-contracts';
import { sanitizarFecha } from '@/common/utils/transformacion.util';
import {
  validarFechasSegunModalidad,
  validarModalidadContrato,
} from '../helpers/modalidad-contrato.helper';
import { validarRangoFechasContrato } from '../helpers/fechas-contrato.helper';
import { motivoEditarContrato } from '../helpers/acciones-contrato.helper';

/**
 * Caso de uso para editar un contrato en el módulo de RRHH.
 * Contiene la lógica de negocio para actualizar un contrato no eliminado y sin PDF firmado,
 * validando modalidad, coherencia de fechas y prohibiendo cambiar el estado por edición directa.
 */
@Injectable()
export class EditarContratoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta el caso de uso para editar un contrato.
   * Regla de negocio: No se permite cambiar el empleado_id ni el estado del contrato.
   * Regla de negocio: Solo se permite actualizar mientras el PDF del contrato no haya sido subido.
   * @param idContrato El ID del contrato a editar.
   * @param dto Los datos del contrato a actualizar.
   * @returns Una promesa que resuelve con el contrato actualizado.
   * @throws NotFoundException si el contrato no existe o ha sido eliminado.
   * @throws BadRequestException si se intenta cambiar el estado, si ya tiene un PDF adjunto o si las fechas no son coherentes.
   */
  async execute(idContrato: string, dto: EditarContratoDto) {
    //CON-F2: el estado se cambia con renovar o anular, nunca desde la edición directa.
    if (Object.prototype.hasOwnProperty.call(dto, 'estado')) {
      throw new BadRequestException({
        title: 'Estado no editable',
        detail:
          'El estado del contrato no puede modificarse desde la edición. Use renovar o anular.',
        campo: 'estado',
      });
    }

    //Validar la existencia del contrato antes de intentar actualizarlo
    const contrato = await this.prisma.contratos.findUnique({
      where: { id: idContrato, deleted_at: null },
    });

    if (!contrato)
      throw new NotFoundException(
        'El contrato especificado no existe o ha sido eliminado.'
      );
    const motivoEdicion = motivoEditarContrato(contrato);
    if (motivoEdicion) throw new BadRequestException(motivoEdicion);

    //Normalizar fechas de inicio y fin si se proporcionan
    const fechaInicio =
      dto.fecha_inicio !== undefined
        ? sanitizarFecha(dto.fecha_inicio)
        : undefined;
    if (dto.fecha_inicio !== undefined && !fechaInicio)
      throw new BadRequestException({
        title: 'Fecha de inicio inválida',
        detail: 'La fecha de inicio debe ser una fecha válida.',
        campo: 'fecha_inicio',
      });
    const fechaFin =
      dto.fecha_fin !== undefined ? sanitizarFecha(dto.fecha_fin) : undefined;
    const fechaInicioFinal =
      fechaInicio !== undefined ? fechaInicio : contrato.fecha_inicio;
    const fechaFinFinal =
      fechaFin !== undefined ? fechaFin : contrato.fecha_fin;

    // CON-M1 y CON-F2: validar modalidad, fecha de fin y rango resultantes del contrato
    const modalidadFinal = dto.tipo_modalidad ?? contrato.tipo_modalidad;
    if (modalidadFinal) {
      validarModalidadContrato(modalidadFinal);
      validarFechasSegunModalidad(modalidadFinal, fechaFinFinal);
    }
    validarRangoFechasContrato(
      modalidadFinal,
      fechaInicioFinal,
      fechaFinFinal
    );

    return await this.prisma.contratos.update({
      where: { id: idContrato },
      data: {
        tipo_modalidad: dto.tipo_modalidad ?? undefined,
        observacion:
          dto.observacion !== undefined ? dto.observacion?.trim() : undefined,
        ...(fechaInicio && { fecha_inicio: fechaInicio }),
        ...(fechaFin !== undefined && { fecha_fin: fechaFin }),
      },
    });
  }
}
