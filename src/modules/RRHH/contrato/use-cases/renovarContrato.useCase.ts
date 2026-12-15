//src/modules/RRHH/contrato/use-cases/renovarContrato.useCase.ts
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { IdentityGenerator } from '@/common/utils/uuid.util';
import type { RenovarContratoDto } from '@jyp/shared-contracts';
import { sanitizarFecha } from '@/common/utils/transformacion.util';
import { estado_contrato_enum } from '@prisma/client';
import {
  validarFechasSegunModalidad,
  validarModalidadContrato,
} from '../helpers/modalidad-contrato.helper';
import {
  compararFechasContrato,
  validarRangoFechasContrato,
} from '../helpers/fechas-contrato.helper';
import {
  puedeTransicionarContrato,
  type EstadoContrato,
} from '../domain/transiciones-contrato';

/**
 * Caso de uso para renovar un contrato en el módulo de RRHH.
 * Crea una prórroga enlazada al contrato anterior y marca el original como RENOVADO,
 * únicamente si el contrato está VIGENTE y la prórroga no se solapa con su vigencia.
 */
@Injectable()
export class RenovarContratoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Crea un nuevo contrato como renovación del contrato existente.
   * Regla de negocio: No se permite renovar un contrato si el empleado asociado está cesado,
   * si el contrato no está VIGENTE o si la nueva fecha de inicio no es posterior al fin anterior.
   * @param idViejoContrato El ID del contrato que se va a renovar.
   * @param dto Los datos del nuevo contrato a crear.
   * @returns Una promesa que resuelve con el nuevo contrato creado.
   * @throws NotFoundException si el contrato a renovar no existe o ha sido eliminado.
   * @throws BadRequestException si el contrato no es renovable o las fechas se superponen.
   */
  async execute(idViejoContrato: string, dto: RenovarContratoDto) {
    //Buscar el contrato existente para validar su existencia y obtener el empleado asociado
    const contratoViejo = await this.prisma.contratos.findUnique({
      where: { id: idViejoContrato, deleted_at: null },
      include: { empleados: { select: { id: true, activo: true } } },
    });

    if (!contratoViejo)
      throw new NotFoundException(
        'El contrato previo a renovar no existe o ha sido eliminado.'
      );
    if (!contratoViejo.empleados?.activo)
      throw new BadRequestException(
        'No se puede prorrogar un contrato para un colaborador inactivo o cesado.'
      );
    if (contratoViejo.estado === estado_contrato_enum.RENOVADO)
      throw new BadRequestException(
        'Este contrato ya fue renovado previamente por otra adenda.'
      );
    if (
      !puedeTransicionarContrato(
        contratoViejo.estado as EstadoContrato,
        estado_contrato_enum.RENOVADO
      )
    )
      throw new BadRequestException(
        `No se puede renovar un contrato en estado ${contratoViejo.estado}.`
      );

    //Normalizar fechas de inicio y fin del nuevo contrato
    const nuevaFechaInicio = sanitizarFecha(dto.fecha_inicio);
    const nuevaFechaFin = sanitizarFecha(dto.fecha_fin);

    if (!nuevaFechaInicio)
      throw new BadRequestException('La nueva fecha de inicio es obligatoria.');
    if (!contratoViejo.fecha_fin)
      throw new BadRequestException(
        'No se puede renovar un contrato sin fecha de fin; anúlelo o registre uno nuevo.'
      );
    if (
      compararFechasContrato(nuevaFechaInicio, contratoViejo.fecha_fin) <= 0
    )
      throw new BadRequestException(
        'La fecha de inicio de la prórroga debe ser posterior a la fecha de fin del contrato anterior.'
      );
    validarRangoFechasContrato(
      dto.tipo_modalidad || contratoViejo.tipo_modalidad,
      nuevaFechaInicio,
      nuevaFechaFin
    );

    // CON-M1: se conserva la modalidad anterior salvo que el cliente envíe una del catálogo
    const tipoModalidad = dto.tipo_modalidad || contratoViejo.tipo_modalidad;
    validarModalidadContrato(tipoModalidad);
    validarFechasSegunModalidad(tipoModalidad, nuevaFechaFin);

    return await this.prisma.$transaction(async (tx) => {
      //Cerrar el contrato anterior como RENOVADO
      await tx.contratos.update({
        where: { id: idViejoContrato },
        data: { estado: estado_contrato_enum.RENOVADO },
      });

      //Crear la prórroga enlazada genealógicamente
      return await tx.contratos.create({
        data: {
          id: IdentityGenerator.generateId(),
          empleado_id: contratoViejo.empleado_id,
          estado: estado_contrato_enum.VIGENTE,
          tipo_modalidad: tipoModalidad,
          fecha_inicio: nuevaFechaInicio,
          fecha_fin: nuevaFechaFin ?? null,
          observacion:
            dto.observacion?.trim() ??
            `Prórroga del contrato anterior (${contratoViejo.id})`,
          url: null,
          contrato_origen_id: idViejoContrato,
        },
      });
    });
  }
}
