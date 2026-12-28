//src/modules/RRHH/datoFinanciero/schemas/actualizar-dato-financiero.schema.ts
import { z } from 'zod';
import { ActualizarDatoFinancieroSchema } from '@jyp/shared-contracts';

/**
 * Fecha de afiliación AFP en formato calendario `YYYY-MM-DD` (FIN-M1).
 * Se mantiene en esquema local porque el contrato compartido aún no la incluye.
 */
export const FechaFiliacionAfpSchema = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}$/,
    'La fecha de afiliación AFP debe tener formato YYYY-MM-DD'
  );

/**
 * Actualización de datos financieros que acepta `afp_fecha_filiacion` para guardarla
 * en el legajo dentro de la misma transacción (FIN-M1).
 */
export const ActualizarDatoFinancieroLocalSchema =
  ActualizarDatoFinancieroSchema.extend({
    afp_fecha_filiacion: FechaFiliacionAfpSchema.nullable().optional(),
  });

export type ActualizarDatoFinancieroLocalDto = z.infer<
  typeof ActualizarDatoFinancieroLocalSchema
>;
