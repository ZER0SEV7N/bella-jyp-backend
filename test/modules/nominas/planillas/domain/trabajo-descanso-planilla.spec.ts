//test/modules/nominas/planillas/domain/trabajo-descanso-planilla.spec.ts
import { calcularPagoTrabajoDescanso } from '@/modules/nomina/planillas/domain/trabajo-descanso-planilla';
import { decimal } from '@/modules/nomina/planillas/domain/dinero-planilla';

describe('calcularPagoTrabajoDescanso - regla pura', () => {
  it('Debe pagar dos días adicionales por cada descanso trabajado sin sustituto', () => {
    // Arrange
    const baseDia = decimal('50');

    // Act
    const resultado = calcularPagoTrabajoDescanso(baseDia, 1);

    // Assert
    expect(resultado.toFixed(4)).toBe('100.0000');
  });

  it('Debe devolver cero si no hay días de descanso pagados', () => {
    // Arrange
    const baseDia = decimal('50');

    // Act
    const resultado = calcularPagoTrabajoDescanso(baseDia, 0);

    // Assert
    expect(resultado.toFixed(4)).toBe('0.0000');
  });

  it('Debe rechazar días negativos o no enteros', () => {
    // Arrange
    const baseDia = decimal('50');

    // Act y Assert
    // Assert: comprobar el resultado y las interacciones.
    expect(() => calcularPagoTrabajoDescanso(baseDia, -1)).toThrow(RangeError);
    expect(() => calcularPagoTrabajoDescanso(baseDia, 1.5)).toThrow(RangeError);
  });
});
