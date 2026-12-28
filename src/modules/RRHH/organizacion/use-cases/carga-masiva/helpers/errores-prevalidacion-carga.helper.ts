/** Error mínimo de pre-validación de una fila de carga masiva. */
export interface ErrorFilaCarga {
  fila: number;
  columna: string;
  valor_recibido: unknown;
  mensaje: string;
}

/**
 * Agrega los errores de Zod de una fila al reporte de pre-validación.
 *
 * @param issues - Issues devueltos por el esquema compartido.
 * @param objetoEstandar - Fila normalizada usada para recuperar el valor recibido.
 * @param numeroFila - Número de fila en el archivo.
 * @param errores - Acumulador de errores del reporte.
 */
export function agregarErroresFilaCarga(
  issues: { path: PropertyKey[]; message: string }[],
  objetoEstandar: Record<string, unknown>,
  numeroFila: number,
  errores: ErrorFilaCarga[]
): void {
  for (const issue of issues) {
    const columna =
      issue.path.length > 0 ? issue.path.map(String).join('.') : 'general';
    const valorRecibido =
      issue.path.length > 0 ? objetoEstandar[String(issue.path[0])] : undefined;
    errores.push({
      fila: numeroFila,
      columna,
      valor_recibido: valorRecibido,
      mensaje: issue.message,
    });
  }
}
