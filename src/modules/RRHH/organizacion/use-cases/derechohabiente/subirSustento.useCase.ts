//src/modules/RRHH/organizacion/use-cases/derechohabiente/subirSustento.useCase.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { FileStorageUtil } from '@/common/utils/fileStorage.util';
import { IdentityGenerator } from '@/common/utils/uuid.util';
import { sanitizarFecha } from '@/common/utils/transformacion.util';
import type { SubirSustentoDerechohabienteDto } from '@jyp/shared-contracts';

/**
 * Caso de uso para subir un sustento documental asociado a un derechohabiente.
 * Este caso de uso valida la existencia del derechohabiente,
 * asegura que el archivo proporcionado cumpla con los requisitos de formato y tamaño,
 * almacena el archivo y registra el nuevo sustento como vigente.
 * Dentro de la misma transacción marca como no vigente el sustento previo activo del mismo tipo.
 */
@Injectable()
export class SubirSustentoDerechohabienteUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Metodo principal para ejecutar el caso de uso de subida de sustento documental.
   * @param dto Objeto de transferencia de datos que contiene la información del derechohabiente y el tipo de sustento a subir.
   * @param fileData Datos del archivo a subir, incluyendo nombre, tipo MIME y contenido binario.
   * @throws NotFoundException si el derechohabiente no existe.
   * @throws BadRequestException si el archivo no cumple con los requisitos de formato o tamaño.
   */
  async execute(dto: SubirSustentoDerechohabienteDto, fileData: any) {
    const derechoHabiente = await this.prisma.derechohabientes.findUnique({
      where: { id: dto.derechohabiente_id, deleted_at: null },
    });

    if (!derechoHabiente)
      throw new NotFoundException({
        title: 'Derechohabiente no encontrado',
        detail: 'El familiar especificado no existe o ha sido dado de baja.',
      });

    let archivoUrl: string | undefined;
    try {
      //Almacenamiento local mediante streaming (PDF / DOCX hasta 5MB)
      archivoUrl = await FileStorageUtil.guardarArchivoMultipart(
        fileData,
        'derechohabientes'
      );

      const nombreOriginal = fileData.filename
        ? String(fileData.filename).slice(0, 150)
        : 'documento_sustento.pdf';

      //DH-F1: dar de baja el sustento previo del mismo tipo y registrar el nuevo en una sola transacción.
      return await this.prisma.$transaction(async (tx) => {
        await tx.derechohabiente_documentos.updateMany({
          where: {
            derechohabiente_id: dto.derechohabiente_id,
            tipo_documento: dto.tipo_documento,
            vigente: true,
            deleted_at: null,
          },
          data: { vigente: false },
        });

        return await tx.derechohabiente_documentos.create({
          data: {
            id: IdentityGenerator.generateId(),
            derechohabiente_id: dto.derechohabiente_id,
            tipo_documento: dto.tipo_documento,
            nombre_archivo: nombreOriginal,
            archivo_url: archivoUrl,
            fecha_emision: sanitizarFecha(dto.fecha_emision),
            fecha_vencimiento: sanitizarFecha(dto.fecha_vencimiento),
            vigente: true,
          },
        });
      });
    } catch (error) {
      //COM-F4: si falla la escritura en la base, el sustento recién guardado se elimina.
      if (archivoUrl)
        await FileStorageUtil.eliminarArchivo(archivoUrl).catch(
          () => undefined
        );
      //COM-F3: el filtro global traduce errores conocidos de Prisma y HTTP.
      throw error;
    }
  }
}
