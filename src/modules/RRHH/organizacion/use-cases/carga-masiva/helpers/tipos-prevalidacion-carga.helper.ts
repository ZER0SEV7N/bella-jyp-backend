//src/modules/RRHH/organizacion/use-cases/carga-masiva/helpers/tipos-prevalidacion-carga.helper.ts
import type { CargaMasivaFilaDTO } from '@jyp/shared-contracts';
import type { ClasificacionFilaCarga } from './clasificacion-carga.helper';
import type {
  PaginacionErroresCarga,
  ResumenErroresCarga,
} from './paginacion-errores-carga.helper';

/** Error detectado en una fila durante la pre-validación de la carga masiva. */
export interface ErrorPreValidacionDetalle {
  fila: number; //Número de fila en el archivo (1-indexado)
  columna: string; //Nombre de la columna donde ocurrió el error
  valor_recibido: any; //Valor recibido en la fila
  mensaje: string; //Mensaje de error descriptivo
  clasificacion?: ClasificacionFilaCarga; //Clasificación cuando la fila fue rechazada por estado del colaborador
}

/** Fila válida de la carga masiva marcada con su clasificación contra la base de datos. */
export interface FilaValidaCargaMasiva extends CargaMasivaFilaDTO {
  clasificacion: Exclude<ClasificacionFilaCarga, 'cesado'>;
}

/** Conteo de filas clasificadas durante la pre-validación. */
export interface ResumenClasificacionCargaMasiva {
  nuevo: number;
  existe: number;
  cesado: number;
}

/** Resultado de la pre-validación de la carga masiva. */
export interface ReportePreValidacion {
  total_filas: number; //Número total de filas procesadas
  filas_validas: number; //Número de filas que pasaron la validación
  filas_invalidas: number; //Número de filas que fallaron la validación
  total_errores: number; //Total real de errores detectados (CMA-M2)
  resumen_errores: ResumenErroresCarga[]; //Conteo de errores por causa
  paginacion_errores: PaginacionErroresCarga; //Metadatos de la página de errores devuelta
  errores_detalle: ErrorPreValidacionDetalle[]; //Errores de la página solicitada
  filas_validas_data: FilaValidaCargaMasiva[]; //Lista de filas válidas clasificadas para procesamiento posterior
  resumen_clasificacion: ResumenClasificacionCargaMasiva; //Conteo explícito de filas nuevo/existe/cesado
}

/** Fila ya validada por el contrato antes de clasificarse. */
export interface FilaFormateada {
  numeroFila: number;
  data: CargaMasivaFilaDTO;
}
