//src/modules/RRHH/organizacion/schemas/listar-jornadas.schema.ts
import { z } from 'zod';
import { ListarJornadasQuerySchema } from '@jyp/shared-contracts';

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

/**
 * Filtros locales del listado de jornadas (JOR-M1).
 * Agrega `admitida_por_asistencia` sin modificar el contrato compartido.
 */
export const ListarJornadasLocalQuerySchema =
  ListarJornadasQuerySchema.extend({
    admitida_por_asistencia: BooleanoQuerySchema,
  });

export type ListarJornadasLocalQueryDto = z.infer<
  typeof ListarJornadasLocalQuerySchema
>;
