import { UnprocessableEntityException } from '@nestjs/common';
import {
  calcularCostoEmpleador,
  calcularVariacionPorcentual,
  construirComparativaMonto,
  montoDashboard,
} from '@/modules/nomina/planillas/helpers/dashboard-nomina-planillas.helper';
import {
  obtenerPeriodoAnteriorNomina,
  resolverContextoPeriodoNomina,
} from '@/modules/nomina/planillas/helpers/dashboard-nomina-periodo.helper';
import { Prisma } from '@prisma/client';

describe('Dashboard de nómina - helpers de período y agregación', () => {
  it('Debe calcular el período anterior incluso al cruzar el año', () => {
    // Arrange y Act
    const enero = obtenerPeriodoAnteriorNomina('2026-01');
    const septiembre = obtenerPeriodoAnteriorNomina('2026-09');

    // Assert
    expect(enero).toBe('2025-12');
    expect(septiembre).toBe('2026-08');
  });

  it('Debe resolver el período, el anterior y usar el mes actual en Lima por defecto', () => {
    // Arrange: 15/10/2026 15:00 UTC equivale a octubre en Lima.
    const ahora = new Date('2026-10-15T15:00:00.000Z');

    // Act
    const explicito = resolverContextoPeriodoNomina('2026-09', ahora);
    const porDefecto = resolverContextoPeriodoNomina(undefined, ahora);

    // Assert
    expect(explicito).toEqual({
      periodo: '2026-09',
      periodoAnterior: '2026-08',
      esMesActual: false,
      generadoEn: ahora.toISOString(),
    });
    expect(porDefecto.periodo).toBe('2026-10');
    expect(porDefecto.periodoAnterior).toBe('2026-09');
    expect(porDefecto.esMesActual).toBe(true);
  });

  it('Debe rechazar un período futuro con UnprocessableEntityException', () => {
    // Arrange: mes posterior al período actual de Lima.
    const ahora = new Date('2026-10-15T15:00:00.000Z');

    // Act y Assert
    expect(() => resolverContextoPeriodoNomina('2026-11', ahora)).toThrow(
      UnprocessableEntityException
    );
  });

  it('Debe construir la comparativa con variación absoluta y porcentual', () => {
    // Arrange y Act
    const comparativa = construirComparativaMonto('1500.5', '1000');
    const sinBase = construirComparativaMonto(100, 0);

    // Assert
    expect(comparativa).toEqual({
      actual: '1500.50',
      anterior: '1000.00',
      variacion: '500.50',
      variacion_porcentual: 50.05,
    });
    expect(sinBase.variacion_porcentual).toBeNull();
    expect(
      calcularVariacionPorcentual(
        new Prisma.Decimal(50),
        new Prisma.Decimal(100)
      )
    ).toBe(-50);
  });

  it('Debe sumar el costo del empleador con los ingresos y todos los aportes patronales', () => {
    // Arrange: ingresos y cinco aportes del empleador.
    const suma = {
      total_ingresos: '1000',
      aporte_essalud: '67.50',
      credito_eps: '22.50',
      aporte_sctr_salud: '10',
      aporte_sctr_pension: '5',
      aporte_vida_ley: '3',
    };

    // Act
    const costo = calcularCostoEmpleador(suma);
    const vacio = calcularCostoEmpleador(null);

    // Assert: EsSalud + crédito EPS suman el 9 % patronal.
    expect(costo.toFixed(2)).toBe('1108.00');
    expect(vacio.toFixed(2)).toBe('0.00');
    expect(montoDashboard(null)).toBe('0.00');
    expect(montoDashboard('123.456')).toBe('123.46');
  });
});
