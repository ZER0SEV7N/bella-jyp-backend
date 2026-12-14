import { HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  describirErrorPrisma,
  esCodigoPrismaTraducido,
} from '@/common/filters/rfc7807-prisma-error.helper';

describe('rfc7807-prisma-error.helper', () => {
  const logger = {
    error: jest.fn(),
  } as unknown as Logger;

  function errorPrisma(
    code: string,
    meta: Record<string, unknown> = {}
  ): Prisma.PrismaClientKnownRequestError {
    return new Prisma.PrismaClientKnownRequestError('Error de prueba', {
      code,
      clientVersion: '7.0.0',
      meta,
    });
  }

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each(['P2002', 'P2003', 'P2010', 'P2021', 'P2023', 'P2024', 'P2025'])(
    'Debe reconocer el código traducido %s',
    (code) => {
      // Arrange: código conocido del catálogo de Prisma.
      // Act: comprobar si tiene traducción.
      const traducido = esCodigoPrismaTraducido(code);

      // Assert: el filtro solo interviene en códigos conocidos.
      expect(traducido).toBe(true);
    }
  );

  it('Debe ignorar un código de Prisma sin traducción propia', () => {
    // Arrange: un código no listado.
    // Act: comprobar si tiene traducción.
    const traducido = esCodigoPrismaTraducido('P9999');

    // Assert: se delega al flujo genérico.
    expect(traducido).toBe(false);
  });

  it('Debe describir un P2002 con los campos únicos afectados', () => {
    // Arrange: Prisma reporta dos campos en el índice único.
    const error = errorPrisma('P2002', { target: ['email', 'nro_documento'] });

    // Act: describir el error.
    const respuesta = describirErrorPrisma(error, logger);

    // Assert: responde conflicto y señala ambos campos.
    expect(respuesta.status).toBe(HttpStatus.CONFLICT);
    expect(respuesta.title).toBe('Conflicto de datos');
    expect(respuesta.errores).toEqual({
      email: ['Ya existe un registro con este valor.'],
      nro_documento: ['Ya existe un registro con este valor.'],
    });
  });

  it('Debe describir un P2002 con un único campo reportado como texto', () => {
    // Arrange: Prisma reporta el campo único como cadena.
    const error = errorPrisma('P2002', { target: 'email' });

    // Act: describir el error.
    const respuesta = describirErrorPrisma(error, logger);

    // Assert: el mapa incluye el campo reportado.
    expect(respuesta.errores).toEqual({
      email: ['Ya existe un registro con este valor.'],
    });
  });

  it('Debe describir un P2002 sin metadatos sin inventar campos', () => {
    // Arrange: Prisma no informa el objetivo del índice.
    const error = errorPrisma('P2002');

    // Act: describir el error.
    const respuesta = describirErrorPrisma(error, logger);

    // Assert: informa el conflicto sin mapa de errores.
    expect(respuesta.status).toBe(HttpStatus.CONFLICT);
    expect(respuesta.errores).toBeUndefined();
  });

  it('Debe traducir un P2010 con marca de negocio a un 409 legible', () => {
    // Arrange: el trigger reporta un conflicto de planilla congelada.
    const error = errorPrisma('P2010', {
      message: 'PLANILLA_BLOQUEADA: la planilla ya está congelada.',
    });

    // Act: describir el error.
    const respuesta = describirErrorPrisma(error, logger);

    // Assert: conserva el código de negocio.
    expect(respuesta.status).toBe(HttpStatus.CONFLICT);
    expect(respuesta.codigo).toBe('PLANILLA_BLOQUEADA');
  });

  it('Debe ocultar un P2010 sin marca de negocio', () => {
    // Arrange: la base rechazó una consulta cruda por un motivo técnico.
    const error = errorPrisma('P2010', {
      message: 'syntax error at or near "SELEC"',
    });

    // Act: describir el error.
    const respuesta = describirErrorPrisma(error, logger);

    // Assert: responde 500 sin filtrar el mensaje técnico.
    expect(respuesta.status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(respuesta.detail).not.toContain('syntax error');
  });

  it('Debe registrar la tabla ausente de un P2021 solo en el log', () => {
    // Arrange: la base no tiene la tabla esperada.
    const error = errorPrisma('P2021', { table: 'integracion_trabajo' });

    // Act: describir el error.
    const respuesta = describirErrorPrisma(error, logger);

    // Assert: el cliente recibe un mensaje genérico y el log conserva la tabla.
    expect(respuesta.status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(respuesta.detail).not.toContain('integracion_trabajo');
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('integracion_trabajo')
    );
  });

  it('Debe responder 404 para P2025 y 503 para P2024', () => {
    // Arrange: dos códigos con respuesta fija.
    // Act: describir ambos errores.
    const noEncontrado = describirErrorPrisma(errorPrisma('P2025'), logger);
    const saturado = describirErrorPrisma(errorPrisma('P2024'), logger);

    // Assert: cada código conserva su estado HTTP.
    expect(noEncontrado.status).toBe(HttpStatus.NOT_FOUND);
    expect(saturado.status).toBe(HttpStatus.SERVICE_UNAVAILABLE);
  });
});
