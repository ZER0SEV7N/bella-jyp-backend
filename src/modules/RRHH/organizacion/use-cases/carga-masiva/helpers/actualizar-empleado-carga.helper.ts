//src/modules/RRHH/organizacion/use-cases/carga-masiva/helpers/actualizar-empleado-carga.helper.ts
import type { Prisma } from '@prisma/client';

export interface EmpleadoExistenteCarga {
  id: string;
  area_id: string;
  cargo_id: string;
  jornada_id: string | null;
  estado_laboral: string;
  deleted_at: Date | null;
  activo: boolean;
  dato_financiero: {
    id: string;
    id_tipo_afp: string | null;
    sueldo_basico?: Prisma.Decimal | number | null;
  } | null;
}

export interface DatosActualizacionExistente {
  documentoId: string;
  area: { id: string; activo?: boolean | null };
  cargo: { id: string; activo?: boolean | null };
  jornada: { id: string; activo?: boolean | null } | null;
  jornadaId: string | null;
  afpFechaFiliacion: Date | null;
}

/**
 * Aplica las mismas validaciones que la edición individual de empleado sobre una fila existente:
 * entidades activas, historial de jornadas y fecha de afiliación AFP.
 */
export async function validarActualizacionEmpleadoCarga(
  tx: Prisma.TransactionClient,
  existente: EmpleadoExistenteCarga,
  datos: DatosActualizacionExistente
): Promise<void> {
  if (datos.area.id !== existente.area_id && datos.area.activo === false)
    throw new Error('El área indicada no está activa.');
  if (datos.cargo.id !== existente.cargo_id && datos.cargo.activo === false)
    throw new Error('El cargo indicado no está activo.');
  if (
    datos.jornadaId !== existente.jornada_id &&
    datos.jornada?.activo === false
  )
    throw new Error('La jornada indicada no está activa.');

  if (datos.jornadaId !== existente.jornada_id) {
    const historial = await tx.asistencia_jornada.count({
      where: { empleado_id: existente.id },
    });
    if (historial > 0)
      throw new Error(
        'Asigne la nueva jornada desde gestión de asistencia indicando su fecha de vigencia.'
      );
  }

  if (
    datos.afpFechaFiliacion === null &&
    existente.dato_financiero?.id_tipo_afp
  )
    throw new Error(
      'No puede retirar la fecha de afiliación mientras el legajo tenga AFP.'
    );
}
