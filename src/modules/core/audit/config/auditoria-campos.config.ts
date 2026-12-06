//src/modules/core/audit/config/auditoria-campos.config.ts
import type {
  CampoAuditoriaConfig,
  EntidadReferenciaAuditoria,
} from './auditoria-tipos.config';

export const texto = (etiqueta: string): CampoAuditoriaConfig => ({
  etiqueta,
  tipo: 'texto',
});
export const fecha = (etiqueta: string): CampoAuditoriaConfig => ({
  etiqueta,
  tipo: 'fecha',
});
export const fechaHora = (etiqueta: string): CampoAuditoriaConfig => ({
  etiqueta,
  tipo: 'fecha_hora',
});
export const hora = (etiqueta: string): CampoAuditoriaConfig => ({
  etiqueta,
  tipo: 'hora',
});
export const booleano = (etiqueta: string): CampoAuditoriaConfig => ({
  etiqueta,
  tipo: 'booleano',
});
export const moneda = (etiqueta: string): CampoAuditoriaConfig => ({
  etiqueta,
  tipo: 'moneda',
});
export const numero = (etiqueta: string): CampoAuditoriaConfig => ({
  etiqueta,
  tipo: 'numero',
});
export const opcion = (
  etiqueta: string,
  opciones: Record<string, string> = {}
): CampoAuditoriaConfig => ({ etiqueta, tipo: 'enum', opciones });
export const referencia = (
  etiqueta: string,
  entidad: EntidadReferenciaAuditoria
): CampoAuditoriaConfig => ({ etiqueta, tipo: 'referencia', entidad });
export const oculto = (etiqueta: string): CampoAuditoriaConfig => ({
  etiqueta,
  tipo: 'texto',
  oculto: true,
});

export const OPCIONES_ESTADO_CIVIL = {
  SOLTERO: 'Soltero',
  CASADO: 'Casado',
  CONVIVIENTE: 'Conviviente',
  DIVORCIADO: 'Divorciado',
  VIUDO: 'Viudo',
};
export const OPCIONES_SEXO = {
  MASCULINO: 'Masculino',
  FEMENINO: 'Femenino',
};
export const OPCIONES_TIPO_CUENTA = {
  SUELDO: 'Sueldo',
  AHORROS: 'Ahorros',
  CORRIENTE: 'Corriente',
};
export const OPCIONES_DIA = {
  LUNES: 'Lunes',
  MARTES: 'Martes',
  MIERCOLES: 'Miércoles',
  JUEVES: 'Jueves',
  VIERNES: 'Viernes',
  SABADO: 'Sábado',
  DOMINGO: 'Domingo',
};

export const CAMPOS_BAJA = {
  activo: booleano('Activo'),
  deleted_at: fechaHora('Fecha de baja'),
};
