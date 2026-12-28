import { z } from 'zod';
import {
  CamposClasificacionPlameSchema,
  ConfiguracionExportacionSchema,
  SolicitarExportacionSchema,
} from '@jyp/shared-contracts';
import { CAMPOS_CLASIFICACION_PLAME_ADICIONALES } from '../domain/plame';

/** Campos de clasificación PLAME que acepta el backend (shared + conceptos del motor). */
export const CamposClasificacionPlameLocalSchema = z.enum([
  ...CamposClasificacionPlameSchema.options,
  ...CAMPOS_CLASIFICACION_PLAME_ADICIONALES,
]);

/**
 * Configuración de exportación que amplía `conceptos_plame` con `bonos_fijos` y
 * `variables_regulares` para exigir su código Tabla 22 sin modificar shared-contracts (INT-F7).
 */
export const ConfiguracionExportacionLocalSchema =
  ConfiguracionExportacionSchema.extend({
    conceptos_plame: z
      .partialRecord(
        CamposClasificacionPlameLocalSchema,
        z.string().regex(/^\d{4}$/)
      )
      .optional(),
  });

/** Solicitud de exportación validada por el backend antes de crear el trabajo. */
export const SolicitarExportacionLocalSchema =
  SolicitarExportacionSchema.extend({
    configuracion: ConfiguracionExportacionLocalSchema.default({}),
  });

export type SolicitarExportacionLocalDto = z.infer<
  typeof SolicitarExportacionLocalSchema
>;
