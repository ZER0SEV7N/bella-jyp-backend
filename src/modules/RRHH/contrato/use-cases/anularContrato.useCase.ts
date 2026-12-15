//src/modules/RRHH/contrato/use-cases/anularContrato.useCase.ts
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { estado_contrato_enum } from '@prisma/client';
import {
  puedeTransicionarContrato,
  type EstadoContrato,
} from '../domain/transiciones-contrato';

/**
 * Caso de uso para anular un contrato en el módulo de RRHH.
 * Marca el contrato como ANULADO con baja lógica, exige que no tenga PDF firmado
 * y revierte el contrato origen a VIGENTE cuando se anula una prórroga.
 */
@Injectable()
export class AnularContratoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta el caso de uso para anular un contrato por su ID.
   * @param idContrato El ID del contrato a anular.
   * @returns Una promesa que resuelve con el contrato anulado.
   * @throws NotFoundException si el contrato no existe o ya ha sido anulado.
   * @throws BadRequestException si el contrato tiene PDF firmado o su estado no permite anulación.
   */
  async execute(idContrato: string) {
    const contrato = await this.prisma.contratos.findUnique({
      where: { id: idContrato },
    });

    if (contrato?.deleted_at !== null)
      throw new NotFoundException('Contrato no encontrado o ya anulado.');
    if (contrato.estado === estado_contrato_enum.ANULADO)
      throw new BadRequestException(
        'El contrato ya se encuentra en estado ANULADO.'
      );
    if (contrato.url != null && contrato.url !== '')
      throw new BadRequestException(
        'El contrato ya cuenta con un PDF firmado adjunto y no puede anularse.'
      );
    if (
      !puedeTransicionarContrato(
        contrato.estado as EstadoContrato,
        estado_contrato_enum.ANULADO
      )
    )
      throw new BadRequestException(
        `No se puede anular un contrato en estado ${contrato.estado}.`
      );

    return await this.prisma.$transaction(async (tx) => {
      const anulado = await tx.contratos.update({
        where: { id: idContrato },
        data: {
          estado: estado_contrato_enum.ANULADO,
          deleted_at: new Date(),
        },
      });

      //CON-F2: al anular una prórroga, el contrato origen vuelve a quedar VIGENTE.
      if (contrato.contrato_origen_id) {
        await tx.contratos.update({
          where: { id: contrato.contrato_origen_id },
          data: { estado: estado_contrato_enum.VIGENTE },
        });
      }

      return anulado;
    });
  }
}
