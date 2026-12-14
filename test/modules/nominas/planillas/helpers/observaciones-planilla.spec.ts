//test/modules/nominas/planillas/helpers/observaciones-planilla.spec.ts
import { ConflictException } from '@nestjs/common';
import {
  codigoObservacionPlanilla,
  crearResumenObservaciones,
  detalleObservacion,
  registrarObservacion,
} from '@/modules/nomina/planillas/helpers/observaciones-planilla.helper';

/**
 * Pruebas unitarias de las observaciones estructuradas del cálculo (PLA-M13).
 * Cubren el código adjunto al error, las reglas de respaldo por texto y el resumen por código.
 */
describe('observaciones-planilla.helper', () => {
  it('Debe usar el código estable adjunto a la excepción', () => {
    // Arrange
    const error = new ConflictException({
      codigo: 'ASISTENCIA_CON_PENDIENTES',
      detail: 'La asistencia tiene días por resolver.',
    });

    // Act
    const codigo = codigoObservacionPlanilla(error);

    // Assert
    expect(codigo).toBe('ASISTENCIA_CON_PENDIENTES');
  });

  it.each([
    [
      'La asistencia aprobada no corresponde a sus fuentes actuales.',
      'ASISTENCIA_DESACTUALIZADA',
    ],
    [
      'No hay una jornada vigente para calcular la planilla del período.',
      'SIN_JORNADA',
    ],
    [
      'Los conceptos fijos y variables regulares no pueden ser negativos.',
      'NETO_NEGATIVO',
    ],
    [
      'El contador debe resolver las novedades pendientes antes de calcular la planilla.',
      'NOVEDADES_PENDIENTES',
    ],
    ['La asistencia no está aprobada.', 'ASISTENCIA_NO_APROBADA'],
    ['La asistencia aprobada está incompleta.', 'ASISTENCIA_INCOMPLETA'],
    [
      'La asistencia aprobada tiene días por resolver.',
      'ASISTENCIA_CON_PENDIENTES',
    ],
    [
      'Debe existir una sola determinación aprobada del descanso semanal por período.',
      'DSO_PENDIENTE',
    ],
    [
      'El mes de cese requiere liquidación y regularización de beneficios.',
      'MES_DE_CESE',
    ],
    [
      'Complete el nombre, el RUC y la dirección de la empresa antes de validar una planilla.',
      'EMPRESA_INCOMPLETA',
    ],
  ])('Debe clasificar el texto legado "%s" como %s', (texto, esperado) => {
    // Arrange
    const error = new ConflictException(texto);

    // Act
    const codigo = codigoObservacionPlanilla(error);

    // Assert
    expect(codigo).toBe(esperado);
  });

  it('Debe usar ERROR_NEGOCIO cuando no reconoce la causa', () => {
    // Arrange
    const error = new ConflictException('Otra regla no catalogada.');

    // Act
    const codigo = codigoObservacionPlanilla(error);

    // Assert
    expect(codigo).toBe('ERROR_NEGOCIO');
  });

  it('Debe extraer el detalle de respuestas en objeto o texto', () => {
    // Arrange
    const conDetalle = new ConflictException({
      codigo: 'SIN_JORNADA',
      detail: 'Sin jornada vigente.',
    });
    const conTexto = new ConflictException('Texto directo.');

    // Act
    const detalleObjeto = detalleObservacion(conDetalle);
    const detalleTexto = detalleObservacion(conTexto);

    // Assert
    expect(detalleObjeto).toBe('Sin jornada vigente.');
    expect(detalleTexto).toBe('Texto directo.');
  });

  it('Debe acumular el resumen por código', () => {
    // Arrange
    const resumen = crearResumenObservaciones();

    // Act
    registrarObservacion(resumen, 'SIN_JORNADA');
    registrarObservacion(resumen, 'SIN_JORNADA');
    registrarObservacion(resumen, 'ASISTENCIA_CON_PENDIENTES');

    // Assert
    expect(resumen.porCodigo).toEqual({
      SIN_JORNADA: 2,
      ASISTENCIA_CON_PENDIENTES: 1,
    });
  });
});
