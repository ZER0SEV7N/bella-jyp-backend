//src/modules/asistencia/use-cases/asistencias/descargarEvidenciaMarcacion.useCase.ts
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaService } from '@/common/prisma/prisma.service';

//Carpeta donde FileStorageUtil almacena las evidencias de marcaciones manuales (ASI-M8)
const CARPETA_EVIDENCIAS = 'marcaciones';
const RUTA_EVIDENCIAS = `/archivos/${CARPETA_EVIDENCIAS}`;

//Tipos de contenido admitidos; coinciden con EXTENSIONES_EVIDENCIA de FileStorageUtil
const TIPOS_CONTENIDO: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

/**
 * Datos necesarios para que el controlador transmita la evidencia solicitada.
 */
export interface EvidenciaDescargable {
  rutaArchivo: string;
  nombreArchivo: string;
  nombreOriginal: string | null;
  tipoContenido: string;
}

/**
 * Caso de uso para descargar o visualizar la evidencia de una marcación manual.
 * Replica el patrón de la descarga de sustentos: valida la ruta almacenada contra la
 * carpeta administrada para impedir path traversal y comprueba que el archivo exista.
 */
@Injectable()
export class DescargarEvidenciaMarcacionUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resuelve el archivo físico de la evidencia de una marcación.
   * @param idMarcacion UUID de la marcación en `asistencia_marcacion`.
   * @returns Ruta absoluta, nombre físico, nombre original y tipo de contenido.
   * @throws NotFoundException si la marcación no existe o no tiene evidencia adjunta.
   * @throws BadRequestException si la ruta almacenada es inválida o el archivo no existe en disco.
   */
  async execute(idMarcacion: string): Promise<EvidenciaDescargable> {
    const marcacion = await this.prisma.asistencia_marcacion.findUnique({
      where: { id: idMarcacion },
      select: { evidencia_url: true, evidencia_nombre: true },
    });

    if (!marcacion?.evidencia_url)
      throw new NotFoundException(
        'La marcación no tiene una evidencia adjunta.'
      );

    //Evitar path traversal: la URL debe apuntar exactamente a la carpeta administrada.
    const nombreArchivo = path.basename(marcacion.evidencia_url);
    const tipoContenido =
      TIPOS_CONTENIDO[path.extname(nombreArchivo).toLowerCase()];

    if (
      !tipoContenido ||
      marcacion.evidencia_url !== `${RUTA_EVIDENCIAS}/${nombreArchivo}`
    )
      throw new BadRequestException('La ruta de la evidencia es inválida.');

    const rutaArchivo = path.join(
      process.cwd(),
      'archivos',
      CARPETA_EVIDENCIAS,
      nombreArchivo
    );

    if (!fs.existsSync(rutaArchivo))
      throw new BadRequestException('El archivo solicitado no existe.');

    return {
      rutaArchivo,
      nombreArchivo,
      nombreOriginal: marcacion.evidencia_nombre,
      tipoContenido,
    };
  }
}
