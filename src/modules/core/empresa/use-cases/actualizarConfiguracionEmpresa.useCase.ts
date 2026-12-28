import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import type { ActualizarConfiguracionEmpresaDto } from '../schemas/configuracion-empresa.schema';
import {
  ID_CONFIGURACION_EMPRESA,
  presentarConfiguracionEmpresa,
  type ConfiguracionEmpresaRespuesta,
} from '../helpers/configuracion-empresa.helper';

/**
 * Guarda la configuración de la empresa editada por ADMIN (PLA-M7).
 * Usa un registro único con id fijo para que futuras versiones puedan migrar a la tabla
 * multiempresa del SaaS sin cambiar el contrato.
 */
@Injectable()
export class ActualizarConfiguracionEmpresaUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Crea o actualiza la configuración de empresa.
   *
   * @param dto - Razón social, RUC, dirección, régimen laboral y cuenta de cargo validados.
   * @returns La configuración guardada.
   */
  async execute(
    dto: ActualizarConfiguracionEmpresaDto
  ): Promise<ConfiguracionEmpresaRespuesta> {
    const datos = {
      razon_social: dto.razon_social,
      ruc: dto.ruc,
      direccion: dto.direccion,
      regimen_laboral: dto.regimen_laboral,
      cuenta_cargo: dto.cuenta_cargo,
    };
    const fila = await this.prisma.configuracion_empresa.upsert({
      where: { id: ID_CONFIGURACION_EMPRESA },
      create: { id: ID_CONFIGURACION_EMPRESA, ...datos },
      update: datos,
    });
    return presentarConfiguracionEmpresa({
      id: fila.id,
      razon_social: fila.razon_social,
      ruc: fila.ruc,
      direccion: fila.direccion,
      regimen_laboral: fila.regimen_laboral,
      cuenta_cargo: fila.cuenta_cargo,
      origen: 'BASE_DATOS',
      actualizado_en: fila.updated_at,
    });
  }
}
