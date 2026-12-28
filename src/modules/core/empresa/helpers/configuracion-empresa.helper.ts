import type { RegimenLaboralEmpresa } from '../schemas/configuracion-empresa.schema';

/** Identificador fijo del registro único de configuración de empresa (PLA-M7). */
export const ID_CONFIGURACION_EMPRESA =
  '018f0000-0000-7000-8000-000000000001';

/** Origen del dato resuelto: fila persistida o respaldo de variables de entorno. */
export type OrigenConfiguracionEmpresa = 'BASE_DATOS' | 'ENTORNO';

/** Configuración de empresa resuelta para API, planillas y exportaciones. */
export interface ConfiguracionEmpresaResuelta {
  id: string | null;
  razon_social: string | null;
  ruc: string | null;
  direccion: string | null;
  regimen_laboral: RegimenLaboralEmpresa;
  cuenta_cargo: string | null;
  origen: OrigenConfiguracionEmpresa;
  actualizado_en: Date | null;
}

interface FilaConfiguracionEmpresa {
  id: string;
  razon_social: string;
  ruc: string;
  direccion: string;
  regimen_laboral: RegimenLaboralEmpresa;
  cuenta_cargo: string | null;
  updated_at: Date;
}

interface ClienteConfiguracionEmpresa {
  configuracion_empresa?: {
    findUnique?: (args: {
      where: { id: string };
    }) => Promise<FilaConfiguracionEmpresa | null>;
  };
}

/** Lee una variable de entorno de texto y normaliza vacíos a `null`. */
function textoEntorno(clave: string): string | null {
  const valor = process.env[clave]?.trim();
  return valor ? valor : null;
}

/** Lee el régimen laboral del entorno con respaldo `GENERAL`. */
function regimenEntorno(): RegimenLaboralEmpresa {
  const valor = process.env.EMPRESA_REGIMEN_LABORAL?.trim().toUpperCase();
  if (
    valor === 'GENERAL' ||
    valor === 'PEQUENA_EMPRESA' ||
    valor === 'MICROEMPRESA'
  )
    return valor;
  return 'GENERAL';
}

/**
 * Construye la configuración de empresa a partir de las variables `EMPRESA_*` del entorno.
 * Es el respaldo cuando todavía no existe una fila en `configuracion_empresa`.
 *
 * @returns Configuración resuelta con origen `ENTORNO`.
 */
export function configuracionEmpresaDesdeEntorno(): ConfiguracionEmpresaResuelta {
  return {
    id: null,
    razon_social: textoEntorno('EMPRESA_NOMBRE'),
    ruc: textoEntorno('EMPRESA_RUC'),
    direccion: textoEntorno('EMPRESA_DIRECCION'),
    regimen_laboral: regimenEntorno(),
    cuenta_cargo: textoEntorno('EMPRESA_CUENTA_CARGO'),
    origen: 'ENTORNO',
    actualizado_en: null,
  };
}

/**
 * Resuelve la configuración de empresa desde la base de datos y usa el entorno como respaldo.
 * Acepta un cliente de Prisma o una transacción; si el modelo no está disponible (pruebas
 * aisladas), mantiene el respaldo de entorno sin fallar.
 *
 * @param cliente - Cliente Prisma o transacción con el modelo `configuracion_empresa`.
 * @returns La configuración persistida o la del entorno.
 */
export async function obtenerConfiguracionEmpresa(
  cliente: unknown
): Promise<ConfiguracionEmpresaResuelta> {
  const modelo = (cliente as ClienteConfiguracionEmpresa | null | undefined)
    ?.configuracion_empresa;
  if (typeof modelo?.findUnique !== 'function')
    return configuracionEmpresaDesdeEntorno();

  const fila = await modelo.findUnique({
    where: { id: ID_CONFIGURACION_EMPRESA },
  });
  if (!fila) return configuracionEmpresaDesdeEntorno();

  return {
    id: fila.id,
    razon_social: fila.razon_social,
    ruc: fila.ruc,
    direccion: fila.direccion,
    regimen_laboral: fila.regimen_laboral,
    cuenta_cargo: fila.cuenta_cargo,
    origen: 'BASE_DATOS',
    actualizado_en: fila.updated_at,
  };
}

/** Representación HTTP de la configuración de empresa. */
export interface ConfiguracionEmpresaRespuesta {
  razon_social: string | null;
  ruc: string | null;
  direccion: string | null;
  regimen_laboral: RegimenLaboralEmpresa;
  cuenta_cargo: string | null;
  origen: OrigenConfiguracionEmpresa;
  actualizado_en: string | null;
}

/**
 * Presenta la configuración de empresa resuelta para la respuesta HTTP.
 *
 * @param configuracion - Configuración resuelta desde base de datos o entorno.
 * @returns La configuración con fecha de actualización en ISO 8601.
 */
export function presentarConfiguracionEmpresa(
  configuracion: ConfiguracionEmpresaResuelta
): ConfiguracionEmpresaRespuesta {
  return {
    razon_social: configuracion.razon_social,
    ruc: configuracion.ruc,
    direccion: configuracion.direccion,
    regimen_laboral: configuracion.regimen_laboral,
    cuenta_cargo: configuracion.cuenta_cargo,
    origen: configuracion.origen,
    actualizado_en: configuracion.actualizado_en?.toISOString() ?? null,
  };
}
