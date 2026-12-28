//src/modules/asistencia/helpers/resumen-errores-importacion.helper.ts
import type { ErrorImportacion } from './fila-marcacion-excel.helper';

/** Conteo de errores de importación agrupados por tipo/detalle (ASI-M7). */
export interface ResumenErrorImportacion {
  detalle: string;
  cantidad: number;
}

/** Metadatos de paginación de errores de importación. */
export interface PaginacionErroresImportacion {
  pagina: number;
  limite: number;
  total: number;
  total_paginas: number;
}

/**
 * Agrupa los errores de importación por su detalle y los ordena de mayor a menor frecuencia.
 *
 * @param errores - Lista completa de errores detectados en el archivo.
 * @returns Resumen por detalle con su cantidad de ocurrencias.
 */
export function resumirErroresImportacion(
  errores: ErrorImportacion[]
): ResumenErrorImportacion[] {
  const conteos = new Map<string, number>();
  for (const error of errores) {
    conteos.set(error.detalle, (conteos.get(error.detalle) ?? 0) + 1);
  }
  return [...conteos.entries()]
    .map(([detalle, cantidad]) => ({ detalle, cantidad }))
    .sort(
      (a, b) => b.cantidad - a.cantidad || a.detalle.localeCompare(b.detalle)
    );
}

/**
 * Recorta una página de errores de importación y calcula los metadatos de paginación.
 *
 * @param errores - Lista completa de errores.
 * @param pagina - Página solicitada (1-indexada); valores inválidos usan la página 1.
 * @param limite - Tamaño de página entre 1 y 200; valor por defecto 100.
 * @returns Errores de la página solicitada y metadatos de paginación.
 */
export function paginarErroresImportacion(
  errores: ErrorImportacion[],
  pagina = 1,
  limite = 100
): {
  errores: ErrorImportacion[];
  paginacion: PaginacionErroresImportacion;
} {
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
