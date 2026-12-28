//src/modules/RRHH/contrato/use-cases/subirContratoPdf.useCase.ts
import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { FileStorageUtil } from '@/common/utils/fileStorage.util';
import { motivoSubirPdfContrato } from '../helpers/acciones-contrato.helper';

/**
 * Caso de uso para subir un archivo PDF de contrato en el módulo de RRHH
 * Contiene la lógica de negocio para subir un archivo PDF a un almacenamiento externo y actualizar la base de datos con la ruta del archivo.
 * Se encarga de recibir el ID del contrato y el archivo PDF, validar su existencia y tipo, subirlo al almacenamiento y actualizar la base de datos.
 */

@Injectable()
export class SubirContratoPdfUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta el caso de uso para subir un archivo PDF de contrato
   * @param idContrato El ID del contrato al que se asociará el archivo PDF
   * @param fileData Los datos del archivo PDF a subir
   * @returns Una promesa que resuelve con la información del contrato actualizado
   * @throws NotFoundException si el contrato no existe o ya ha sido eliminado
   * @throws BadRequestException si el archivo no es un PDF válido
   */
  async execute(idContrato: string, fileData: any) {
    //Verificar que el contrato existe y no ha sido eliminado
    const contrato = await this.prisma.contratos.findUnique({
      where: { id: idContrato },
    });

    if (!contrato || contrato.deleted_at !== null)
      throw new NotFoundException('Contrato no encontrado o ha sido anulado.');

    //Si el contrato ya tiene un PDF asociado, lanzar un error
    const motivoSubida = motivoSubirPdfContrato(contrato);
    if (motivoSubida) throw new BadRequestException(motivoSubida);

    let fileUrl: string | undefined;
    try {
      //Guardar el archivo fisicamente usando Fastify Streams
      fileUrl = await FileStorageUtil.guardarArchivoMultipart(
        fileData,
        'contratos'
      );

      //CON-F4: la fecha de subida se guarda en un campo propio sin modificar la observación del usuario.
      const archivoSubidoAt = new Date();
      await this.prisma.contratos.update({
        where: { id: idContrato },
        data: {
          url: fileUrl,
          archivo_subido_at: archivoSubidoAt,
        },
      });

      return {
        message:
          'Documento subido y vinculado correctamente. El contrato ya no puede ser editado.',
        url: fileUrl,
        archivo_subido_at: archivoSubidoAt,
      };
    } catch (error) {
      //COM-F4: si la base rechaza el enlace, el PDF recién escrito no debe quedar huérfano.
      if (fileUrl)
        await FileStorageUtil.eliminarArchivo(fileUrl).catch(() => undefined);
      //COM-F3: el filtro global traduce errores conocidos de Prisma y HTTP.
      throw error;
    }
  }
}
