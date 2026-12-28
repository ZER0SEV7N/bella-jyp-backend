//src/common/notificaciones/schemas/marcar-notificaciones-leidas.schema.ts
import { z } from 'zod';

/**
 * Cuerpo de `PATCH /api/v1/notificaciones/leidas` (COM-M6).
 * Sin `hasta`, el backend marca todo lo emitido hasta la fecha actual.
 */
export const MarcarNotificacionesLeidasSchema = z.object({
  hasta: z
    .string()
    .refine((valor) => !Number.isNaN(Date.parse(valor)), {
      error: 'La fecha de lectura debe ser una fecha ISO válida.',
    })
    .optional(),
});

export type MarcarNotificacionesLeidasDto = z.infer<
  typeof MarcarNotificacionesLeidasSchema
>;
