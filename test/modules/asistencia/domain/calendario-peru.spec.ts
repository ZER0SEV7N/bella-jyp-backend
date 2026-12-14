import { feriadosNacionalesPeru } from '@/modules/asistencia/domain/calendario-peru';

describe('calendario - Reglas aisladas del motor', () => {
  it('Debe validar que el calendario distingue las incorporaciones legales históricas', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    // Act: ejecutar la regla.
    const resultado1 = feriadosNacionalesPeru(2026).length;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(16);
    // Act: ejecutar la regla.
    const resultado2 = feriadosNacionalesPeru(2020).length;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(12);
    // Act: ejecutar la regla.
    // Assert: comprobar el resultado esperado del escenario.
    expect(feriadosNacionalesPeru(2026)).toContainEqual(
      expect.objectContaining({ fecha: '2026-04-02' })
    );
    // Act: ejecutar la regla.
    // Assert: comprobar el resultado esperado del escenario.
    expect(feriadosNacionalesPeru(2026)).toContainEqual(
      expect.objectContaining({ fecha: '2026-04-03' })
    );
  });
});
