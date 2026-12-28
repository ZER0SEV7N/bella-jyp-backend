//test/modules/RRHH/dashboard/dashboard-rrhh.schema.spec.ts
import { DashboardRrhhQuerySchema } from '@jyp/shared-contracts';

// * Pruebas unitarias (EMP-M6) del contrato de consulta del dashboard con navegación semanal.
describe('DashboardRrhhQuerySchema', () => {
  it('Debe aceptar una consulta sin parámetros para conservar la compatibilidad', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act
    const resultado = DashboardRrhhQuerySchema.safeParse({});

    // Assert
    expect(resultado.success).toBe(true);
    if (resultado.success) expect(resultado.data).toEqual({});
  });

  it('Debe validar periodo, fecha_referencia y desplazamiento_semanas', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act
    const resultado = DashboardRrhhQuerySchema.safeParse({
      periodo: '2026-11',
      fecha_referencia: '2026-11-18',
      desplazamiento_semanas: '-1',
    });

    // Assert
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.periodo).toBe('2026-11');
      expect(resultado.data.fecha_referencia).toBe('2026-11-18');
      expect(resultado.data.desplazamiento_semanas).toBe(-1);
    }
  });

  it('Debe rechazar una fecha que no existe en el calendario', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act
    const resultado = DashboardRrhhQuerySchema.safeParse({
      fecha_referencia: '2026-02-31',
    });

    // Assert
    expect(resultado.success).toBe(false);
  });

  it('Debe rechazar un desplazamiento no entero o fuera del rango permitido', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    expect(
      DashboardRrhhQuerySchema.safeParse({ desplazamiento_semanas: '1.5' })
        .success
    ).toBe(false);
    expect(
      DashboardRrhhQuerySchema.safeParse({ desplazamiento_semanas: '-521' })
        .success
    ).toBe(false);
    expect(
      DashboardRrhhQuerySchema.safeParse({ desplazamiento_semanas: '521' })
        .success
    ).toBe(false);
    expect(
      DashboardRrhhQuerySchema.safeParse({ desplazamiento_semanas: 'abc' })
        .success
    ).toBe(false);
  });

  it('Debe rechazar un período con formato inválido', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    expect(
      DashboardRrhhQuerySchema.safeParse({ periodo: '2026-13' }).success
    ).toBe(false);
    expect(
      DashboardRrhhQuerySchema.safeParse({ periodo: 'noviembre' }).success
    ).toBe(false);
  });
});
