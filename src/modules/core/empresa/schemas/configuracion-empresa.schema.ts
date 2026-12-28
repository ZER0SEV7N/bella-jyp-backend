import { z } from 'zod';

/** Regímenes laborales soportados por el motor de planillas. */
export const REGIMENES_LABORALES_EMPRESA = [
  'GENERAL',
  'PEQUENA_EMPRESA',
  'MICROEMPRESA',
] as const;

/** Cuenta de cargo bancaria opcional de trece dígitos; vacío se guarda como `null`. */
const CuentaCargoSchema = z.preprocess(
  (valor) =>
    typeof valor === 'string' && valor.trim() === '' ? null : valor,
  z
    .string()
    .trim()
    .regex(/^\d{13}$/, 'La cuenta de cargo debe tener 13 dígitos.')
    .nullable()
    .optional()
);

/**
 * Cuerpo de `PUT /api/v1/core/empresa/configuracion` (PLA-M7).
 * Reemplaza la configuración de la empresa con razón social, RUC, dirección, régimen laboral y
 * cuenta de cargo opcional.
 */
export const ActualizarConfiguracionEmpresaSchema = z
  .object({
    razon_social: z.string().trim().min(1).max(200),
    ruc: z
      .string()
      .trim()
      .regex(/^\d{11}$/, 'El RUC debe tener 11 dígitos.'),
    direccion: z.string().trim().min(1).max(255),
    regimen_laboral: z.enum(REGIMENES_LABORALES_EMPRESA),
    cuenta_cargo: CuentaCargoSchema,
  })
  .transform((datos) => ({
    ...datos,
    cuenta_cargo: datos.cuenta_cargo ?? null,
  }));

export type RegimenLaboralEmpresa = (typeof REGIMENES_LABORALES_EMPRESA)[number];
export type ActualizarConfiguracionEmpresaDto = z.infer<
  typeof ActualizarConfiguracionEmpresaSchema
>;
