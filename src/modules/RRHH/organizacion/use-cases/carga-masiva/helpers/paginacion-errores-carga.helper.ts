//src/modules/RRHH/organizacion/use-cases/carga-masiva/helpers/paginacion-errores-carga.helper.ts

/** Error de carga masiva con la forma de pre-validación o de job (`Dni`/`causa`). */
export interface ErrorCargaPaginable {
  fila?: number;
  columna?: string;
  valor_recibido?: unknown;
  mensaje?: string;
  Dni?: string;
  causa?: string;
}

/** Conteo de errores de carga masiva agrupados por causa (CMA-M2). */
export interface ResumenErroresCarga {
  causa: string;
  cantidad: number;
}

/** Metadatos de paginación de errores de carga masiva. */
export interface PaginacionErroresCarga {
  pagina: number;
  limite: number;
  total: number;
  total_paginas: number;
}

/**
 * Obtiene la causa legible de un error de carga masiva (pre-validación o job en segundo plano).
 *
 * @param error - Error con `causa` (job) o `mensaje`/`columna` (pre-validación).
 * @returns Texto de causa para agrupar y mostrar.
 */
export function obtenerCausaErrorCarga(error: ErrorCargaPaginable): string {
  const causa =
    error.causa ??
    error.mensaje ??
    (error.columna ? `Error en la columna ${error.columna}` : null);
  return typeof causa === 'string' && causa.trim() !== ''
    ? causa
    : 'Error sin detalle';
}

/**
 * Agrupa los errores de carga masiva por causa y los ordena de mayor a menor frecuencia.
 *
 * @param errores - Lista completa de errores.
 * @returns Resumen `{ causa, cantidad }`.
 */
export function resumirErroresCarga(
  errores: ErrorCargaPaginable[]
): ResumenErroresCarga[] {
  const conteos = new Map<string, number>();
  for (const error of errores) {
    const causa = obtenerCausaErrorCarga(error);
    conteos.set(causa, (conteos.get(causa) ?? 0) + 1);
  }
  return [...conteos.entries()]
    .map(([causa, cantidad]) => ({ causa, cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad || a.causa.localeCompare(b.causa));
}

/**
 * Recorta una página de errores y calcula los metadatos de paginación.
 *
 * @param errores - Lista completa de errores.
 * @param pagina - Página solicitada (1-indexada); valores inválidos usan la página 1.
 * @param limite - Tamaño de página entre 1 y 200; valor por defecto 100.
 * @returns Errores de la página solicitada y metadatos de paginación.
 */
export function paginarErroresCarga<T>(
  errores: T[],
  pagina = 1,
  limite = 100
): { errores: T[]; paginacion: PaginacionErroresCarga } {
  const paginaSegura = Number.isInteger(pagina) && pagina > 0 ? pagina : 1;
  const limiteSeguro =
    Number.isInteger(limite) && limite > 0 ? Math.min(limite, 200) : 100;
  const total = errores.length;
  const totalPaginas = Math.max(1, Math.ceil(total / limiteSeguro));
  const inicio = (paginaSegura - 1) * limiteSeguro;
  return {
    errores: errores.slice(inicio, inicio + limiteSeguro),
    paginacion: {
      pagina: paginaSegura,
      limite: limiteSeguro,
      total,
      total_paginas: totalPaginas,
    },
  };
}
