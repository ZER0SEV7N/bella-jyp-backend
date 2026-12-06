//src/modules/RRHH/organizacion/use-cases/derechohabiente/descargarSustento.useCase.ts
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaService } from '@/common/prisma/prisma.service';

//Carpeta donde FileStorageUtil almacena los sustentos de derechohabientes
const CARPETA_SUSTENTOS = 'derechohabientes';
const RUTA_SUSTENTOS = `/archivos/${CARPETA_SUSTENTOS}`;

//Tipos de contenido permitidos, los mismos formatos que acepta la subida de sustentos
const TIPOS_CONTENIDO: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/**
 * Datos del usuario autenticado necesarios para resolver el acceso al sustento.
 */
export interface UsuarioDescargaSustento {
  rol: string;
  empleado_id?: string;
}

/**
 * Datos necesarios para que el controlador transmita el archivo solicitado.
 */
export interface SustentoDescargable {
  rutaArchivo: string;
  nombreArchivo: string;
  tipoContenido: string;
}

/**
 * Caso de uso para descargar un sustento documental de un derechohabiente.
 * Replica el control de acceso de la descarga de contratos: valida la existencia y
 * pertenencia del registro y, si el rol es EMPLEADO, limita el acceso a sus propios
 * derechohabientes. También valida que la ruta almacenada no permita path traversal.
 */
@Injectable()
export class DescargarSustentoDerechohabienteUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resuelve el archivo físico del sustento solicitado.
   * @param idSustento UUID del registro en derechohabiente_documentos.
   * @param usuario Usuario autenticado (rol y empleado asociado).
   * @returns Ruta absoluta, nombre del archivo y tipo de contenido para la respuesta.
   * @throws ForbiddenException si un EMPLEADO no tiene colaborador asociado.
   * @throws NotFoundException si el sustento no existe, fue eliminado o no le pertenece.
   * @throws BadRequestException si la ruta almacenada es inválida o el archivo no existe en disco.
   */
  async execute(
    idSustento: string,
    usuario: UsuarioDescargaSustento
  ): Promise<SustentoDescargable> {
    if (usuario.rol === 'EMPLEADO' && !usuario.empleado_id)
      throw new ForbiddenException(
        'El usuario no tiene un colaborador asociado.'
      );

    const documento = await this.prisma.derechohabiente_documentos.findFirst({
      where: {
        id: idSustento,
        deleted_at: null,
        derechohabiente: {
          is: {
            deleted_at: null,
            ...(usuario.rol === 'EMPLEADO'
              ? { empleado_id: usuario.empleado_id }
              : {}),
          },
        },
      },
      select: { archivo_url: true },
    });

    if (!documento)
      throw new NotFoundException(
        'El sustento no existe o no pertenece al colaborador.'
      );

    //Evitar path traversal validando que la URL corresponda exactamente a la carpeta administrada
    const nombreArchivo = path.basename(documento.archivo_url);
    const tipoContenido =
      TIPOS_CONTENIDO[path.extname(nombreArchivo).toLowerCase()];

    if (
      !tipoContenido ||
      documento.archivo_url !== `${RUTA_SUSTENTOS}/${nombreArchivo}`
    )
      throw new BadRequestException('La ruta del sustento es inválida.');

    const rutaArchivo = path.join(
      process.cwd(),
      'archivos',
      CARPETA_SUSTENTOS,
      nombreArchivo
    );

    if (!fs.existsSync(rutaArchivo))
      throw new BadRequestException('El archivo solicitado no existe.');

    return { rutaArchivo, nombreArchivo, tipoContenido };
  }
}
