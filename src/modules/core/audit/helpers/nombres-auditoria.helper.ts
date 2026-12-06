//src/modules/core/audit/helpers/nombres-auditoria.helper.ts
import type { EntidadReferenciaAuditoria } from '../config/auditoria-tablas.config';

/** Nombre legible de un registro referenciado y un dato corto que ayuda a reconocerlo. */
export interface NombreResueltoAuditoria {
  nombre: string;
  detalle: string | null;
}

/** Nombres ya resueltos, por entidad y por ID. */
export type NombresResueltosAuditoria = Record<
  EntidadReferenciaAuditoria,
  Map<string, NombreResueltoAuditoria>
>;

/**
 * Crea el contenedor vacío de nombres resueltos.
 *
 * @returns Un mapa vacío por cada entidad referenciable.
 */
export function crearNombresResueltosVacios(): NombresResueltosAuditoria {
  return {
    empleado: new Map(),
    area: new Map(),
    cargo: new Map(),
    jornada: new Map(),
    banco: new Map(),
    afp: new Map(),
    regimen: new Map(),
    tipo_documento: new Map(),
    derechohabiente: new Map(),
    usuario: new Map(),
  };
}

/**
 * Convierte un nombre técnico en texto legible: `HIJO_MENOR` → `Hijo menor`.
 *
 * @param valor - Nombre técnico o valor de enum.
 * @returns El texto con espacios y la primera letra en mayúscula.
 */
export function humanizarAuditoria(valor: string): string {
  const texto = valor.replaceAll('_', ' ').trim().toLowerCase();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
