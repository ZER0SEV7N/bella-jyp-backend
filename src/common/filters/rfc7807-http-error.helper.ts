//src/common/filters/rfc7807-http-error.helper.ts
//Traducción de HttpException a la estructura RFC 7807 (COM-F2 / COM-F3).
import { HttpException, HttpStatus } from '@nestjs/common';
import {
  mensajeDeError,
  traducirErrorNegocio,
} from '../errors/errores-negocio';

/**
 * Cuerpo RFC 7807 que el filtro envía al cliente.
 */
export interface RespuestaRfc7807 {
  status: number;
  title: string;
  detail: string;
  type: string;
  codigo?: string;
  errores?: Record<string, string[]>;
}

/**
 * Sanitiza el detalle de un error para no filtrar información técnica en los 5xx.
 * @param status Código HTTP.
 * @param detalle Mensaje a revisar.
 * @returns El detalle original en 4xx; un mensaje genérico si es técnico en 5xx.
 */
function sanitizarDetalle(status: number, detalle: string): string {
  if (status < 500) return detalle;

  if (
    /Invalid `.*prisma|PrismaClient|Unique constraint failed|Foreign key constraint|SELECT |INSERT INTO |UPDATE |DELETE FROM |relation "|column "|constraint "|ERROR:|RAISE EXCEPTION/i.test(
      detalle
    )
  ) {
    return 'Ocurrió un error interno al procesar la operación.';
  }
  return detalle;
}

/**
 * Extrae el mensaje interno de una HttpException para el log (nunca para la respuesta).
 * @param exception Excepción HTTP capturada.
 * @returns El detalle o mensaje original, sin sanitizar.
 */
export function mensajeInternoHttp(exception: HttpException): string {
  const respuesta = exception.getResponse();
  if (typeof respuesta === 'string') return respuesta;

  const datos = respuesta as { detail?: string; message?: string | string[] };
  const mensaje = datos.detail ?? datos.message ?? exception.message;
  return Array.isArray(mensaje) ? mensaje.join('; ') : mensaje;
}

/**
 * Respuesta fija para cualquier error 5xx (COM-F2).
 * @param status Código HTTP interno.
 * @returns Cuerpo RFC 7807 sin detalles internos.
 */
function respuestaInterna(status: number): RespuestaRfc7807 {
  return {
    status,
    title: 'Error Interno del Servidor',
    detail: 'Ocurrió un error inesperado en el servidor.',
    type: 'https://api.jyp.com/errors/internal-server-error',
  };
}

/** Estados de error de negocio que siempre exponen el mapa `errores` (COM-M1). */
const ESTADOS_CON_ERRORES = new Set([400, 409, 422]);

/**
 * Respuesta para una HttpException cuyo cuerpo es solo texto.
 * @param exception Excepción HTTP.
 * @param status Código HTTP.
 * @param respuesta Texto de la excepción.
 * @returns Cuerpo RFC 7807.
 */
function respuestaTexto(
  exception: HttpException,
  status: number,
  respuesta: string
): RespuestaRfc7807 {
  const detail = sanitizarDetalle(status, respuesta);
  return {
    status,
    title: exception.name,
    detail,
    type: `https://api.jyp.com/errors/${status}`,
    ...(ESTADOS_CON_ERRORES.has(status)
      ? { errores: { general: [detail] } }
      : {}),
  };
}

/**
 * Datos que puede traer el cuerpo de una HttpException preformateada.
 */
interface CuerpoHttpAuditoria {
  title?: string;
  detail?: string;
  message?: string | string[];
  type?: string;
  error?: string;
  codigo?: string;
  errores?: Record<string, string[]>;
  campo?: string;
}

/**
 * Une el detalle y el mensaje de un cuerpo HTTP en un solo texto.
 */
function textoDeCuerpo(
  datos: CuerpoHttpAuditoria,
  exception: HttpException,
  status: number
): string {
  const mensaje = datos.detail ?? datos.message ?? exception.message;
  const texto = Array.isArray(mensaje) ? mensaje.join('; ') : mensaje;
  return sanitizarDetalle(status, texto);
}

/**
 * Construye el mapa de errores por campo de los errores de negocio 400/409/422 (COM-M1).
 * Si la excepción no identifica un campo concreto, agrupa el detalle bajo `general`.
 */
function erroresDeCampo(
  datos: CuerpoHttpAuditoria,
  detail: string,
  status: number
): Record<string, string[]> | undefined {
  if (datos.errores) return datos.errores;
  if (datos.campo && status < 500) return { [datos.campo]: [detail] };
  if (ESTADOS_CON_ERRORES.has(status)) return { general: [detail] };
  return undefined;
}

/**
 * Respuesta para una HttpException con cuerpo estructurado.
 * @param exception Excepción HTTP.
 * @param status Código HTTP.
 * @param respuesta Cuerpo de la excepción.
 * @returns Cuerpo RFC 7807.
 */
function respuestaObjeto(
  exception: HttpException,
  status: number,
  respuesta: object
): RespuestaRfc7807 {
  const datos = respuesta as CuerpoHttpAuditoria;
  const detail = textoDeCuerpo(datos, exception, status);

  return {
    status,
    title: datos.title ?? datos.error ?? exception.name,
    detail,
    type: datos.type ?? `https://api.jyp.com/errors/${status}`,
    codigo: datos.codigo,
    errores: erroresDeCampo(datos, detail, status),
  };
}

/**
 * Describe una HttpException en RFC 7807.
 * Los 5xx responden título y detalle fijos para no filtrar el mensaje interno (COM-F2).
 * @param exception Excepción HTTP.
 * @returns Cuerpo RFC 7807.
 */
export function describirHttp(exception: HttpException): RespuestaRfc7807 {
  const status = exception.getStatus();
  if (status >= HttpStatus.INTERNAL_SERVER_ERROR)
    return respuestaInterna(status);

  const respuesta = exception.getResponse();
  return typeof respuesta === 'string'
    ? respuestaTexto(exception, status, respuesta)
    : respuestaObjeto(exception, status, respuesta);
}

/**
 * Comprueba si una excepción desconocida corresponde a un error de negocio de los triggers.
 * @param exception Excepción no reconocida.
 * @returns La HttpException traducida, o `null` si no es un error de negocio.
 */
export function traducirErrorDesconocido(
  exception: unknown
): HttpException | null {
  return traducirErrorNegocio(mensajeDeError(exception));
}
