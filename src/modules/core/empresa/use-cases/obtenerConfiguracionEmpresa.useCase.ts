import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import {
  obtenerConfiguracionEmpresa,
  presentarConfiguracionEmpresa,
  type ConfiguracionEmpresaRespuesta,
} from '../helpers/configuracion-empresa.helper';

/**
 * Obtiene la configuración editable de la empresa para ADMIN y CONTADOR (PLA-M7).
 * Si aún no se guardó una configuración, devuelve el respaldo de variables de entorno.
 */
@Injectable()
export class ObtenerConfiguracionEmpresaUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resuelve la configuración de empresa vigente.
   *
   * @returns Razón social, RUC, dirección, régimen laboral, cuenta de cargo y origen del dato.
   */
  async execute(): Promise<ConfiguracionEmpresaRespuesta> {
    const configuracion = await obtenerConfiguracionEmpresa(this.prisma);
    return presentarConfiguracionEmpresa(configuracion);
  }
}
