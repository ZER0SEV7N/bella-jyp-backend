//src/modules/RRHH/common/validar-rango-salarial.helper.ts
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/** Valor decimal aceptado desde Prisma (`Decimal`), DTO o catálogo en memoria. */
export type ValorRangoSalarial = Prisma.Decimal | number | string | null | undefined;

/** Rango salarial configurado en el cargo (ORG-M1). */
export interface RangoSalarialCargo {
  sueldo_minimo?: ValorRangoSalarial;
  sueldo_maximo?: ValorRangoSalarial;
}

/**
 * Convierte un valor del rango salarial a `Prisma.Decimal` conservando `null` si no está definido.
 */
function aDecimal(valor: ValorRangoSalarial): Prisma.Decimal | null {
  if (valor === null || valor === undefined) return null;
  return valor instanceof Prisma.Decimal ? valor : new Prisma.Decimal(valor);
}

/**
 * Calcula el mensaje de error cuando el sueldo básico está fuera del rango del cargo (ORG-M1).
 * Si el cargo no define mínimo o máximo, ese extremo no se valida.
 *
 * @param sueldoBasico - Sueldo básico a comprobar.
 * @param rango - Límites `sueldo_minimo`/`sueldo_maximo` del cargo.
 * @returns Mensaje de error listo para el usuario, o `null` si el sueldo está dentro del rango.
 */
export function obtenerErrorRangoSalarial(
  sueldoBasico: number,
  rango: RangoSalarialCargo
): string | null {
  if (!Number.isFinite(sueldoBasico)) return null;
  const sueldo = new Prisma.Decimal(sueldoBasico);
  const minimo = aDecimal(rango.sueldo_minimo);
  const maximo = aDecimal(rango.sueldo_maximo);
  const debajoDelMinimo = minimo !== null && sueldo.lt(minimo);
  const encimaDelMaximo = maximo !== null && sueldo.gt(maximo);
  if (!debajoDelMinimo && !encimaDelMaximo) return null;

  if (minimo !== null && maximo !== null) {
    return `El sueldo debe estar entre S/ ${minimo.toNumber()} y S/ ${maximo.toNumber()} para este cargo.`;
  }
  if (minimo !== null) {
    return `El sueldo debe ser al menos S/ ${minimo.toNumber()} para este cargo.`;
  }
  return `El sueldo no debe superar S/ ${maximo?.toNumber()} para este cargo.`;
}

/**
 * Lanza `BadRequestException` con el campo `sueldo_basico` cuando el sueldo está fuera del rango.
 *
 * @param sueldoBasico - Sueldo básico a comprobar.
 * @param rango - Límites `sueldo_minimo`/`sueldo_maximo` del cargo.
 * @throws {BadRequestException} Si el sueldo está fuera del rango permitido por el cargo.
 */
export function validarRangoSalarialCargo(
  sueldoBasico: number,
  rango: RangoSalarialCargo
): void {
  const detail = obtenerErrorRangoSalarial(sueldoBasico, rango);
  if (!detail) return;
  throw new BadRequestException({
    title: 'Sueldo fuera de rango',
    detail,
    campo: 'sueldo_basico',
  });
}
