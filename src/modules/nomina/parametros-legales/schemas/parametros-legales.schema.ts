import { z } from 'zod';

/** Fecha civil `YYYY-MM-DD` que existe de verdad en el calendario. */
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

/** Valor decimal no negativo compatible con `DECIMAL(12, 4)`. */
const ValorParametroLegalSchema = z
  .union([
    z.number().refine(Number.isFinite, 'El valor debe ser numérico.'),
    z
      .string()
      .trim()
      .regex(
        /^\d{1,8}(\.\d{1,4})?$/,
        'El valor admite hasta 8 enteros y 4 decimales.'
      )
      .transform((valor) => Number(valor)),
  ])
  .refine(
    (valor) => valor >= 0 && valor <= 99999999.9999,
    'El valor debe estar entre 0 y 99,999,999.9999.'
  );

/**
 * Filtros de `GET /api/v1/nomina/parametros-legales` (PLA-M7).
 * Permite listar todas las vigencias o filtrar por código de parámetro.
 */
export const ListarParametrosLegalesQuerySchema = z.object({
  codigo: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .transform((valor) => valor.toUpperCase())
    .optional(),
});

/**
 * Cuerpo de `POST /api/v1/nomina/parametros-legales` (PLA-M7).
 * Registra un valor legal con su vigencia; `vigente_hasta` nulo representa el último valor abierto.
 */
export const CrearParametroLegalSchema = z
  .object({
    codigo: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .transform((valor) => valor.toUpperCase())
      .refine(
        (valor) => /^[A-Z0-9_]+$/.test(valor),
        'El código solo admite letras mayúsculas, números y guion bajo.'
      ),
    nombre: z.string().trim().min(1).max(100),
    valor: ValorParametroLegalSchema,
    vigente_desde: FechaCalendarioSchema,
    vigente_hasta: FechaCalendarioSchema.nullable().optional(),
    descripcion: z.string().trim().max(255).nullable().optional(),
  })
  .superRefine((datos, contexto) => {
    if (
      datos.vigente_hasta &&
      datos.vigente_hasta < datos.vigente_desde
    ) {
      contexto.addIssue({
        code: 'custom',
        path: ['vigente_hasta'],
        message: '`vigente_hasta` no puede ser anterior a `vigente_desde`.',
      });
    }
  })
  .transform((datos) => ({
    ...datos,
    vigente_hasta: datos.vigente_hasta ?? null,
    descripcion: datos.descripcion || null,
  }));

export type ListarParametrosLegalesQueryDto = z.infer<
  typeof ListarParametrosLegalesQuerySchema
>;
export type CrearParametroLegalDto = z.infer<
  typeof CrearParametroLegalSchema
>;
