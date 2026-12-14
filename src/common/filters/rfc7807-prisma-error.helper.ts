//src/common/filters/rfc7807-prisma-error.helper.ts
//Traducción de errores conocidos de Prisma a la estructura RFC 7807 (COM-F3).
import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { LoggerService } from '@nestjs/common';
import { traducirErrorNegocio } from '../errors/errores-negocio';
import {
  describirHttp,
  type RespuestaRfc7807,
} from './rfc7807-http-error.helper';

/**
 * Códigos de Prisma que el filtro sabe traducir.
 */
const CODIGOS_PRISMA_TRADUCIDOS = new Set([
  'P2002',
  'P2003',
  'P2010',
  'P2021',
  'P2023',
  'P2024',
  'P2025',
]);

/**
 * Indica si un código de Prisma tiene traducción de negocio (COM-F3).
 */
export function esCodigoPrismaTraducido(code: string): boolean {
  return CODIGOS_PRISMA_TRADUCIDOS.has(code);
}

/**
 * Respuestas fijas de los códigos de Prisma sin tratamiento adicional.
 */
const RESPUESTAS_PRISMA: Record<string, RespuestaRfc7807> = {
  P2025: {
    status: HttpStatus.NOT_FOUND,
    title: 'Recurso no encontrado',
    detail: 'El recurso ya no existe o cambió durante la operación.',
    type: `https://api.jyp.com/errors/${HttpStatus.NOT_FOUND}`,
  },
  P2023: {
    status: HttpStatus.BAD_REQUEST,
    title: 'Valor inválido',
    detail: 'Uno de los valores enviados no tiene un formato válido.',
    type: `https://api.jyp.com/errors/${HttpStatus.BAD_REQUEST}`,
  },
  P2024: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    title: 'Servicio temporalmente no disponible',
    detail: 'La base de datos está saturada. Reintente en unos segundos.',
    type: `https://api.jyp.com/errors/${HttpStatus.SERVICE_UNAVAILABLE}`,
  },
  P2003: {
    status: HttpStatus.CONFLICT,
    title: 'Conflicto de datos',
    detail:
      'La operación referencia datos inexistentes o todavía relacionados.',
    type: `https://api.jyp.com/errors/${HttpStatus.CONFLICT}`,
  },
};

/**
 * Lee los campos únicos reportados por Prisma en un P2002.
 */
function camposUnicos(target: unknown): string[] {
  if (Array.isArray(target)) return target.map(String);
  return typeof target === 'string' ? [target] : [];
}

/**
 * Describe una violación de restricción única (P2002).
 */
function errorP2002(
  exception: Prisma.PrismaClientKnownRequestError
): RespuestaRfc7807 {
  const campos = camposUnicos(exception.meta?.target);
  const errores =
    campos.length > 0
      ? Object.fromEntries(
          campos.map((campo) => [
            campo,
            ['Ya existe un registro con este valor.'],
          ])
        )
      : undefined;

  return {
    status: HttpStatus.CONFLICT,
    title: 'Conflicto de datos',
    detail: 'Ya existe un registro con estos datos únicos.',
    type: `https://api.jyp.com/errors/${HttpStatus.CONFLICT}`,
    errores,
  };
}

/**
 * Describe una tabla ausente (P2021) registrando el nombre solo en el log.
 */
function errorP2021(
  exception: Prisma.PrismaClientKnownRequestError,
  logger: LoggerService
): RespuestaRfc7807 {
  const tabla = exception.meta?.table;
  logger.error(
    `Tabla ausente en la base de datos: ${typeof tabla === 'string' ? tabla : 'desconocida'}`
  );

  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    title: 'Base de datos desactualizada',
    detail:
      'La base de datos no tiene el esquema esperado. Contacte al administrador del sistema.',
    type: `https://api.jyp.com/errors/${HttpStatus.INTERNAL_SERVER_ERROR}`,
  };
}

/**
 * Describe una consulta cruda fallida (P2010), incluidos los triggers de negocio.
 */
function errorP2010(
  exception: Prisma.PrismaClientKnownRequestError
): RespuestaRfc7807 {
  const mensaje =
    typeof exception.meta?.message === 'string'
      ? exception.meta.message
      : exception.message;
  const errorNegocio = traducirErrorNegocio(mensaje);

  if (errorNegocio) return describirHttp(errorNegocio);

  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    title: 'Operación rechazada por la base de datos',
    detail:
      'La base de datos rechazó la operación. Contacte al administrador del sistema.',
    type: `https://api.jyp.com/errors/${HttpStatus.INTERNAL_SERVER_ERROR}`,
  };
}

/**
 * Tabla declarativa de los códigos que requieren una función propia.
 */
const ERRORES_PRISMA_ESPECIALES: Record<
  string,
  (
    exception: Prisma.PrismaClientKnownRequestError,
    logger: LoggerService
  ) => RespuestaRfc7807
> = {
  P2002: errorP2002,
  P2010: (exception) => errorP2010(exception),
  P2021: errorP2021,
};

/**
 * Describe un error conocido de Prisma en RFC 7807.
 * @param exception Error de Prisma con código traducido.
 * @param logger Logger interno para diagnósticos que no se envían al cliente.
 * @returns Cuerpo RFC 7807.
 */
export function describirErrorPrisma(
  exception: Prisma.PrismaClientKnownRequestError,
  logger: LoggerService
): RespuestaRfc7807 {
  const especial = ERRORES_PRISMA_ESPECIALES[exception.code];
  if (especial) return especial(exception, logger);
  return RESPUESTAS_PRISMA[exception.code] ?? RESPUESTAS_PRISMA.P2003;
}
