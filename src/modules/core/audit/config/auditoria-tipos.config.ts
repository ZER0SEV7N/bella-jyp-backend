//src/modules/core/audit/config/auditoria-tipos.config.ts

import type {
  AccionVistaAuditoria,
  TipoAfectadoAuditoria,
  TipoCampoAuditoria,
} from '@jyp/shared-contracts';

export type { AccionVistaAuditoria, TipoAfectadoAuditoria, TipoCampoAuditoria };

/**
 * Entidades a las que puede apuntar un campo de tipo `referencia`.
 */
export type EntidadReferenciaAuditoria =
  | 'empleado'
  | 'area'
  | 'cargo'
  | 'jornada'
  | 'banco'
  | 'afp'
  | 'regimen'
  | 'tipo_documento'
  | 'derechohabiente'
  | 'usuario';

/**
 * Etiqueta legible de cada acción de negocio.
 */
export const ETIQUETAS_ACCION_AUDITORIA: Record<AccionVistaAuditoria, string> =
  {
    CREACION: 'Creación',
    EDICION: 'Edición',
    BAJA: 'Baja',
    REACTIVACION: 'Reactivación',
    ELIMINACION: 'Eliminación',
  };

/**
 * Cómo se obtiene el afectado de una tabla:
 * - `propio`: el `registro_id` de la fila es el afectado (por ejemplo `empleados`).
 * - `campo`: el afectado sale de un campo de la fila (por ejemplo `empleado_id`).
 * - `derechohabiente`: el campo apunta a un derechohabiente y el afectado es su empleado
 *   (requiere una consulta extra).
 * - `ninguno`: el afectado es la empresa y no tiene id.
 */
export interface OrigenAfectadoAuditoria {
  tipo: TipoAfectadoAuditoria;
  origen: 'propio' | 'campo' | 'derechohabiente' | 'ninguno';
  campo?: string;
}

/**
 * Descripción de un campo de negocio de una tabla auditada.
 */
export interface CampoAuditoriaConfig {
  etiqueta: string;
  tipo: TipoCampoAuditoria;
  /**
   * Solo en `referencia`: entidad cuyo nombre reemplaza al ID.
   */
  entidad?: EntidadReferenciaAuditoria;
  /**
   * Solo en `enum`: etiqueta legible de cada valor. Si falta uno, se humaniza el valor.
   */
  opciones?: Record<string, string>;
  /**
   * El campo no se muestra al usuario (IDs de contexto sin entidad, rutas de archivos).
   */
  oculto?: boolean;
  /**
   * Solo en `lista`: propiedad del objeto guardado donde está la lista (por ejemplo `dias`).
   * Cuando existe, la comparación mira `valor[ruta]` en vez del valor completo.
   */
  ruta?: string;
  /**
   * Solo en `lista`: cómo identificar y describir cada elemento.
   */
  elemento?: {
    /**
     * Propiedad que identifica al elemento (por ejemplo `dia`). Sin ella se usa la posición.
     */
    clave?: string;
    /**
     * Cómo mostrar la clave: `fecha` la muestra como `01/11 dom`.
     */
    formatoClave?: 'fecha';
    /**
     * Etiquetas de los valores de la clave (por ejemplo `LUNES` → `Lunes`).
     */
    etiquetas?: Record<string, string>;
    /**
     * Campos conocidos del elemento; los demás se muestran con su nombre humanizado.
     */
    campos?: Record<string, CampoAuditoriaConfig>;
  };
}

/**
 * Plantillas de resumen por acción; admiten `{afectado}`, `{campos}`, `{nombre_del_campo}` y, en
 * campos de tipo `referencia`, `{nombre_del_campo.detalle}` (dato corto del registro referenciado).
 */
export type PlantillasResumenAuditoria = Partial<
  Record<AccionVistaAuditoria, string>
>;

/**
 * Configuración de una tabla auditada visible para RRHH.
 */
export interface TablaAuditoriaConfig {
  moduloEtiqueta: string;
  afectado: OrigenAfectadoAuditoria;
  campos: Record<string, CampoAuditoriaConfig>;
  resumen: PlantillasResumenAuditoria;
  /**
   * Plantilla por estado del registro (AUD-M3). Se elige antes que `resumen[accion]`
   * para que validar o declarar una planilla no se lea como una edición genérica.
   */
  resumenPorEstado?: Record<string, string>;
}
