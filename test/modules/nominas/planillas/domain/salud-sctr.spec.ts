//test/modules/nominas/planillas/domain/salud-sctr.spec.ts
import { decimal } from '@/modules/nomina/planillas/domain/dinero-planilla';
import { entrada } from '../../../../fixtures/motores.fixture';
import {
  calcularAportesSalud,
  esModalidadEps,
} from '@/modules/nomina/planillas/domain/salud-planilla';
import { calcularAportesSctr } from '@/modules/nomina/planillas/domain/sctr-planilla';

describe('EPS y SCTR (4.4/4.5)', () => {
  it('Debe repartir el 9 % en 6.75 % EsSalud y 2.25 % Crédito EPS', () => {
    // Arrange: régimen EsSalud + EPS y un aporte total de 135.
    const e = { ...entrada(), regimen_salud: 'ESSALUD_Y_EPS' };
    // Act: repartir el aporte patronal.
    const r = calcularAportesSalud(e, decimal('135'));
    // Assert: las dos fracciones suman el total.
    expect(esModalidadEps(e.regimen_salud)).toBe(true);
    expect(r.aporteEssalud.toFixed(4)).toBe('101.2500');
    expect(r.creditoEps.toFixed(4)).toBe('33.7500');
    expect(r.descuentoEps.toFixed(4)).toBe('0.0000');
  });

  it('Debe descontar el copago EPS configurado al trabajador', () => {
    // Arrange: EPS con un plan adicional de 45.50.
    const e = {
      ...entrada(),
      regimen_salud: 'ESSALUD_Y_EPS',
      eps_adicional: '45.5',
    };
    // Act: calcular los aportes y el descuento.
    const r = calcularAportesSalud(e, decimal('135'));
    // Assert: el copago se descuenta solo al trabajador.
    expect(r.descuentoEps.toFixed(4)).toBe('45.5000');
    expect(r.aporteEssalud.toFixed(4)).toBe('101.2500');
  });

  it('Debe garantizar que no debe repartir ni descontar EPS en EsSalud regular', () => {
    // Arrange: régimen regular con un copago configurado que no debe aplicarse.
    const e = {
      ...entrada(),
      regimen_salud: 'ESSALUD_REGULAR',
      eps_adicional: '45.5',
    };
    // Act: calcular los aportes.
    const r = calcularAportesSalud(e, decimal('135'));
    // Assert: todo el aporte queda en EsSalud y no hay descuento.
    expect(r.aporteEssalud.toFixed(4)).toBe('135.0000');
    expect(r.creditoEps.toFixed(4)).toBe('0.0000');
    expect(r.descuentoEps.toFixed(4)).toBe('0.0000');
  });

  it('Debe rechazar un copago EPS negativo', () => {
    // Arrange: copago inválido.
    const e = { ...entrada(), regimen_salud: 'EPS', eps_adicional: '-1' };
    // Act y Assert: el descuento no puede aumentar el neto.
    // Assert: comprobar el resultado y las interacciones.
    expect(() => calcularAportesSalud(e, decimal('135'))).toThrow(RangeError);
  });

  it('Debe calcular SCTR público y privado como costo del empleador', () => {
    // Arrange: ambos seguros activos sobre una base de 1500.
    const publico = {
      ...entrada(),
      sctr_salud: true,
      sctr_salud_condicion: 'PUBLICO' as const,
      sctr_salud_tasa: '0.63',
      sctr_pension: true,
      sctr_pension_condicion: 'PUBLICO' as const,
      sctr_pension_tasa: '0.35',
    };
    const privado = {
      ...publico,
      sctr_salud_condicion: 'PRIVADO' as const,
      sctr_pension_condicion: 'PRIVADO' as const,
    };
    // Act: calcular ambas coberturas.
    const rPublico = calcularAportesSctr(publico, decimal('1500'));
    const rPrivado = calcularAportesSctr(privado, decimal('1500'));
    // Assert: el monto no cambia por la condición y ambos son aportes del empleador.
    expect(rPublico.aporteSalud.toFixed(4)).toBe('9.4500');
    expect(rPublico.aportePension.toFixed(4)).toBe('5.2500');
    expect(rPrivado.aporteSalud.toFixed(4)).toBe('9.4500');
    expect(rPrivado.aportePension.toFixed(4)).toBe('5.2500');
  });

  it('Debe devolver cero cuando no hay coberturas SCTR', () => {
    // Arrange: entrada sin SCTR.
    // Act: calcular los aportes.
    const r = calcularAportesSctr(entrada(), decimal('1500'));
    // Assert: no se genera costo.
    expect(r.aporteSalud.toFixed(4)).toBe('0.0000');
    expect(r.aportePension.toFixed(4)).toBe('0.0000');
  });

  it('Debe rechazar SCTR activo sin condición o con tasa inválida', () => {
    // Arrange: salud activa sin condición y pensión con tasa cero.
    const sinCondicion = {
      ...entrada(),
      sctr_salud: true,
      sctr_salud_tasa: '0.63',
    };
    const tasaCero = {
      ...entrada(),
      sctr_pension: true,
      sctr_pension_condicion: 'PUBLICO' as const,
      sctr_pension_tasa: '0',
    };
    // Act y Assert: ambas configuraciones incompletas fallan.
    // Assert: comprobar el resultado y las interacciones.
    expect(() => calcularAportesSctr(sinCondicion, decimal('1500'))).toThrow(
      /PUBLICO o PRIVADO/
    );
    expect(() => calcularAportesSctr(tasaCero, decimal('1500'))).toThrow(
      /tasa SCTR/
    );
  });
});
