//src/modules/RRHH/organizacion/use-cases/empleado/helper/contrato-inicial.helper.ts
import { BadRequestException } from '@nestjs/common';
import type { CrearSchemaEmpleadoCompletoDto } from '@jyp/shared-contracts';
import { sanitizarFecha } from '@/common/utils/transformacion.util';
import {
  validarFechasSegunModalidad,
  validarModalidadContrato,
} from '@/modules/RRHH/contrato/helpers/modalidad-contrato.helper';
import { validarRangoFechasContrato } from '@/modules/RRHH/contrato/helpers/fechas-contrato.helper';

export interface ContratoInicialValidado {
  tipo_modalidad: string;
  fecha_inicio: Date;
  fecha_fin: Date | null;
  observacion: string | null;
}

/**
 * Valida y normaliza el contrato inicial del alta completa aplicando las mismas reglas
 * que la creación individual de contratos: modalidad del catálogo, fecha de fin según
 * modalidad y `fecha_inicio <= fecha_fin` (CON-M1/CON-F2).
 */
export function prepararContratoInicial(
  contrato: NonNullable<CrearSchemaEmpleadoCompletoDto['contrato']>
): ContratoInicialValidado {
  validarModalidadContrato(contrato.tipo_modalidad);

  const fechaInicio = sanitizarFecha(contrato.fecha_inicio);
  const fechaFin = sanitizarFecha(contrato.fecha_fin) ?? null;
  if (!fechaInicio)
    throw new BadRequestException(
      'La fecha de inicio del contrato es obligatoria y debe ser válida.'
    );

  validarFechasSegunModalidad(contrato.tipo_modalidad, fechaFin);
  validarRangoFechasContrato(contrato.tipo_modalidad, fechaInicio, fechaFin);

  return {
    tipo_modalidad: contrato.tipo_modalidad,
    fecha_inicio: fechaInicio,
    fecha_fin: fechaFin,
    observacion: contrato.observacion?.trim() ?? null,
  };
}
