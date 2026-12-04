//src/common/constants/modalidades-contrato.constant.ts

/**
 * Catálogo oficial de modalidades de contrato (CON-M1).
 * `contratos.tipo_modalidad` es texto libre en la base de datos, por lo que estos códigos
 * son la única fuente válida para crear, editar o renovar un contrato.
 */
export const MODALIDADES_CONTRATO = [
  { codigo: 'INDEFINIDO', descripcion: 'Indefinido' },
  { codigo: 'PLAZO_FIJO', descripcion: 'Plazo fijo' },
  {
    codigo: 'NECESIDAD_DEL_MERCADO',
    descripcion: 'Necesidad del mercado',
  },
  { codigo: 'INICIO_DE_ACTIVIDAD', descripcion: 'Inicio de actividad' },
  {
    codigo: 'OBRA_DETERMINADA',
    descripcion: 'Obra determinada o servicio específico',
  },
  { codigo: 'OCASIONAL', descripcion: 'Ocasional' },
  { codigo: 'SUPLENCIA', descripcion: 'Suplencia' },
] as const;

export type CodigoModalidadContrato =
  (typeof MODALIDADES_CONTRATO)[number]['codigo'];

const CODIGOS_MODALIDAD_CONTRATO: ReadonlySet<string> = new Set(
  MODALIDADES_CONTRATO.map((modalidad) => modalidad.codigo)
);

/** Indica si el valor corresponde a una modalidad del catálogo oficial. */
export function esModalidadContratoValida(
  valor: string
): valor is CodigoModalidadContrato {
  return CODIGOS_MODALIDAD_CONTRATO.has(valor);
}
