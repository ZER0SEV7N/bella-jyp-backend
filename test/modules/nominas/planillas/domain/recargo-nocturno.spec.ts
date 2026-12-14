//test/modules/nominas/planillas/domain/recargo-nocturno.spec.ts
import { decimal } from '@/modules/nomina/planillas/domain/dinero-planilla';
import {
  calcularBaseMinutoHoraExtra,
  calcularRecargoNocturno,
} from '@/modules/nomina/planillas/domain/recargo-nocturno';
import { minutosNocturnos } from '@/modules/asistencia/domain/intervalos-asistencia';

describe('recargo nocturno y base de horas extras (4.1/D10)', () => {
  it('Debe calcular minutos nocturnos dentro de la ventana 22:00-06:00', () => {
    // Arrange
    const intervalos: [number, number][] = [
      [20 * 60, 23 * 60],
      [23 * 60, 2 * 60],
      [8 * 60, 17 * 60],
    ];

    // Act
    const resultado = minutosNocturnos(intervalos);

    // Assert
    expect(resultado).toBe(240);
  });

  it('Debe contar la jornada que empieza después de medianoche', () => {
    // Arrange: un turno de 00:00 a 03:00 ya dentro de la ventana nocturna.
    const intervalos: [number, number][] = [[0, 3 * 60]];

    // Act
    const resultado = minutosNocturnos(intervalos);

    // Assert
    expect(resultado).toBe(180);
  });

  it('Debe aplicar el piso RMV + 35 % cuando la base nocturna es menor', () => {
    // Arrange
    const baseDia = decimal('1500').div(30);
    const minutos = 480;

    // Act
    const recargo = calcularRecargoNocturno(
      baseDia,
      decimal('8'),
      decimal('1230'),
      minutos
    );

    // Assert
    expect(recargo.toFixed(4)).toBe('5.3500');
  });

  it('Debe garantizar que no debe pagar recargo si la base ya supera el piso nocturno', () => {
    // Arrange
    const baseDia = decimal('3000').div(30);

    // Act
    const recargo = calcularRecargoNocturno(
      baseDia,
      decimal('8'),
      decimal('1230'),
      480
    );

    // Assert
    expect(recargo.toFixed(4)).toBe('0.0000');
  });

  it('Debe componer la base de sobretiempo con fijos, variables y recargo nocturno', () => {
    // Arrange
    const baseMinuto = calcularBaseMinutoHoraExtra({
      sueldo: decimal('1500'),
      familiar: decimal('0'),
      bonosFijos: decimal('300'),
      variablesRegulares: decimal('200'),
      recargoNocturno: decimal('5.35'),
      horasDiarias: decimal('8'),
    });

    // Act
    const extraDosHoras = baseMinuto.mul(120).mul('1.25');

    // Assert
    expect(baseMinuto.toFixed(10)).toBe('0.1392604167');
    expect(extraDosHoras.toFixed(4)).toBe('20.8891');
  });

  it('Debe rechazar minutos nocturnos negativos', () => {
    // Arrange
    const baseDia = decimal('50');

    // Act y Assert
    // Assert: comprobar el resultado y las interacciones.
    expect(() =>
      calcularRecargoNocturno(baseDia, decimal('8'), decimal('1230'), -1)
    ).toThrow(RangeError);
  });
});
