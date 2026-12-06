//src/modules/core/audit/helpers/auditoria-referencias.constants.ts
import type {
  AccionVistaAuditoria,
  EntidadReferenciaAuditoria,
  TipoAfectadoAuditoria,
} from '../config/auditoria-tablas.config';

/** Entidad a consultar para obtener el nombre de cada tipo de afectado. */
export const ENTIDAD_POR_AFECTADO: Partial<
  Record<TipoAfectadoAuditoria, EntidadReferenciaAuditoria>
> = {
  empleado: 'empleado',
  area: 'area',
  cargo: 'cargo',
  jornada: 'jornada',
};

/** Acciones técnicas masivas traducidas a la acción de negocio. */
export const ACCION_MASIVA: Record<string, AccionVistaAuditoria> = {
  CREATEMANY: 'CREACION',
  UPDATEMANY: 'EDICION',
  DELETEMANY: 'ELIMINACION',
};

/** Verbo de resumen para cada acción de negocio masiva. */
export const VERBO_MASIVO: Record<AccionVistaAuditoria, string> = {
  CREACION: 'Creó',
  EDICION: 'Editó',
  BAJA: 'Dio de baja',
  REACTIVACION: 'Reactivó',
  ELIMINACION: 'Eliminó',
};
