import { HttpException, HttpStatus } from '@nestjs/common';
import {
  describirHttp,
  mensajeInternoHttp,
  traducirErrorDesconocido,
} from '@/common/filters/rfc7807-http-error.helper';

describe('rfc7807-http-error.helper', () => {
  describe('describirHttp', () => {
    it('Debe describir una HttpException cuyo cuerpo es texto', () => {
      // Arrange: una excepción 400 con cuerpo de texto plano.
      const excepcion = new HttpException(
        'El periodo no es válido.',
        HttpStatus.BAD_REQUEST
      );

      // Act: traducir la excepción al contrato RFC 7807.
      const respuesta = describirHttp(excepcion);

      // Assert: conserva el detalle de negocio, genera el tipo estable y expone `errores` (COM-M1).
      expect(respuesta).toEqual({
        status: HttpStatus.BAD_REQUEST,
        title: 'HttpException',
        detail: 'El periodo no es válido.',
        type: 'https://api.jyp.com/errors/400',
        errores: { general: ['El periodo no es válido.'] },
      });
    });

    it('Debe conservar title, type y codigo de un cuerpo preformateado', () => {
      // Arrange: una excepción ya formateada por una regla de negocio.
      const excepcion = new HttpException(
        {
          title: 'Novedad ya resuelta',
          detail: 'La novedad ya fue aprobada.',
          type: 'https://api.jyp.com/errors/novedad-resuelta',
          codigo: 'NOVEDAD_YA_RESUELTA',
        },
        HttpStatus.CONFLICT
      );

      // Act: describir el error.
      const respuesta = describirHttp(excepcion);

      // Assert: no reemplaza los datos que ya trae el contrato y agrupa el detalle en `errores` (COM-M1).
      expect(respuesta.title).toBe('Novedad ya resuelta');
      expect(respuesta.type).toBe(
        'https://api.jyp.com/errors/novedad-resuelta'
      );
      expect(respuesta.codigo).toBe('NOVEDAD_YA_RESUELTA');
      expect(respuesta.errores).toEqual({
        general: ['La novedad ya fue aprobada.'],
      });
    });

    it('Debe derivar el mapa de errores desde el campo cuando no hay errores explícitos', () => {
      // Arrange: un 400 que señala el campo inválido.
      const excepcion = new HttpException(
        {
          detail: 'La fecha de fin debe ser posterior a la de inicio.',
          campo: 'fecha_fin',
        },
        HttpStatus.BAD_REQUEST
      );

      // Act: describir el error.
      const respuesta = describirHttp(excepcion);

      // Assert: el campo se expone en el mapa de errores.
      expect(respuesta.errores).toEqual({
        fecha_fin: ['La fecha de fin debe ser posterior a la de inicio.'],
      });
    });

    it('Debe respetar el mapa de errores explícito del contrato (COM-M1)', () => {
      // Arrange: una excepción con varios campos inválidos.
      const errores = {
        nro_documento: ['El documento es obligatorio.'],
        correo: ['El correo no tiene un formato válido.'],
      };
      const excepcion = new HttpException(
        { message: 'Datos inválidos.', errores },
        HttpStatus.UNPROCESSABLE_ENTITY
      );

      // Act: describir el error.
      const respuesta = describirHttp(excepcion);

      // Assert: el mapa del contrato llega intacto al cliente.
      expect(respuesta.detail).toBe('Datos inválidos.');
      expect(respuesta.errores).toEqual(errores);
    });

    it('Debe unir un arreglo de mensajes en un solo detalle', () => {
      // Arrange: NestJS devuelve los errores de validación como arreglo.
      const excepcion = new HttpException(
        {
          message: ['El nombre es obligatorio.', 'El área es obligatoria.'],
        },
        HttpStatus.BAD_REQUEST
      );

      // Act: describir el error.
      const respuesta = describirHttp(excepcion);

      // Assert: el detalle es legible y conserva ambos mensajes.
      expect(respuesta.detail).toBe(
        'El nombre es obligatorio.; El área es obligatoria.'
      );
    });

    it('Debe ocultar el detalle técnico de cualquier error 5xx', () => {
      // Arrange: un 500 con texto de Prisma que nunca debe llegar al cliente.
      const excepcion = new HttpException(
        {
          title: 'Error al registrar',
          detail:
            'relation "empleados" does not exist. SELECT * FROM empleados',
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );

      // Act: describir el error.
      const respuesta = describirHttp(excepcion);

      // Assert: la respuesta es fija y no contiene el texto interno.
      expect(respuesta.title).toBe('Error Interno del Servidor');
      expect(respuesta.detail).toBe(
        'Ocurrió un error inesperado en el servidor.'
      );
      expect(respuesta.type).toBe(
        'https://api.jyp.com/errors/internal-server-error'
      );
      expect(JSON.stringify(respuesta)).not.toContain('relation');
    });

    it('Debe ignorar el cuerpo de un 5xx aunque sea texto plano', () => {
      // Arrange: una excepción 500 construida con un mensaje directo.
      const excepcion = new HttpException(
        'ERROR: duplicate key value violates unique constraint',
        HttpStatus.INTERNAL_SERVER_ERROR
      );

      // Act: describir el error.
      const respuesta = describirHttp(excepcion);

      // Assert: no se filtra el mensaje original.
      expect(respuesta.detail).toBe(
        'Ocurrió un error inesperado en el servidor.'
      );
    });
  });

  describe('mensajeInternoHttp', () => {
    it('Debe extraer el detalle de un cuerpo estructurado', () => {
      // Arrange: una excepción con detalle y mensaje distintos.
      const excepcion = new HttpException(
        { detail: 'Detalle legible', message: 'Mensaje alterno' },
        HttpStatus.CONFLICT
      );

      // Act: obtener el mensaje para el log.
      const mensaje = mensajeInternoHttp(excepcion);

      // Assert: prioriza el detalle.
      expect(mensaje).toBe('Detalle legible');
    });

    it('Debe unir un arreglo de mensajes para el log', () => {
      // Arrange: una excepción de validación con varios mensajes.
      const excepcion = new HttpException(
        { message: ['Primero', 'Segundo'] },
        HttpStatus.BAD_REQUEST
      );

      // Act: obtener el mensaje para el log.
      const mensaje = mensajeInternoHttp(excepcion);

      // Assert: el log conserva todos los mensajes.
      expect(mensaje).toBe('Primero; Segundo');
    });
  });

  describe('traducirErrorDesconocido', () => {
    it('Debe traducir un trigger de negocio a la HttpException equivalente', () => {
      // Arrange: el mensaje que emite el trigger de planilla sin snapshot.
      const error = new Error(
        'PLANILLA_SIN_SNAPSHOT: falta la instantánea del cálculo.'
      );

      // Act: traducir el error desconocido.
      const traducido = traducirErrorDesconocido(error);

      // Assert: se reconoce como conflicto con código de negocio.
      expect(traducido).toBeInstanceOf(HttpException);
      expect(traducido?.getStatus()).toBe(HttpStatus.CONFLICT);
      expect(traducido?.getResponse()).toMatchObject({
        codigo: 'SNAPSHOT_FALTANTE',
      });
    });

    it('Debe devolver null cuando el mensaje no es de negocio', () => {
      // Arrange: un error técnico sin marca conocida.
      const error = new Error('connect ECONNREFUSED 127.0.0.1:5432');

      // Act: intentar traducirlo.
      const traducido = traducirErrorDesconocido(error);

      // Assert: el filtro lo tratará como error interno.
      expect(traducido).toBeNull();
    });
  });
});
