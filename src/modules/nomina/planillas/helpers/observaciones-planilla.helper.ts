//src/modules/nomina/planillas/helpers/observaciones-planilla.helper.ts
import { HttpException } from '@nestjs/common';

/**
 * Códigos estables de las observaciones del cálculo de planilla (PLA-M13).
 * El frontend agrupa y enlaza por código en lugar de comparar textos.
 */
export type CodigoObservacionPlanilla =
  | 'ASISTENCIA_NO_APROBADA'
  | 'ASISTENCIA_DESACTUALIZADA'
  | 'ASISTENCIA_INCOMPLETA'
  | 'ASISTENCIA_CON_PENDIENTES'
  | 'NOVEDADES_PENDIENTES'
  | 'DSO_PENDIENTE'
  | 'SIN_JORNADA'
  | 'MES_DE_CESE'
  | 'NETO_NEGATIVO'
  | 'REGLA_MOTOR'
  | 'PLANILLA_NO_ABIERTA'
  | 'DATOS_FINANCIEROS_FALTANTES'
  | 'PERIODO_FUTURO'
  | 'EMPRESA_INCOMPLETA'
  | 'ERROR_NEGOCIO';

/**
 * Observación de negocio de un colaborador durante el cálculo masivo.
 */
export interface ObservacionPlanilla {
  empleado_id: string;
  codigo: CodigoObservacionPlanilla;
  detalle: string;
}

/**
 * Acumulado de observaciones por código para el informe del trabajo.
 */
export interface ResumenObservacionesPlanilla {
  porCodigo: Record<string, number>;
}

/**
 * Reglas de respaldo para errores anteriores que aún no adjuntan `codigo` (PLA-M13).
 * El orden importa: las causas más específicas van primero.
 */
const REGLAS_CODIGO: ReadonlyArray<{
  codigo: CodigoObservacionPlanilla;
  marca: RegExp;
}> = [
  { codigo: 'NOVEDADES_PENDIENTES', marca: /novedades pendientes/i },
  {
    codigo: 'ASISTENCIA_CON_PENDIENTES',
    marca: /días? por resolver|asistencia[^.]*pendientes/i,
  },
  {
    codigo: 'ASISTENCIA_DESACTUALIZADA',
    marca: /no corresponde a sus fuentes|no está vigente/i,
  },
  { codigo: 'ASISTENCIA_INCOMPLETA', marca: /incompleta/i },
  {
    codigo: 'ASISTENCIA_NO_APROBADA',
    marca: /no está aprobada|asistencia aprobada/i,
  },
  { codigo: 'DSO_PENDIENTE', marca: /descanso semanal|DSO/i },
  { codigo: 'SIN_JORNADA', marca: /jornada vigente/i },
  { codigo: 'MES_DE_CESE', marca: /mes de cese/i },
  { codigo: 'NETO_NEGATIVO', marca: /negativ/i },
  { codigo: 'EMPRESA_INCOMPLETA', marca: /datos de la empresa|empresa/i },
];

/**
 * Extrae el mensaje legible de una excepción HTTP, sin exponer objetos completos.
 */
export function detalleObservacion(error: HttpException): string {
  const respuesta = error.getResponse();
  if (typeof respuesta === 'string') return respuesta;

  const datos = respuesta as { detail?: string; message?: string | string[] };
  const mensaje = datos.detail ?? datos.message ?? error.message;
  return Array.isArray(mensaje) ? mensaje.join('; ') : mensaje;
}

/**
 * Resuelve el código estable de una observación: usa el `codigo` del error cuando existe
 * y, si no, aplica las reglas declarativas sobre el texto.
 */
export function codigoObservacionPlanilla(
  error: HttpException
): CodigoObservacionPlanilla {
  const respuesta = error.getResponse();
  if (typeof respuesta === 'object' && respuesta !== null) {
    const codigo = (respuesta as { codigo?: unknown }).codigo;
    if (typeof codigo === 'string') return codigo as CodigoObservacionPlanilla;
  }

  const texto = `${detalleObservacion(error)} ${error.message}`;
  return (
    REGLAS_CODIGO.find(({ marca }) => marca.test(texto))?.codigo ??
    'ERROR_NEGOCIO'
  );
}

/**
 * Crea el acumulador vacío del resumen por código.
 */
export function crearResumenObservaciones(): ResumenObservacionesPlanilla {
  return { porCodigo: {} };
}

/**
 * Suma una observación al resumen por código.
 */
export function registrarObservacion(
  resumen: ResumenObservacionesPlanilla,
  codigo: string
): void {
  resumen.porCodigo[codigo] = (resumen.porCodigo[codigo] ?? 0) + 1;
}
