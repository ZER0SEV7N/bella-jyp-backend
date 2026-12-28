//src/modules/RRHH/organizacion/use-cases/carga-masiva/validarCargaMasiva.useCase.ts
import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import type { CargaMasivaFilaDTO } from '@jyp/shared-contracts';
import { CargaMasivaFilaSchema } from '@jyp/shared-contracts';
import { Readable } from 'node:stream';
import { mapearFilaRaw, mapearCsvBuffer, mapearExcelBuffer } from './helpers/mapeador.helpers';
import {
  clasificarEmpleadoCarga,
  mensajeEmpleadoCesado,
  type ClasificacionFilaCarga,
} from './helpers/clasificacion-carga.helper';
import { prepararCatalogosCargaMasiva } from './helpers/catalogos-carga-masiva.helper';
import { validarCatalogosFilaCarga } from './helpers/validar-catalogos-carga-masiva.helper';
import { MAX_FILAS_CARGA_MASIVA } from './helpers/limites-carga-masiva.constants';
import { agregarErroresFilaCarga } from './helpers/errores-prevalidacion-carga.helper';

/**
 * interfaz de error detectado en una fila durante la pre-validación de la carga masiva.
 */
export interface ErrorPreValidacionDetalle {
  fila: number; //Número de fila en el archivo (1-indexado)
  columna: string; //Nombre de la columna donde ocurrió el error
  valor_recibido: any; //Valor recibido en la fila
  mensaje: string; //Mensaje de error descriptivo
  clasificacion?: ClasificacionFilaCarga; //Clasificación cuando la fila fue rechazada por estado del colaborador
}

/**
 * Fila válida de la carga masiva marcada con su clasificación contra la base de datos.
 */
export interface FilaValidaCargaMasiva extends CargaMasivaFilaDTO {
  clasificacion: Exclude<ClasificacionFilaCarga, 'cesado'>;
}

/**
 * Conteo de filas clasificadas durante la pre-validación.
 */
export interface ResumenClasificacionCargaMasiva {
  nuevo: number;
  existe: number;
  cesado: number;
}

/**
 * Interfaz de resultado de la pre-validación de la carga masiva.
 */
export interface ReportePreValidacion {
  total_filas: number; //Número total de filas procesadas
  filas_validas: number; //Número de filas que pasaron la validación
  filas_invalidas: number; //Número de filas que fallaron la validación
  errores_detalle: ErrorPreValidacionDetalle[]; //Lista de errores detectados
  filas_validas_data: FilaValidaCargaMasiva[]; //Lista de filas válidas clasificadas para procesamiento posterior
  resumen_clasificacion: ResumenClasificacionCargaMasiva; //Conteo explícito de filas nuevo/existe/cesado
}

interface FilaFormateada {
  numeroFila: number;
  data: CargaMasivaFilaDTO;
}

/**
 * Caso de uso para realizar la PRE-VALIDACIÓN (Dry Run) de un archivo Excel (.xlsx) o CSV.
 * - No efectúa escrituras en la base de datos.
 * - Detecta automáticamente codificaciones (UTF-8, Windows-1252) y formatos (.xlsx vs .csv).
 * - Sanitiza y mapea alias de columnas.
 * - Clasifica cada fila válida como `nuevo`, `existe` o `cesado` según el documento en base de datos.
 * - Rechaza las filas de colaboradores cesados con un motivo claro.
 * - Devuelve el reporte detallado con las filas listas para confirmar.
 */
@Injectable()
export class ValidarCargaMasivaUseCase {
  private readonly logger = new Logger(ValidarCargaMasivaUseCase.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta la pre-validación de un archivo de carga masiva.
   * @param filename - Nombre del archivo.
   * @param mimeType - Tipo MIME del archivo.
   * @param stream - Flujo de datos del archivo.
   * @returns Reporte de pre-validación con la clasificación de cada fila.
   */
  async execute(filename: string, mimeType: string, stream: Readable): Promise<ReportePreValidacion> {
    this.logger.log(`Iniciando pre-validación de archivo masivo: ${filename} (${mimeType})...`);

    const bufferCompleto = await this.leerBuffer(stream);
    const filasSanitizadasRaw = await this.mapearArchivo(filename, mimeType, bufferCompleto);

    if (filasSanitizadasRaw.length === 0) throw new BadRequestException('No se encontraron registros de datos en la hoja del archivo.');
    if (filasSanitizadasRaw.length > MAX_FILAS_CARGA_MASIVA)
      throw new BadRequestException(
        `El archivo supera el máximo de ${MAX_FILAS_CARGA_MASIVA} filas permitidas para la carga masiva.`
      );

    const { errores, filasValidas, resumenClasificacion } =
      await this.validarFilas(filasSanitizadasRaw);

    return {
      total_filas: filasSanitizadasRaw.length,
      filas_validas: filasValidas.length,
      filas_invalidas: new Set(errores.map((error) => error.fila)).size,
      errores_detalle: errores,
      filas_validas_data: filasValidas,
      resumen_clasificacion: resumenClasificacion,
    };
  }

  /**
   * metodo auxiliar para leer el buffer completo de un stream.
   * @param stream - El stream del cual leer el buffer.
   * @returns Una promesa que se resuelve con el buffer completo.
   */
  private async leerBuffer(stream: Readable): Promise<Buffer> {
    const chunks: Buffer[] = [];

    for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));

    const bufferCompleto = Buffer.concat(chunks);
    if (bufferCompleto.length === 0) throw new BadRequestException('El archivo está vacío.');

    return bufferCompleto;
  }

  /**
   * metodo para mapear y parsear un archivo de carga masiva.
   * @param filename - Nombre del archivo.
   * @param mimeType - Tipo MIME del archivo.
   * @param bufferCompleto - Buffer completo del archivo.
   * @returns Una promesa que se resuelve con un arreglo de objetos representando las filas del archivo.
   */
  private async mapearArchivo(filename: string, mimeType: string, bufferCompleto: Buffer): Promise<Record<string, any>[]> {
    const esExcel = filename.toLowerCase().endsWith('.xlsx') || mimeType.includes('spreadsheetml') || mimeType.includes('excel');

    if (esExcel) return mapearExcelBuffer(bufferCompleto);

    return mapearCsvBuffer(bufferCompleto);
  }

  /**
   * Valida el formato de cada fila y luego las clasifica contra la base de datos.
   * @param filasSanitizadasRaw - Arreglo de objetos representando las filas del archivo.
   * @returns Errores, filas válidas clasificadas y resumen por clasificación.
   */
  private async validarFilas(filasSanitizadasRaw: Record<string, any>[]): Promise<{
    errores: ErrorPreValidacionDetalle[];
    filasValidas: FilaValidaCargaMasiva[];
    resumenClasificacion: ResumenClasificacionCargaMasiva;
  }> {
    const errores: ErrorPreValidacionDetalle[] = [];
    const formateadas: FilaFormateada[] = [];
    const documentosVistos = new Map<string, number>();
    let numeroFila = 1;

    //Iterar sobre cada fila del archivo y validar el formato según el esquema compartido
    for (const filaRaw of filasSanitizadasRaw) {
      numeroFila++;
      const objetoEstandar = mapearFilaRaw(filaRaw);
      if (!objetoEstandar.nro_documento) {
        errores.push({
          fila: numeroFila,
          columna: 'nro_documento',
          valor_recibido: objetoEstandar.nro_documento,
          mensaje: 'El número de documento es obligatorio.',
        });
        continue;
      }

      const validacion = CargaMasivaFilaSchema.safeParse(objetoEstandar);
      if (!validacion.success) {
        agregarErroresFilaCarga(
          validacion.error.issues,
          objetoEstandar,
          numeroFila,
          errores
        );
        continue;
      }

      //CMA-F4: un documento repetido dentro del archivo se rechaza desde la segunda aparición.
      const documento = validacion.data.nro_documento.trim();
      const filaPrevia = documentosVistos.get(documento);
      if (filaPrevia !== undefined) {
        errores.push({
          fila: numeroFila,
          columna: 'nro_documento',
          valor_recibido: documento,
          mensaje: `El documento '${documento}' está duplicado en el archivo; ya aparece en la fila ${filaPrevia}.`,
        });
        continue;
      }
      documentosVistos.set(documento, numeroFila);
      formateadas.push({ numeroFila, data: validacion.data });
    }

    const formateadasValidas = await this.filtrarCatalogos(formateadas, errores);
    const { filasValidas, erroresCesados, resumenClasificacion } =
      await this.clasificarFilas(formateadasValidas);
    errores.push(...erroresCesados);

    return { errores, filasValidas, resumenClasificacion };
  }

  /**
   * Valida áreas, cargos, jornadas, AFP y bancos existentes contra los catálogos (CMA-F2/F3).
   * Las filas con catálogos inexistentes se reportan como errores y no pasan a clasificación.
   */
  private async filtrarCatalogos(
    formateadas: FilaFormateada[],
    errores: ErrorPreValidacionDetalle[]
  ): Promise<FilaFormateada[]> {
    if (formateadas.length === 0) return [];
    const contexto = await prepararCatalogosCargaMasiva(
      this.prisma,
      formateadas.map((fila) => fila.data)
    );
    return formateadas.filter(({ numeroFila, data }) => {
      const erroresCatalogo = validarCatalogosFilaCarga(data, contexto);
      if (erroresCatalogo.length === 0) return true;
      errores.push(
        ...erroresCatalogo.map((error) => ({ ...error, fila: numeroFila }))
      );
      return false;
    });
  }

  /**
   * Consulta los documentos existentes en una sola consulta y marca cada fila como
   * `nuevo`, `existe` o `cesado`; los cesados se devuelven como errores rechazados.
   */
  private async clasificarFilas(formateadas: FilaFormateada[]): Promise<{
    filasValidas: FilaValidaCargaMasiva[];
    erroresCesados: ErrorPreValidacionDetalle[];
    resumenClasificacion: ResumenClasificacionCargaMasiva;
  }> {
    const documentos = [
      ...new Set(formateadas.map((fila) => fila.data.nro_documento.trim())),
    ];
    const existentes =
      documentos.length === 0
        ? []
        : await this.prisma.empleados.findMany({
            where: { nro_documento: { in: documentos } },
            select: {
              nro_documento: true,
              estado_laboral: true,
              deleted_at: true,
              activo: true,
            },
          });
    const porDocumento = new Map(
      existentes.map((empleado) => [empleado.nro_documento, empleado])
    );
    const filasValidas: FilaValidaCargaMasiva[] = [];
    const erroresCesados: ErrorPreValidacionDetalle[] = [];
    const resumenClasificacion: ResumenClasificacionCargaMasiva = {
      nuevo: 0,
      existe: 0,
      cesado: 0,
    };

    for (const { numeroFila, data } of formateadas) {
      const documento = data.nro_documento.trim();
      const clasificacion = clasificarEmpleadoCarga(
        porDocumento.get(documento) ?? null
      );
      resumenClasificacion[clasificacion]++;

      if (clasificacion === 'cesado') {
        erroresCesados.push({
          fila: numeroFila,
          columna: 'nro_documento',
          valor_recibido: data.nro_documento,
          mensaje: mensajeEmpleadoCesado(documento),
          clasificacion: 'cesado',
        });
        continue;
      }

      filasValidas.push({ ...data, clasificacion });
    }

    return { filasValidas, erroresCesados, resumenClasificacion };
  }

}
