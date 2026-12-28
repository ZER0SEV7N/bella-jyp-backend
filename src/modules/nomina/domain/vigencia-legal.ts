//src/modules/nomina/domain/vigencia-legal.ts

/**
 * Resultado de resolver la vigencia aplicable de un parámetro legal o comisión AFP.
 */
export interface SeleccionVigenciaLegal<T> {
  seleccionado: T | null;
  esRespaldo: boolean;
  superpuestas: boolean;
}

/**
 * Indica si un rango de vigencia civil cubre la fecha de referencia (extremos incluidos).
 */
export function vigenciaCubreFecha(
  inicio: Date,
  fin: Date | null,
  referencia: Date
): boolean {
  if (inicio.getTime() > referencia.getTime()) return false;
  return fin === null || fin.getTime() >= referencia.getTime();
}

/**
 * Resuelve la única vigencia que cubre la fecha de referencia.
 * Si ninguna cubre la fecha, devuelve el último registro conocido cuyo inicio no sea posterior
 * a la referencia, marcado como respaldo controlado. Si hay más de una vigencia activa
 * simultánea, marca superposición para que el llamador rechace el cálculo.
 */
export function seleccionarVigenciaLegal<T>(
  candidatos: T[],
  obtenerInicio: (candidato: T) => Date,
  obtenerFin: (candidato: T) => Date | null,
  referencia: Date
): SeleccionVigenciaLegal<T> {
  const disponibles = candidatos.filter(
    (candidato) => obtenerInicio(candidato).getTime() <= referencia.getTime()
  );
  const vigentes = disponibles.filter((candidato) =>
    vigenciaCubreFecha(
      obtenerInicio(candidato),
      obtenerFin(candidato),
      referencia
    )
  );
  if (vigentes.length > 1)
    return { seleccionado: null, esRespaldo: false, superpuestas: true };
  if (vigentes.length === 1)
    return { seleccionado: vigentes[0], esRespaldo: false, superpuestas: false };
  if (disponibles.length === 0)
    return { seleccionado: null, esRespaldo: false, superpuestas: false };

  const respaldo = [...disponibles].sort(
    (a, b) => obtenerInicio(b).getTime() - obtenerInicio(a).getTime()
  )[0];

  return { seleccionado: respaldo, esRespaldo: true, superpuestas: false };
}

/**
 * Calcula los días calendario restantes entre la fecha de referencia y un vencimiento.
 */
export function diasHastaFecha(fin: Date, referencia: Date): number {
  const milisegundosPorDia = 86_400_000;
  return Math.round((fin.getTime() - referencia.getTime()) / milisegundosPorDia);
}
