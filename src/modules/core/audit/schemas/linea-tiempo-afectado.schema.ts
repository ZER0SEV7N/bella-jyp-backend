import { z } from 'zod';

/** Fecha civil `YYYY-MM-DD` que existe en el calendario. */
const FechaCalendarioSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use el formato AAAA-MM-DD.')
  .refine((valor) => {
    const fecha = new Date(`${valor}T00:00:00.000Z`);
    return (
      !Number.isNaN(fecha.getTime()) &&
      fecha.toISOString().slice(0, 10) === valor
    );
  }, 'La fecha no existe en el calendario.');

/** Convierte `true`/`false` (o 1/0) de query string a booleano sin coercionar texto inválido. */
const BooleanoQuerySchema = z.preprocess((valor) => {
  if (typeof valor !== 'string') return valor;
  const normalizado = valor.trim().toLowerCase();
  if (normalizado === 'true' || normalizado === '1') return true;
  if (normalizado === 'false' || normalizado === '0') return false;
  return valor;
}, z.boolean());

/** Módulos agrupados que se pueden filtrar en la línea de tiempo del colaborador (AUD-M4). */
export const MODULOS_LINEA_TIEMPO = [
  'FICHA',
  'CONTRATOS',
  'FAMILIARES',
  'DATOS_PAGO',
  'SOLICITUDES',
  'ASISTENCIA',
] as const;

/** Alias legibles de los módulos que se normalizan al valor del contrato. */
const ALIAS_MODULO_LINEA_TIEMPO: Record<string, string> = {
  DATOS_DE_PAGO: 'DATOS_PAGO',
  DATOS_FINANCIERO: 'DATOS_PAGO',
  DATOS_FINANCIEROS: 'DATOS_PAGO',
};

/** Normaliza el módulo recibido (mayúsculas, espacios o guiones a guion bajo). */
const ModuloLineaTiempoSchema = z.preprocess((valor) => {
  if (typeof valor !== 'string') return valor;
  const normalizado = valor
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  return ALIAS_MODULO_LINEA_TIEMPO[normalizado] ?? normalizado;
}, z.enum(MODULOS_LINEA_TIEMPO));

/** Normaliza la acción de negocio o técnica recibida para filtrar la línea de tiempo. */
const AccionLineaTiempoSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .transform((valor) =>
    valor
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/\s+/g, '_')
  );

/**
 * Query de `GET /api/v1/core/audit/afectados/:tipo/:id` (AUD-M4).
 * Extiende la paginación y el rango de fechas con filtros por módulo, exclusión de marcaciones
 * y acción de negocio o técnica.
 */
export const LineaTiempoAfectadoFiltrosQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
    desde: FechaCalendarioSchema.optional(),
    hasta: FechaCalendarioSchema.optional(),
    modulo: ModuloLineaTiempoSchema.optional(),
    excluir_marcaciones: BooleanoQuerySchema.optional(),
    accion: AccionLineaTiempoSchema.optional(),
  })
  .refine((q) => !q.desde || !q.hasta || q.desde <= q.hasta, {
    message: '`desde` no puede ser posterior a `hasta`.',
    path: ['hasta'],
  });

export type ModuloLineaTiempo = (typeof MODULOS_LINEA_TIEMPO)[number];
export type LineaTiempoAfectadoFiltrosQueryDto = z.infer<
  typeof LineaTiempoAfectadoFiltrosQuerySchema
>;
