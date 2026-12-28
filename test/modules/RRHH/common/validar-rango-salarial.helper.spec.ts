import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  obtenerErrorRangoSalarial,
  validarRangoSalarialCargo,
} from '@/modules/RRHH/common/validar-rango-salarial.helper';

describe('validar-rango-salarial.helper - ORG-M1', () => {
  it('Debe aceptar un sueldo dentro del rango configurado en el cargo', () => {
    // Arrange
    const rango = {
      sueldo_minimo: new Prisma.Decimal(1130),
      sueldo_maximo: new Prisma.Decimal(3000),
    };

    // Act
    const error = obtenerErrorRangoSalarial(2000, rango);

    // Assert
    expect(error).toBeNull();
  });

  it('Debe rechazar un sueldo por debajo del mínimo o por encima del máximo', () => {
    // Arrange
    const rango = {
      sueldo_minimo: new Prisma.Decimal(1130),
      sueldo_maximo: new Prisma.Decimal(3000),
    };

    // Act y Assert
    expect(obtenerErrorRangoSalarial(1129, rango)).toBe(
      'El sueldo debe estar entre S/ 1130 y S/ 3000 para este cargo.'
    );
    expect(obtenerErrorRangoSalarial(3001, rango)).toContain('entre S/ 1130');
  });

  it('Debe aplicar solo el extremo definido cuando el cargo tiene un límite nulo', () => {
    // Arrange: solo mínimo o solo máximo.
    const soloMinimo = { sueldo_minimo: 1500, sueldo_maximo: null };
    const soloMaximo = { sueldo_minimo: null, sueldo_maximo: 4000 };

    // Act y Assert
    expect(obtenerErrorRangoSalarial(1400, soloMinimo)).toBe(
      'El sueldo debe ser al menos S/ 1500 para este cargo.'
    );
    expect(obtenerErrorRangoSalarial(5000, soloMinimo)).toBeNull();
    expect(obtenerErrorRangoSalarial(4500, soloMaximo)).toBe(
      'El sueldo no debe superar S/ 4000 para este cargo.'
    );
    expect(obtenerErrorRangoSalarial(3900, soloMaximo)).toBeNull();
  });

  it('Debe ignorar cargos sin límites definidos o sueldo no numérico', () => {
    // Arrange
    const sinLimites = {};

    // Act y Assert
    expect(obtenerErrorRangoSalarial(900, sinLimites)).toBeNull();
    expect(
      obtenerErrorRangoSalarial(Number.NaN, {
        sueldo_minimo: 1130,
      })
    ).toBeNull();
  });

  it('Debe lanzar BadRequestException con campo sueldo_basico al validar un monto fuera de rango', () => {
    // Arrange
    const rango = { sueldo_minimo: 1130, sueldo_maximo: 3000 };

    // Act y Assert
    let lanzado: unknown;
    try {
      validarRangoSalarialCargo(1000, rango);
    } catch (error) {
      lanzado = error;
    }
    expect(lanzado).toBeInstanceOf(BadRequestException);
    expect((lanzado as BadRequestException).getResponse()).toMatchObject({
      title: 'Sueldo fuera de rango',
      campo: 'sueldo_basico',
    });
    expect(() => validarRangoSalarialCargo(2000, rango)).not.toThrow();
  });
});
