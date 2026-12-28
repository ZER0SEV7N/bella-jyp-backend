//src/modules/RRHH/contrato/domain/transiciones-contrato.ts
import { BadRequestException } from '@nestjs/common';

export type EstadoContrato =
  | 'VIGENTE'
  | 'RENOVADO'
  | 'VENCIDO'
  | 'ANULADO'
  | 'FINALIZADO';

/**
 * Matriz declarativa de transiciones válidas de un contrato.
 * Los estados terminales no se reabren; la única reversión permitida es devolver
 * un contrato RENOVADO a VIGENTE cuando se anula su prórroga.
 */
export const TRANSICIONES_CONTRATO: Record<EstadoContrato, EstadoContrato[]> = {
  VIGENTE: ['RENOVADO', 'VENCIDO', 'FINALIZADO', 'ANULADO'],
  RENOVADO: ['VIGENTE'],
  VENCIDO: [],
  FINALIZADO: [],
  ANULADO: [],
};

/**
 * Indica si la transición de un estado a otro está permitida por la matriz declarativa.
 */
export function puedeTransicionarContrato(
  desde: EstadoContrato,
  hacia: EstadoContrato
): boolean {
  return TRANSICIONES_CONTRATO[desde]?.includes(hacia) ?? false;
}

/**
 * Valida que la transición esté permitida o lanza BadRequestException con la acción rechazada.
 */
export function validarTransicionContrato(
  desde: EstadoContrato,
  hacia: EstadoContrato,
  accion: string
): void {
  if (puedeTransicionarContrato(desde, hacia)) return;
  throw new BadRequestException(
    `No se puede ${accion} un contrato en estado ${desde}.`
  );
}
