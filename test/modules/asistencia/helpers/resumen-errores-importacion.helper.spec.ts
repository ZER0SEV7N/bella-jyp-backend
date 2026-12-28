import {
  paginarErroresImportacion,
  resumirErroresImportacion,
} from '@/modules/asistencia/helpers/resumen-errores-importacion.helper';

describe('resumen-errores-importacion.helper - ASI-M7', () => {
  const errores = [
    { fila: 2, detalle: 'Documento inválido' },
    { fila: 3, detalle: 'Documento inválido' },
    { fila: 4, detalle: 'Fecha futura' },
  ];

  it('Debe agrupar errores por detalle y ordenarlos de mayor a menor cantidad', () => {
    // Arrange y Act
    const resumen = resumirErroresImportacion(errores);

    // Assert
    expect(resumen).toEqual([
      { detalle: 'Documento inválido', cantidad: 2 },
      { detalle: 'Fecha futura', cantidad: 1 },
    ]);
  });

  it('Debe paginar errores y calcular los metadatos con límites seguros', () => {
    // Arrange y Act
    const pagina1 = paginarErroresImportacion(errores, 1, 2);
    const pagina2 = paginarErroresImportacion(errores, 2, 2);
    const fueraDeRango = paginarErroresImportacion(errores, 0, 999);

    // Assert
    expect(pagina1.errores).toHaveLength(2);
    expect(pagina1.paginacion).toEqual({
      pagina: 1,
      limite: 2,
      total: 3,
      total_paginas: 2,
    });
    expect(pagina2.errores).toEqual([errores[2]]);
    expect(fueraDeRango.paginacion.limite).toBe(200);
    expect(fueraDeRango.paginacion.pagina).toBe(1);
  });

  it('Debe devolver una página vacía con metadatos consistentes cuando no hay errores', () => {
    // Arrange y Act
    const resultado = paginarErroresImportacion([], 1, 100);

    // Assert
    expect(resultado.errores).toEqual([]);
    expect(resultado.paginacion).toEqual({
      pagina: 1,
      limite: 100,
      total: 0,
      total_paginas: 1,
    });
  });
});
