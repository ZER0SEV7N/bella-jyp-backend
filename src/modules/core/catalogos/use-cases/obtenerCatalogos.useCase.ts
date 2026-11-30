//src/modules/core/catalogos/use-cases/obtenerCatalogos.useCase.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { MODALIDADES_CONTRATO } from '@/common/constants/modalidades-contrato.constant';

/**
 * Se reexporta el catálogo para conservar los consumidores existentes del módulo de catálogos.
 * La definición vive en `common/constants` para que contratos también la use al validar (CON-M1).
 */
export { MODALIDADES_CONTRATO };

/**
 * Caso de uso para exponer los catálogos base que el frontend hoy hardcodea (COM-M1).
 * Solo lectura; sin escritura ni reglas de negocio.
 */
@Injectable()
export class ObtenerCatalogosUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /** Tipos de documento de identidad (DNI, CE, PASAPORTE…). */
  async listarTiposDocumento() {
    return this.prisma.tipo_documento.findMany({
      orderBy: { tipo_documento: 'asc' },
      select: { id: true, tipo_documento: true },
    });
  }

  /** Regímenes pensionarios (ONP, SPP/AFP). */
  async listarRegimenesPension() {
    return this.prisma.regimen_pension.findMany({
      orderBy: { nombre: 'asc' },
      select: { id: true, nombre: true },
    });
  }

  /** Modalidades legales de contrato (catálogo estático). */
  async listarModalidadesContrato() {
    return MODALIDADES_CONTRATO;
  }
}
