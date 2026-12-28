//src/modules/RRHH/contrato/schemas/listar-contratos.schema.ts
import { z } from 'zod';
import { ListarContratosQuerySchema } from '@jyp/shared-contracts';

/** Preprocesa booleanos de query string (`true`/`false`/`1`/`0`). */
const BooleanoQuerySchema = z.preprocess((valor) => {
  if (typeof valor === 'string') {
    const limpio = valor.toLowerCase().trim();
    if (limpio === 'true' || limpio === '1') return true;
    if (limpio === 'false' || limpio === '0') return false;
  }
  if (typeof valor === 'boolean') return valor;
  return undefined;
}, z.boolean().optional());

/** Órdenes soportados por el listado de contratos (CON-M2). */
export const OrdenContratosEnum = z.enum([
  'fecha_inicio_desc',
  'fecha_inicio_asc',
  'created_at_desc',
  'created_at_asc',
]);

/**
 * Filtros locales del listado de contratos (CON-F7 / CON-M2 / CON-M3).
 * Amplía el contrato compartido sin modificarlo.
 */
export const ListarContratosLocalQuerySchema =
  ListarContratosQuerySchema.extend({
    empleado_activo: BooleanoQuerySchema,
    incluir_anulados: BooleanoQuerySchema,
    orden: OrdenContratosEnum.optional(),
  });

export type ListarContratosLocalQueryDto = z.infer<
  typeof ListarContratosLocalQuerySchema
>;
