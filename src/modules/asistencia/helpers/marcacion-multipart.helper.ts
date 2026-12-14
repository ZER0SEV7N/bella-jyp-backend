//src/modules/asistencia/helpers/marcacion-multipart.helper.ts
import {
  BadRequestException,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import {
  EXTENSIONES_EVIDENCIA,
  FileStorageUtil,
  MAX_ARCHIVO_BYTES,
  MENSAJE_TIPO_EVIDENCIA,
} from '@/common/utils/fileStorage.util';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import {
  marcarAsistenciaSchema,
  type MarcarAsistenciaDto,
} from '@jyp/shared-contracts';

const logger = new Logger('MarcacionMultipart');

/**
 * Nombre del campo multipart que transporta la evidencia de la marcación manual.
 */
export const CAMPO_EVIDENCIA = 'evidencia';

/**
 * Campos de texto admitidos en el formulario; el resto se rechaza para detectar errores del cliente.
 */
const CAMPOS_MARCACION = new Set([
  'nro_documento',
  'fecha_hora',
  'motivo',
  'tipo_marcacion',
]);

interface ParteArchivoMarcacion {
  fieldname: string;
  filename?: string;
  file: { resume: () => void };
}

interface ParteCampoMarcacion {
  fieldname: string;
  value: unknown;
  valueTruncated?: boolean;
  fieldnameTruncated?: boolean;
}

function archivoMarcacionInvalido(
  parte: ParteArchivoMarcacion,
  evidencia?: EvidenciaMarcacionAdjunta
): boolean {
  return (
    parte.fieldname !== CAMPO_EVIDENCIA ||
    Boolean(evidencia) ||
    !parte.filename ||
    parte.filename.length > 150
  );
}

function registrarCampoMarcacion(
  parte: ParteCampoMarcacion,
  campos: Record<string, unknown>,
  recibidos: Set<string>
): void {
  if (parte.valueTruncated || parte.fieldnameTruncated)
    throw new BadRequestException(
      'Un campo del formulario excede la longitud permitida.'
    );

  if (!CAMPOS_MARCACION.has(parte.fieldname))
    throw new BadRequestException(
      `El campo '${parte.fieldname}' no forma parte del contrato de marcación.`
    );

  if (recibidos.has(parte.fieldname))
    throw new BadRequestException(
      `El campo '${parte.fieldname}' está duplicado.`
    );

  recibidos.add(parte.fieldname);
  campos[parte.fieldname] = parte.value;
}

function traducirErrorMultipart(error: unknown): void {
  if (!error || typeof error !== 'object' || !('code' in error)) return;

  if (error.code === 'FST_REQ_FILE_TOO_LARGE')
    throw new PayloadTooLargeException('El archivo no puede superar los 5 MB.');

  if (
    typeof error.code === 'string' &&
    ['FST_FILES_LIMIT', 'FST_FIELDS_LIMIT', 'FST_PARTS_LIMIT'].includes(
      error.code
    )
  )
    throw new BadRequestException(
      'El formulario excede los límites permitidos de archivos o campos.'
    );
}

/**
 * Evidencia ya almacenada por `FileStorageUtil`. La URL se conserva para poder limpiarla
 * si la escritura en la base de datos falla (COM-F4).
 */
export interface EvidenciaMarcacionAdjunta {
  url: string;
  nombreOriginal: string;
}

/**
 * Elimina una evidencia huérfana sin propagar el error de limpieza.
 * @param url Ruta relativa devuelta por `FileStorageUtil`.
 */
export async function limpiarEvidenciaMarcacion(url?: string): Promise<void> {
  if (!url) return;
  await FileStorageUtil.eliminarArchivo(url).catch((error: unknown) =>
    logger.warn(
      'No se pudo eliminar la evidencia de una marcación fallida.',
      error
    )
  );
}

/**
 * Lee un formulario `multipart/form-data` con los datos de la marcación manual y una
 * evidencia opcional (imagen JPG/PNG/WEBP o PDF de hasta 5 MB).
 *
 * La evidencia se guarda antes de validar el contrato; si la validación o el guardado
 * fallan, se elimina el archivo ya escrito para no dejar huérfanos.
 *
 * @param req Solicitud Fastify que ya fue verificada como multipart.
 * @returns DTO validado y, si se envió, la evidencia almacenada.
 * @throws BadRequestException si el formulario trae campos inválidos, duplicados o desconocidos.
 * @throws PayloadTooLargeException si el archivo supera los 5 MB.
 */
export async function leerMarcacionMultipart(req: FastifyRequest): Promise<{
  dto: MarcarAsistenciaDto;
  evidencia?: EvidenciaMarcacionAdjunta;
}> {
  const campos: Record<string, unknown> = Object.create(null);
  const recibidos = new Set<string>();
  let evidencia: EvidenciaMarcacionAdjunta | undefined;

  try {
    const partes = req.parts({
      limits: {
        fileSize: MAX_ARCHIVO_BYTES,
        files: 1,
        fields: 8,
        parts: 9,
        fieldSize: 8192,
        fieldNameSize: 100,
      },
    });

    for await (const parte of partes) {
      if (parte.type === 'file') {
        if (archivoMarcacionInvalido(parte, evidencia)) {
          parte.file.resume();
          throw new BadRequestException(
            `Debe adjuntar una única evidencia en el campo '${CAMPO_EVIDENCIA}', con nombre de hasta 150 caracteres.`
          );
        }

        const url = await FileStorageUtil.guardarArchivoMultipart(
          parte,
          'marcaciones',
          {
            tiposPermitidos: EXTENSIONES_EVIDENCIA,
            mensajeTipoInvalido: MENSAJE_TIPO_EVIDENCIA,
          }
        );
        evidencia = { url, nombreOriginal: parte.filename };
        continue;
      }

      registrarCampoMarcacion(parte, campos, recibidos);
    }

    const dto = new ZodValidationPipe(marcarAsistenciaSchema).transform(
      campos,
      {
        type: 'body',
      }
    ) as MarcarAsistenciaDto;

    return { dto, evidencia };
  } catch (error) {
    await limpiarEvidenciaMarcacion(evidencia?.url);
    traducirErrorMultipart(error);
    throw error;
  }
}
