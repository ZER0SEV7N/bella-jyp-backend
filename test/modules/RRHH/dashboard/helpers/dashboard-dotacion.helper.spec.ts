//test/modules/RRHH/dashboard/helpers/dashboard-dotacion.helper.spec.ts
import {
  calcularRotacionPorcentaje,
  construirDistribucionAreas,
} from '@/modules/RRHH/dashboard/helpers/dashboard-dotacion.helper';

describe('dashboard-dotacion.helper', () => {
  it('Debe retornar 0 cuando el promedio de activos es 0', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Assert: comprobar el resultado y las interacciones.
    expect(calcularRotacionPorcentaje(3, 0, 0)).toBe(0);
    // Act: ejecutar la operación del componente.
  });

  it('Debe calcular rotación redondeada a 2 decimales', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // 2 / ((10 + 14) / 2) * 100 = 16.67
    // Assert: comprobar el resultado y las interacciones.
    expect(calcularRotacionPorcentaje(2, 10, 14)).toBe(16.67);
    // Act: ejecutar la operación del componente.
  });

  it('Debe ordenar áreas descendente por total y excluye vacías', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: ejecutar la operación del componente.
    const areas = construirDistribucionAreas(
      [
        { area_id: 'a1', nombre: 'Finanzas', total_empleados: 2 },
        { area_id: 'a2', nombre: 'Operaciones', total_empleados: 5 },
        { area_id: 'a3', nombre: 'Vacía', total_empleados: 0 },
      ],
      7
    );

    // Assert: comprobar el resultado y las interacciones.
    expect(areas).toEqual([
      {
        area_id: 'a2',
        nombre: 'Operaciones',
        total_empleados: 5,
        porcentaje: 71.43,
      },
      {
        area_id: 'a1',
        nombre: 'Finanzas',
        total_empleados: 2,
        porcentaje: 28.57,
      },
    ]);
  });
});
