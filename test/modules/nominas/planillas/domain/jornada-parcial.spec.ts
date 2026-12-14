//test/modules/nominas/planillas/domain/jornada-parcial.spec.ts
import { decimal } from '@/modules/nomina/planillas/domain/dinero-planilla';
import {
  esJornadaParcial,
  promedioDiarioJornada,
  rmvMinimaJornada,
} from '@/modules/nomina/planillas/domain/jornada-parcial';

describe('jornada parcial (4.6/D2)', () => {
  const empresa48 = {
    horasOrdinariasSemanalesEmpresa: '48',
    diasLaborablesSemana: 5,
  };

  it.each([
    ['12', '307.50'],
    ['15', '384.38'],
    ['18', '461.25'],
  ])(
    'Debe calcular la RMV proporcional para %s horas semanales',
    (horas, esperado) => {
      // Arrange: empresa de 48 horas y una jornada parcial de cinco días.
      const params = { ...empresa48, horasSemanalesPactadas: horas };

      // Act: calcular la RMV mínima aplicable.
      const rmv = rmvMinimaJornada(decimal('1230'), params);

      // Assert: la proporción se aplica sobre la RMV completa.
      expect(rmv.toFixed(2)).toBe(esperado);
      expect(esJornadaParcial(params)).toBe(true);
    }
  );

  it('Debe exigir la RMV completa cuando el promedio alcanza cuatro horas diarias', () => {
    // Arrange: 24 horas semanales repartidas en seis días.
    const params = {
      horasSemanalesPactadas: '24',
      horasOrdinariasSemanalesEmpresa: '48',
      diasLaborablesSemana: 6,
    };

    // Act: calcular el promedio y la RMV mínima.
    const promedio = promedioDiarioJornada(params);
    const rmv = rmvMinimaJornada(decimal('1230'), params);

    // Assert: el promedio es exactamente 4 y activa la RMV completa.
    expect(promedio?.toString()).toBe('4');
    expect(esJornadaParcial(params)).toBe(false);
    expect(rmv.toFixed(2)).toBe('1230.00');
  });

  it('Debe tratar como completa una jornada de 12 horas repartida en tres días', () => {
    // Arrange: 12 horas semanales en tres días también promedian 4 horas diarias.
    const params = {
      horasSemanalesPactadas: '12',
      horasOrdinariasSemanalesEmpresa: '48',
      diasLaborablesSemana: 3,
    };

    // Act: calcular la RMV mínima aplicable.
    const rmv = rmvMinimaJornada(decimal('1230'), params);

    // Assert: el piso diario prevalece sobre la proporción semanal.
    expect(esJornadaParcial(params)).toBe(false);
    expect(rmv.toFixed(2)).toBe('1230.00');
  });

  it('Debe asumir jornada completa cuando faltan los datos contractuales', () => {
    // Arrange: entrada sin horas pactadas ni días laborables.
    const params = {};

    // Act: calcular promedio y RMV mínima.
    const promedio = promedioDiarioJornada(params);
    const rmv = rmvMinimaJornada(decimal('1230'), params);

    // Assert: se conserva el comportamiento de jornada completa.
    expect(promedio).toBeNull();
    expect(esJornadaParcial(params)).toBe(false);
    expect(rmv.toFixed(2)).toBe('1230.00');
  });

  it('Debe rechazar días laborables fuera del rango semanal', () => {
    // Arrange: ocho días laborables en una semana.
    const params = {
      horasSemanalesPactadas: '12',
      horasOrdinariasSemanalesEmpresa: '48',
      diasLaborablesSemana: 8,
    };

    // Act y Assert: la jornada contractual es inválida.
    // Assert: comprobar el resultado y las interacciones.
    expect(() => promedioDiarioJornada(params)).toThrow(RangeError);
  });

  it('Debe rechazar horas ordinarias de empresa no positivas', () => {
    // Arrange: jornada parcial con denominador cero.
    const params = {
      horasSemanalesPactadas: '12',
      horasOrdinariasSemanalesEmpresa: '0',
      diasLaborablesSemana: 5,
    };

    // Act y Assert: no se puede calcular la proporción.
    // Assert: comprobar el resultado y las interacciones.
    expect(() => rmvMinimaJornada(decimal('1230'), params)).toThrow(RangeError);
  });
});
