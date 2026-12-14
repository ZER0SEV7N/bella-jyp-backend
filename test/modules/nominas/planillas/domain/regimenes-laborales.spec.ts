//test/modules/nominas/planillas/domain/regimenes-laborales.spec.ts
import { decimal } from '@/modules/nomina/planillas/domain/dinero-planilla';
import {
  MicroempresaStrategy,
  PequenaEmpresaStrategy,
  RegimenGeneralStrategy,
  obtenerEstrategiaRegimen,
} from '@/modules/nomina/planillas/domain/regimenes-laborales';

describe('estrategias de régimen laboral (D9)', () => {
  const base = decimal('1000');
  const rmv = decimal('1230');
  const essalud = decimal('0.09');

  it('Debe aplicar los beneficios completos del Régimen General', () => {
    // Arrange
    const estrategia = new RegimenGeneralStrategy();

    // Act y Assert
    // Assert: comprobar el resultado y las interacciones.
    expect(estrategia.diasVacacionesAnuales).toBe(30);
    expect(estrategia.permiteAsignacionFamiliar()).toBe(true);
    expect(estrategia.factorGratificacion().toFixed(2)).toBe('1.00');
    expect(estrategia.factorCts).toBe('1');
    expect(estrategia.topeCtsDias).toBeNull();
    expect(estrategia.calcularAporteSalud(base, rmv, essalud).toFixed(2)).toBe(
      '90.00'
    );
  });

  it('Debe aplicar los beneficios al 50 % de la Pequeña Empresa', () => {
    // Arrange
    const estrategia = new PequenaEmpresaStrategy();

    // Act y Assert
    // Assert: comprobar el resultado y las interacciones.
    expect(estrategia.diasVacacionesAnuales).toBe(15);
    expect(estrategia.permiteAsignacionFamiliar()).toBe(false);
    expect(estrategia.factorGratificacion().toFixed(2)).toBe('0.50');
    expect(estrategia.factorCts).toBe('0.5');
    expect(estrategia.topeCtsDias).toBe(90);
    expect(estrategia.calcularAporteSalud(base, rmv, essalud).toFixed(2)).toBe(
      '90.00'
    );
  });

  it('Debe usar SIS fijo de S/ 15 en Microempresa', () => {
    // Arrange
    const estrategia = new MicroempresaStrategy('SIS_MYPE');

    // Act y Assert
    // Assert: comprobar el resultado y las interacciones.
    expect(estrategia.diasVacacionesAnuales).toBe(15);
    expect(estrategia.permiteAsignacionFamiliar()).toBe(false);
    expect(estrategia.factorGratificacion().toFixed(2)).toBe('0.00');
    expect(estrategia.factorCts).toBe('0');
    expect(estrategia.topeCtsDias).toBe(0);
    expect(estrategia.calcularAporteSalud(base, rmv, essalud).toFixed(2)).toBe(
      '15.00'
    );
  });

  it('Debe permitir EsSalud 9 % en Microempresa', () => {
    // Arrange
    const estrategia = new MicroempresaStrategy('ESSALUD');

    // Act y Assert
    // Assert: comprobar el resultado y las interacciones.
    expect(estrategia.calcularAporteSalud(base, rmv, essalud).toFixed(2)).toBe(
      '90.00'
    );
  });

  it('Debe seleccionar la estrategia por configuración y rechazar un régimen inválido', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act y Assert
    // Assert: comprobar el resultado y las interacciones.
    expect(obtenerEstrategiaRegimen('GENERAL').codigo).toBe('GENERAL');
    expect(obtenerEstrategiaRegimen('GENERAL_PRIVADO').codigo).toBe('GENERAL');
    expect(obtenerEstrategiaRegimen('PEQUENA_EMPRESA').codigo).toBe(
      'PEQUENA_EMPRESA'
    );
    expect(obtenerEstrategiaRegimen('MICROEMPRESA', 'ESSALUD').codigo).toBe(
      'MICROEMPRESA'
    );
    expect(() => obtenerEstrategiaRegimen('NO_EXISTE')).toThrow(RangeError);
  });
});
