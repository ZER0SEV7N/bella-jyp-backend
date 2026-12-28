//src/modules/RRHH/common/apellidos.helper.ts

export interface ApellidosSeparados {
  apellido: string;
  apellido_paterno: string;
  apellido_materno: string;
}

export interface EntradaApellidos {
  apellido?: string | null;
  apellido_paterno?: string | null;
  apellido_materno?: string | null;
}

function limpiarEspacios(valor?: string | null): string {
  return (valor ?? '').trim().replace(/\s+/g, ' ');
}

/**
 * Separa un apellido completo en paterno y materno sin perder información.
 * El primer token es el apellido paterno y el resto el materno; si no hay espacio,
 * el materno queda vacío para revisión de RRHH.
 * @param apellido - Apellido completo ingresado por el usuario.
 * @returns Apellidos normalizados.
 */
export function separarApellido(apellido?: string | null): {
  paterno: string;
  materno: string;
} {
  const limpio = limpiarEspacios(apellido);
  if (!limpio) return { paterno: '', materno: '' };
  const [paterno, ...resto] = limpio.split(' ');
  return { paterno, materno: resto.join(' ') };
}

/**
 * Resuelve los apellidos de un colaborador a partir de `apellido` completo o de los
 * campos separados `apellido_paterno` y `apellido_materno` (INT-F5).
 * Si llegan separados, compone `apellido`; si solo llega el apellido completo, deriva
 * paterno y materno de forma determinista.
 * @param entrada - Campos de apellidos recibidos o existentes.
 * @returns Objeto con `apellido` sincronizado y los apellidos separados.
 */
export function resolverApellidos(
  entrada: EntradaApellidos
): ApellidosSeparados {
  const apellidoLimpio = limpiarEspacios(entrada.apellido);
  const paternoLimpio = limpiarEspacios(entrada.apellido_paterno);
  const maternoLimpio = limpiarEspacios(entrada.apellido_materno);

  if (paternoLimpio || maternoLimpio) {
    if (!paternoLimpio && apellidoLimpio) {
      const separado = separarApellido(apellidoLimpio);
      return {
        apellido: apellidoLimpio,
        apellido_paterno: separado.paterno,
        apellido_materno: separado.materno,
      };
    }
    const apellido = `${paternoLimpio} ${maternoLimpio}`.trim();
    return {
      apellido: apellido || apellidoLimpio,
      apellido_paterno: paternoLimpio,
      apellido_materno: maternoLimpio,
    };
  }

  const separado = separarApellido(apellidoLimpio);
  return {
    apellido: apellidoLimpio,
    apellido_paterno: separado.paterno,
    apellido_materno: separado.materno,
  };
}

/**
 * Resuelve los apellidos durante una edición parcial conservando los valores actuales
 * cuando el payload no envía un componente.
 * @param payload - Campos de apellidos recibidos en la edición.
 * @param actual - Valores actuales almacenados del empleado.
 * @returns Apellidos sincronizados para persistir.
 */
export function resolverApellidosEdicion(
  payload: EntradaApellidos,
  actual: EntradaApellidos
): ApellidosSeparados {
  const enviaSeparados =
    payload.apellido_paterno !== undefined ||
    payload.apellido_materno !== undefined;

  if (enviaSeparados) {
    const paterno =
      payload.apellido_paterno !== undefined
        ? payload.apellido_paterno
        : actual.apellido_paterno;
    const materno =
      payload.apellido_materno !== undefined
        ? payload.apellido_materno
        : actual.apellido_materno;
    return resolverApellidos({
      apellido: payload.apellido,
      apellido_paterno: paterno,
      apellido_materno: materno,
    });
  }

  if (payload.apellido !== undefined)
    return resolverApellidos({ apellido: payload.apellido });

  return resolverApellidos(actual);
}
