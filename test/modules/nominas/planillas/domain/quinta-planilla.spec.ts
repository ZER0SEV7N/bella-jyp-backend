import { corteRetencionesQuinta } from '@/modules/nomina/planillas/domain/calcular-planilla';
import { calcularGratificacion } from '@/modules/nomina/planillas/domain/beneficios-planilla';
import { Dinero } from '@/modules/nomina/planillas/domain/dinero-planilla';
import {
  calcularQuinta,
  impuestoAnualQuinta,
} from '@/modules/nomina/planillas/domain/quinta-planilla';
import {
  calcularRemuneracion,
  validarEntradaPlanilla,
} from '@/modules/nomina/planillas/domain/remuneracion-planilla';
import { entrada } from '../../../../fixtures/motores.fixture';

describe('quinta - Reglas aisladas del motor', () => {
  it.each([
    [1, { hastaMes: 0, divisor: 12 }],
    [3, { hastaMes: 0, divisor: 12 }],
    [4, { hastaMes: 3, divisor: 9 }],
    [6, { hastaMes: 4, divisor: 8 }],
    [8, { hastaMes: 7, divisor: 5 }],
    [9, { hastaMes: 8, divisor: 4 }],
    [11, { hastaMes: 8, divisor: 4 }],
    [12, { hastaMes: 11, divisor: 1 }],
  ])('Debe aplicar el corte de retenciones del mes %i', (mes, esperado) => {
    // Arrange: mes del período dentro del año.
    // Act: obtener el corte y el divisor.
    const resultado = corteRetencionesQuinta(mes);

    // Assert: coincide con el tramo legal del mes.
    expect(resultado).toEqual(esperado);
  });

  it('Debe calcular el impuesto anual por tramos progresivos de UIT', () => {
    // Arrange: UIT de referencia y rentas en cada límite.
    const uit = new Dinero(5500);

    // Act: calcular el impuesto para 5, 6, 20 y 46 UIT.
    const cinco = impuestoAnualQuinta(uit.mul(5), uit);
    const seis = impuestoAnualQuinta(uit.mul(6), uit);
    const veinte = impuestoAnualQuinta(uit.mul(20), uit);
    const cuarentaYSeis = impuestoAnualQuinta(uit.mul(46), uit);

    // Assert: cada tramo acumula la tasa que le corresponde.
    expect(cinco.toFixed(2)).toBe('2200.00');
    expect(seis.toFixed(2)).toBe('2970.00');
    expect(veinte.toFixed(2)).toBe('13750.00');
    expect(cuarentaYSeis.toFixed(2)).toBe('40425.00');
  });

  it('Debe devolver cero cuando la renta neta no supera la deducción', () => {
    // Arrange: renta neta cero y UIT positiva.
    const uit = new Dinero(5500);

    // Act: calcular el impuesto.
    const impuesto = impuestoAnualQuinta(new Dinero(0), uit);

    // Assert: no genera retención.
    expect(impuesto.toFixed(2)).toBe('0.00');
  });

  it.each([1, 7, 12])(
    'Debe proyectar la quinta en el mes %i sin valores negativos',
    (mes) => {
      // Arrange: entrada estándar con ingresos previos acumulados.
      const e = {
        ...entrada(),
        periodo: `2026-${String(mes).padStart(2, '0')}`,
        meses_gratificacion: 6,
        ingresos_previos: '60000',
      };
      const validada = validarEntradaPlanilla(e);
      const remuneracion = calcularRemuneracion(e, validada);
      const beneficio = calcularGratificacion(
        e,
        mes,
        validada.sueldo,
        remuneracion.familiarMensual
      );

      // Act: calcular la retención mensual.
      const quinta = calcularQuinta(e, validada, remuneracion, beneficio);

      // Assert: la retención es finita y no negativa.
      expect(quinta.isFinite()).toBe(true);
      expect(quinta.gte(0)).toBe(true);
    }
  );

  it('Debe validar que los cortes de quinta categoría son los del tramo y no cambian cada mes', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    // Act: ejecutar la regla.
    const resultado1 = corteRetencionesQuinta(6);
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toEqual({ hastaMes: 4, divisor: 8 });
    // Act: ejecutar la regla.
    const resultado2 = corteRetencionesQuinta(10);
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toEqual({ hastaMes: 8, divisor: 4 });
  });

  it('Debe excluir la bonificación extraordinaria de la proyección de quinta', () => {
    // Arrange: julio con ingresos previos que superan la deducción de 7 UIT.
    const e = {
      ...entrada(),
      periodo: '2026-07',
      meses_gratificacion: 6,
      ingresos_previos: '60000',
    };
    const validada = validarEntradaPlanilla(e);
    const remuneracion = calcularRemuneracion(e, validada);
    const beneficio = calcularGratificacion(
      e,
      7,
      validada.sueldo,
      remuneracion.familiarMensual
    );
    const conBonoAlto = {
      ...beneficio,
      bonificacion: new Dinero('99999'),
    };
    // Act: proyectar la quinta con y sin una bonificación extraordinaria distinta.
    const sinBonoAlto = calcularQuinta(e, validada, remuneracion, beneficio);
    const conBonoDistinto = calcularQuinta(
      e,
      validada,
      remuneracion,
      conBonoAlto
    );
    // Assert: el bono no altera la retención y la gratificación sí genera impuesto.
    expect(conBonoDistinto.toFixed(4)).toBe(sinBonoAlto.toFixed(4));
    expect(sinBonoAlto.gt(0)).toBe(true);
  });
});
