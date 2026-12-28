//src/modules/nomina/planillas/schemas/listar-desembolsos.schema.ts
import { z } from 'zod';
import { PeriodoAsistenciaSchema } from '@jyp/shared-contracts';

/**
 * Filtros de `GET /api/v1/nomina/planillas/desembolsos` (PLA-M12).
 * Permite consultar adelantos pendientes (`POR_PAGAR`) o entregados (`ENTREGADO`),
 * filtrar por mes de descuento y colaborador, y paginar el resultado.
 */
export const ListarDesembolsosQuerySchema = z.object({
  estado: z.enum(['POR_PAGAR', 'ENTREGADO']).default('POR_PAGAR'),
  periodo_descuento: PeriodoAsistenciaSchema.optional(),
  search: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export type ListarDesembolsosQueryDto = z.infer<
  typeof ListarDesembolsosQuerySchema
>;
