import {
  obtenerCausaErrorCarga,
  paginarErroresCarga,
  resumirErroresCarga,
} from '@/modules/RRHH/organizacion/use-cases/carga-masiva/helpers/paginacion-errores-carga.helper';

describe('paginacion-errores-carga.helper - CMA-M2', () => {
  const errores = [
    { fila: 2, columna: 'area', mensaje: 'El área no existe' },
    { fila: 3, columna: 'area', mensaje: 'El área no existe' },
    { fila: 4, Dni: '12345678', causa: 'Documento duplicado' },
  ];

  it('Debe obtener la causa desde mensaje, columna o causa del job', () => {
    // Arrange y Act y Assert
    expect(obtenerCausaErrorCarga(errores[0])).toBe('El área no existe');
    expect(obtenerCausaErrorCarga({ fila: 1, columna: 'cargo' })).toBe(
      'Error en la columna cargo'
    );
    expect(obtenerCausaErrorCarga({ Dni: '1', causa: 'Fila inválida' })).toBe(
      'Fila inválida'
    );
    expect(obtenerCausaErrorCarga({})).toBe('Error sin detalle');
  });

  it('Debe resumir errores por causa ordenados por cantidad (CMA-M2)', () => {
    // Arrange y Act
    const resumen = resumirErroresCarga(errores);

    // Assert
    expect(resumen).toEqual([
      { causa: 'El área no existe', cantidad: 2 },
      { causa: 'Documento duplicado', cantidad: 1 },
    ]);
  });

  it('Debe paginar errores con límites seguros y metadatos coherentes', () => {
    // Arrange y Act
    const pagina = paginarErroresCarga(errores, 1, 2);
    const invalida = paginarErroresCarga(errores, 99, 0);

    // Assert
    expect(pagina.errores).toHaveLength(2);
    expect(pagina.paginacion).toEqual({
      pagina: 1,
      limite: 2,
      total: 3,
      total_paginas: 2,
    });
    expect(invalida.paginacion.limite).toBe(100);
    expect(invalida.errores).toEqual([]);
  });
});
