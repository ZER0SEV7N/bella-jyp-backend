//src/modules/nomina/planillas/schemas/anular-desembolso.schema.ts
import { z } from 'zod';

/**
 * Cuerpo de `POST /api/v1/nomina/planillas/desembolsos/:id/anular` (PLA-F16).
 * Exige un motivo legible para auditar la anulación de la entrega del adelanto.
 */
export const AnularDesembolsoSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(5, 'El motivo de anulación debe tener al menos 5 caracteres.')
    .max(1000, 'El motivo de anulación no puede exceder 1000 caracteres.'),
});

export type AnularDesembolsoDto = z.infer<typeof AnularDesembolsoSchema>;
