//src/modules/RRHH/contrato/helpers/modalidad-contrato.helper.ts
import { BadRequestException } from '@nestjs/common';
import {
  esModalidadContratoValida,
  MODALIDADES_CONTRATO,
} from '@/common/constants/modalidades-contrato.constant';

/**
 * Valida que `tipo_modalidad` pertenezca al catálogo oficial de modalidades (CON-M1).
 * La base de datos guarda texto libre, así que esta comprobación es la última barrera
 * para evitar códigos inventados como `INDETERMINADO` o `'NECESIDAD DEL MERCADO'`.
 */
export function validarModalidadContrato(
  tipoModalidad: string | null | undefined
): asserts tipoModalidad is string {
  if (!tipoModalidad) {
    throw new BadRequestException({
      title: 'Modalidad de contrato requerida',
      detail: 'Debe indicar la modalidad del contrato.',
      campo: 'tipo_modalidad',
    });
  }

  if (!esModalidadContratoValida(tipoModalidad)) {
    const codigos = MODALIDADES_CONTRATO.map((modalidad) => modalidad.codigo).join(', ');
    throw new BadRequestException({
      title: 'Modalidad de contrato inválida',
      detail: `La modalidad debe ser una del catálogo oficial: ${codigos}.`,
      campo: 'tipo_modalidad',
    });
  }
}

/**
 * Valida la coherencia entre la modalidad y la fecha de fin (CON-M1).
 * Un contrato `INDEFINIDO` no lleva fecha de fin; las modalidades a plazo sí la requieren.
 */
export function validarFechasSegunModalidad(
  tipoModalidad: string,
  fechaFin: Date | null | undefined
): void {
  if (tipoModalidad === 'INDEFINIDO') {
    if (fechaFin) {
      throw new BadRequestException({
        title: 'Fecha de fin no permitida',
        detail: 'Un contrato INDEFINIDO no debe tener fecha de fin.',
        campo: 'fecha_fin',
      });
    }
    return;
  }

  if (!fechaFin) {
    throw new BadRequestException({
      title: 'Fecha de fin requerida',
      detail: `La modalidad ${tipoModalidad} requiere fecha de fin.`,
      campo: 'fecha_fin',
    });
  }
}

