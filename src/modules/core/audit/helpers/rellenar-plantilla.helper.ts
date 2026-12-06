//src/modules/core/audit/helpers/rellenar-plantilla.helper.ts
/** Paréntesis vacíos que deja una variable sin valor, del más largo al más corto. */
const PARENTESIS_VACIOS = [' ( )', ' ()', '( )', '()'];

/** Puntuación que no debe quedar precedida de un espacio. */
const PUNTUACION_SIN_ESPACIO_PREVIO = [',', '.', ':'];

/**
 * Rellena una plantilla de resumen con sus valores y deja el texto limpio: sin paréntesis vacíos,
 * con un solo espacio entre palabras y sin espacio antes de `,`, `.` o `:`. La limpieza se hace
 * con cadenas de longitud fija (no con expresiones con cuantificadores encadenados, que pueden
 * retroceder de forma super-lineal).
 *
 * @param plantilla - Texto con variables `{campo}` o `{campo.detalle}`.
 * @param valores - Valor de cada variable; una variable sin valor se reemplaza por texto vacío.
 * @returns El resumen limpio.
 */
export function rellenarPlantilla(
  plantilla: string,
  valores: Record<string, string>
): string {
  const relleno = plantilla.replace(
    /\{([\w.]+)\}/g,
    (_, nombre: string) => valores[nombre] ?? ''
  );
  let texto = relleno.split(/\s+/).filter(Boolean).join(' ');
  for (const vacio of PARENTESIS_VACIOS) texto = texto.split(vacio).join('');
  for (const signo of PUNTUACION_SIN_ESPACIO_PREVIO) {
    texto = texto.split(` ${signo}`).join(signo);
  }
  return texto.trim();
}
