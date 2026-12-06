//src/modules/core/audit/helpers/fila-auditoria-actividad.helper.ts
/** Fila de `audit_log` con el usuario que hizo el cambio, tal como la leen los casos de uso. */
export interface FilaAuditoriaActividad {
  id: string;
  created_at: Date;
  accion: string;
  tabla_afectada: string;
  registro_id: string;
  valores_antes: unknown;
  valores_despues: unknown;
  afectado_tipo: string | null;
  afectado_id: string | null;
  usuarios: {
    id: string;
    rol: string;
    email: string;
    empleados: { nombre: string; apellido: string } | null;
  } | null;
}

/** Selección del usuario (actor) que deben incluir las consultas de actividad. */
export const INCLUIR_ACTOR_AUDITORIA = {
  usuarios: {
    select: {
      id: true,
      rol: true,
      email: true,
      empleados: { select: { nombre: true, apellido: true } },
    },
  },
} as const;
