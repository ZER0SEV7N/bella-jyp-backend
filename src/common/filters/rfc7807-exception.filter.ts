//src/common/filters/rfc7807-exception.filter.ts
//Filtro para manejar las excepciones y formatearlas según el estándar RFC 7807
import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { FastifyReply, FastifyRequest } from 'fastify';
import {
  describirHttp,
  mensajeInternoHttp,
  traducirErrorDesconocido,
  type RespuestaRfc7807,
} from './rfc7807-http-error.helper';
import {
  describirErrorPrisma,
  esCodigoPrismaTraducido,
} from './rfc7807-prisma-error.helper';

/**
 * Filtro que maneja las excepciones y las formatea según el estándar RFC 7807.
 * Captura todas las excepciones de la aplicación, traduce errores conocidos de Prisma y
 * registra internamente todo lo que sea 5xx (COM-F2 / COM-F3).
 */
@Catch()
export class Rfc7807ExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(Rfc7807ExceptionFilter.name);

  /**
   * Maneja la excepción capturada y envía una respuesta formateada según RFC 7807.
   * @param exception - La excepción capturada que puede ser de cualquier tipo.
   * @param host - El contexto de ejecución que contiene la solicitud y la respuesta.
   */
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<FastifyReply>();
    const req = ctx.getRequest<FastifyRequest>();

    //Respuesta por defecto: cualquier error desconocido sale como 500 genérico.
    let respuesta: RespuestaRfc7807 = {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      title: 'Error Interno del Servidor',
      detail: 'Ocurrió un error inesperado en el servidor.',
      type: 'https://api.jyp.com/errors/internal-server-error',
    };

    if (exception instanceof HttpException) {
      respuesta = describirHttp(exception);

      //El mensaje interno queda solo en el log; al cliente se le responde el detalle fijo (COM-F2).
      if (respuesta.status >= HttpStatus.INTERNAL_SERVER_ERROR)
        this.logger.error(
          `[${req.method} ${req.url}] HttpException ${respuesta.status}: ${mensajeInternoHttp(exception)}`,
          exception.stack
        );
    } else if (
      exception instanceof Prisma.PrismaClientKnownRequestError &&
      esCodigoPrismaTraducido(exception.code)
    ) {
      respuesta = describirErrorPrisma(exception, this.logger);

      //Los errores de Prisma que no son de negocio se registran para diagnóstico (nunca se envían).
      if (respuesta.status >= HttpStatus.INTERNAL_SERVER_ERROR)
        this.logger.error(
          `[${req.method} ${req.url}] Prisma ${exception.code}: ${exception.message}`,
          exception.stack
        );
    } else {
      const errorNegocio = traducirErrorDesconocido(exception);

      if (errorNegocio) {
        respuesta = describirHttp(errorNegocio);
        this.logger.warn(
          `[${req.method} ${req.url}] Error de negocio ${respuesta.status}: ${respuesta.detail}`
        );
      } else {
        this.logger.error(
          `[${req.method} ${req.url}] Error no manejado:`,
          exception instanceof Error
            ? exception.stack
            : JSON.stringify(exception)
        );
      }
    }

    res.status(respuesta.status).send({
      type: respuesta.type,
      title: respuesta.title,
      status: respuesta.status,
      detail: respuesta.detail,
      instance: req.url,
      ...(respuesta.codigo !== undefined ? { codigo: respuesta.codigo } : {}),
      ...(respuesta.errores !== undefined
        ? { errores: respuesta.errores }
        : {}),
      timestamp: new Date().toISOString(),
    });
  }
}
