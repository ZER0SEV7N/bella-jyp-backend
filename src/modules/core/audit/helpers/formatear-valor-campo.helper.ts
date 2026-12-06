//src/modules/core/audit/helpers/formatear-valor-campo.helper.ts
import type {
  CampoAuditoriaConfig,
  TipoCampoAuditoria,
} from '../config/auditoria-tablas.config';
import type { ValorCambioAuditoria } from '@jyp/shared-contracts';
import {
  humanizarAuditoria,
  type NombresResueltosAuditoria,
} from './nombres-auditoria.helper';

/** Lima no tiene horario de verano: el desfase respecto a UTC es fijo. */
const DESFASE_LIMA_MS = 5 * 60 * 60 * 1000;
const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}/;
const PATRON_FECHA_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const PATRON_CLAVE_TECNICA = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/;

type ElementoLista = Record<string, unknown>;

export function esObjeto(valor: unknown): valor is ElementoLista {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function estaVacio(valor: unknown): boolean {
  return valor === undefined || valor === null || valor === '';
}

/** Convierte un valor simple a texto, humanizando las claves técnicas. */
function aTextoSimple(valor: unknown): string {
  if (typeof valor === 'string') {
    return PATRON_CLAVE_TECNICA.test(valor) ? humanizarAuditoria(valor) : valor;
  }
  if (
    typeof valor === 'number' ||
    typeof valor === 'boolean' ||
    typeof valor === 'bigint'
  ) {
    return String(valor);
  }
  return '';
}

/** Convierte cualquier valor a texto sin caer en `[object Object]` ni en JSON. */
function aTexto(valor: unknown): string {
  if (typeof valor === 'string') return valor;
  if (
    typeof valor === 'number' ||
    typeof valor === 'boolean' ||
    typeof valor === 'bigint'
  ) {
    return String(valor);
  }
  if (Array.isArray(valor) || esObjeto(valor)) {
    return describirValorCompuesto(valor);
  }
  return '';
}

/** Describe una lista sin JSON: valores simples unidos o la cantidad de registros. */
function describirLista(valor: unknown[]): string {
  const utiles = valor.filter((item) => !estaVacio(item));
  if (utiles.length === 0) return '';
  if (utiles.every((item) => aTextoSimple(item) !== '')) {
    return utiles.map((item) => aTextoSimple(item)).join(', ');
  }
  return utiles.length === 1 ? '1 registro' : `${utiles.length} registros`;
}

/** Describe un objeto sin JSON: cada valor simple como `Etiqueta: valor`; los anidados se omiten. */
function describirObjeto(valor: ElementoLista): string {
  const partes: string[] = [];
  for (const [campo, item] of Object.entries(valor)) {
    const texto = aTextoSimple(item);
    if (texto === '') continue;
    partes.push(`${humanizarAuditoria(campo)}: ${texto}`);
  }
  if (partes.length > 0) return partes.join(' · ');
  return Object.keys(valor).length > 0 ? 'Datos actualizados' : '';
}

/** Último recurso de un valor compuesto: nunca devuelve JSON. */
function describirValorCompuesto(valor: unknown): string {
  if (Array.isArray(valor)) return describirLista(valor);
  if (esObjeto(valor)) return describirObjeto(valor);
  return '';
}

/** Separa de a tres cifras desde la derecha (`1234567` → `1,234,567`) sin expresiones regulares. */
function agruparMiles(entero: string): string {
  const grupos: string[] = [];
  for (let fin = entero.length; fin > 0; fin -= 3) {
    grupos.unshift(entero.slice(Math.max(0, fin - 3), fin));
  }
  return grupos.join(',');
}

function formatearMoneda(valor: unknown): string {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return aTexto(valor);
  const [entero, decimales] = Math.abs(numero).toFixed(2).split('.');
  const miles = agruparMiles(entero);
  return `${numero < 0 ? '-' : ''}S/ ${miles}.${decimales}`;
}

function formatearFechaHora(valor: unknown): string {
  if (typeof valor !== 'string' || !PATRON_FECHA_HORA.test(valor)) {
    return aTexto(valor);
  }
  const instante = new Date(valor);
  if (Number.isNaN(instante.getTime())) return valor;
  return new Date(instante.getTime() - DESFASE_LIMA_MS)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');
}

function esBooleanoVerdadero(valor: unknown): boolean {
  return valor === true || valor === 'true' || valor === 1;
}

/**
 * Deduce cómo mostrar un campo que no está en la configuración: así agregar columnas a la base de
 * datos no rompe la vista.
 *
 * @param campo - Nombre técnico del campo.
 * @param valor - Valor de ejemplo para deducir el tipo.
 * @returns Una configuración mínima con la etiqueta humanizada.
 */
export function inferirConfigCampoAuditoria(
  campo: string,
  valor: unknown
): CampoAuditoriaConfig {
  let tipo: TipoCampoAuditoria = 'texto';
  if (typeof valor === 'boolean') tipo = 'booleano';
  else if (typeof valor === 'number') tipo = 'numero';
  else if (typeof valor === 'object' && valor !== null) tipo = 'lista';
  else if (typeof valor === 'string' && PATRON_FECHA_HORA.test(valor)) {
    tipo = valor.endsWith('T00:00:00.000Z') ? 'fecha' : 'fecha_hora';
  }
  return { etiqueta: humanizarAuditoria(campo), tipo };
}

/**
 * Convierte un valor guardado en la auditoría a lenguaje de negocio: IDs a nombres, enums a su
 * etiqueta, fechas normalizadas, importes con símbolo y booleanos como Sí/No.
 *
 * @param config - Descripción del campo; si falta, se deduce del valor.
 * @param valor - Valor crudo de `valores_antes` o `valores_despues`.
 * @param nombres - Nombres de referencias ya resueltos en lote.
 * @returns El valor legible, o `null` si no hay valor.
 */
export function formatearValorAuditoria(
  config: CampoAuditoriaConfig | undefined,
  valor: unknown,
  nombres: NombresResueltosAuditoria
): ValorCambioAuditoria {
  if (estaVacio(valor)) return null;
  const tipo = config?.tipo ?? inferirConfigCampoAuditoria('', valor).tipo;

  switch (tipo) {
    case 'referencia': {
      const id = aTexto(valor);
      const entidad = config?.entidad;
      return (entidad && nombres[entidad].get(id)?.nombre) || id;
    }
    case 'enum': {
      const clave = aTexto(valor);
      return config?.opciones?.[clave] ?? humanizarAuditoria(clave);
    }
    case 'booleano':
      return esBooleanoVerdadero(valor) ? 'Sí' : 'No';
    case 'moneda':
      return formatearMoneda(valor);
    case 'numero': {
      const numero = Number(valor);
      return Number.isFinite(numero) ? numero : aTexto(valor);
    }
    case 'fecha':
      return typeof valor === 'string' && PATRON_FECHA.test(valor)
        ? valor.slice(0, 10)
        : aTexto(valor);
    case 'fecha_hora':
      return formatearFechaHora(valor);
    case 'hora':
      return aTexto(valor).slice(0, 5);
    case 'lista': {
      const texto = describirValorCompuesto(valor);
      return texto || null;
    }
    default: {
      const texto = aTexto(valor);
      return texto || null;
    }
  }
}
