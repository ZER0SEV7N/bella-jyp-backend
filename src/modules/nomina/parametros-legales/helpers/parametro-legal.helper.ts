/** Fila mínima de `parametro_legal` que se presenta por la API. */
export interface FilaParametroLegal {
  id: string;
  codigo: string;
  nombre: string;
  valor: { toString(): string };
  vigente_desde: Date;
  vigente_hasta: Date | null;
  descripcion: string | null;
  created_at: Date;
}

/** Representación HTTP de un parámetro legal con su vigencia. */
export interface ParametroLegalRespuesta {
  id: string;
  codigo: string;
  nombre: string;
  valor: string;
  vigente_desde: string;
  vigente_hasta: string | null;
  descripcion: string | null;
  created_at: string;
}

/**
 * Convierte una fecha civil almacenada en UTC a texto `YYYY-MM-DD`.
 *
 * @param fecha - Fecha civil o `null`.
 * @returns La fecha en formato `YYYY-MM-DD` o `null`.
 */
export function fechaCivilTexto(fecha: Date | null): string | null {
  return fecha ? fecha.toISOString().slice(0, 10) : null;
}

/**
 * Presenta una fila de `parametro_legal` con fechas legibles y valor decimal en texto.
 *
 * @param fila - Registro de parámetro legal.
 * @returns La fila normalizada para la respuesta HTTP.
 */
export function presentarParametroLegal(
  fila: FilaParametroLegal
): ParametroLegalRespuesta {
  return {
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    valor: fila.valor.toString(),
    vigente_desde: fechaCivilTexto(fila.vigente_desde) ?? '',
    vigente_hasta: fechaCivilTexto(fila.vigente_hasta),
    descripcion: fila.descripcion,
    created_at: fila.created_at.toISOString(),
  };
}
