//test/common/errors/errores-negocio.spec.ts
import { HttpException, HttpStatus } from '@nestjs/common';
import {
  mensajeDeError,
  traducirErrorNegocio,
} from '@/common/errors/errores-negocio';

/**
 * Pruebas unitarias del catálogo de errores de negocio.
 * Verifican que cada marca textual de PostgreSQL se traduzca al código HTTP correcto y que
 * los mensajes desconocidos no se conviertan en falsos positivos.
 */
describe('errores-negocio - Traducción de mensajes técnicos', () => {
  // Arrange: mensajes representativos de los triggers y reglas de dominio.
  const casos: ReadonlyArray<[string, number, string]> = [
    [
      'PLANILLA_BLOQUEADA: el período 2026-11 es inmutable.',
      HttpStatus.CONFLICT,
      'PLANILLA_BLOQUEADA',
    ],
    [
      'PLANILLA_SIN_VALIDADOR_ACTIVO: la validación ya no corresponde a un contador activo.',
      HttpStatus.CONFLICT,
      'VALIDADOR_INACTIVO',
    ],
    [
      'PLANILLA_SIN_SNAPSHOT: falta la instantánea del cálculo.',
      HttpStatus.CONFLICT,
      'SNAPSHOT_FALTANTE',
    ],
    [
      'PLANILLA_ASISTENCIA_MODIFICADA: la asistencia aprobada cambió o está incompleta.',
      HttpStatus.CONFLICT,
      'ASISTENCIA_MODIFICADA',
    ],
    [
      'PLANILLA_SIN_DECLARANTE_ACTIVO: la declaración requiere un contador activo.',
      HttpStatus.CONFLICT,
      'DECLARANTE_INACTIVO',
    ],
    [
      'ASISTENCIA_BLOQUEADA: la planilla del período 2026-11 no está abierta.',
      HttpStatus.CONFLICT,
      'ASISTENCIA_BLOQUEADA',
    ],
    [
      'La novedad ya está resuelta.',
      HttpStatus.CONFLICT,
      'NOVEDAD_YA_RESUELTA',
    ],
    [
      'La novedad original se conserva; anule y registre una nueva si debe corregirla.',
      HttpStatus.CONFLICT,
      'NOVEDAD_INMUTABLE',
    ],
    [
      'La resolución de una novedad corresponde a un contador activo.',
      HttpStatus.FORBIDDEN,
      'NOVEDAD_NO_AUTORIZADA',
    ],
    [
      'El desembolso debe corresponder al monto y colaborador de un adelanto aprobado.',
      HttpStatus.CONFLICT,
      'DESEMBOLSO_INCONSISTENTE',
    ],
    [
      'Las vigencias del parámetro 2026 se superponen.',
      HttpStatus.CONFLICT,
      'VIGENCIA_PARAMETRO',
    ],
    ['Las vigencias AFP se superponen.', HttpStatus.CONFLICT, 'VIGENCIA_AFP'],
    [
      'Parámetro negativo o fechas invertidas.',
      HttpStatus.BAD_REQUEST,
      'PARAMETRO_INVALIDO',
    ],
    [
      'Tasa, tope o vigencia AFP inválidos.',
      HttpStatus.BAD_REQUEST,
      'COMISION_AFP_INVALIDA',
    ],
    [
      'La solicitud de asistencia aprobada requiere ambas fechas.',
      HttpStatus.BAD_REQUEST,
      'SOLICITUD_FECHAS_INCOMPLETAS',
    ],
    [
      'El intervalo excede el alcance de un año.',
      HttpStatus.BAD_REQUEST,
      'SOLICITUD_RANGO_EXCESIVO',
    ],
  ];

  it.each(casos)(
    'Debe traducir "%s" a HTTP %i con código %s',
    (mensaje, statusEsperado, codigoEsperado) => {
      // Act
      const excepcion = traducirErrorNegocio(mensaje);

      // Assert
      expect(excepcion).toBeInstanceOf(HttpException);
      expect(excepcion?.getStatus()).toBe(statusEsperado);
      const respuesta = excepcion?.getResponse() as {
        detail: string;
        codigo: string;
      };
      expect(respuesta.detail).toBeTruthy();
      expect(respuesta.codigo).toBe(codigoEsperado);
    }
  );

  it('Debe devolver null para un mensaje que no es de negocio', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    expect(traducirErrorNegocio('Database connection lost')).toBeNull();
  });

  it('Debe devolver null para un mensaje vacío', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    expect(traducirErrorNegocio('')).toBeNull();
  });

  describe('mensajeDeError', () => {
    it('Debe extraer el mensaje de una instancia de Error', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      expect(mensajeDeError(new Error('falló el trigger'))).toBe(
        'falló el trigger'
      );
    });

    it('Debe devolver el texto cuando el error ya es una cadena', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      expect(mensajeDeError('texto crudo de PostgreSQL')).toBe(
        'texto crudo de PostgreSQL'
      );
    });

    it('Debe devolver cadena vacía para valores sin mensaje', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      expect(mensajeDeError({ code: 'P2010' })).toBe('');
    });
  });
});
