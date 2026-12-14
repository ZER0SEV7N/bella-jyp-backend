//src/modules/core/audit/helpers/presentar-actividad.helper.ts
import {
  ETIQUETAS_ACCION_AUDITORIA,
  RESUMEN_GENERICO_AUDITORIA,
  TABLAS_AUDITORIA,
  obtenerConfigCampoAuditoria,
  type AccionVistaAuditoria,
} from '../config/auditoria-tablas.config';
import type {
  CambioActividadAuditoria,
  DetalleActividadAuditoria,
  FilaActividadAuditoria,
} from '@jyp/shared-contracts';
import {
  clasificarAccionAuditoria,
  comoValores,
} from './clasificar-accion-auditoria.helper';
import {
  formatearValorAuditoria,
  humanizarAuditoria,
  type NombresResueltosAuditoria,
} from './formatear-valor-auditoria.helper';
import type { AfectadoAuditoria } from './resolver-afectado-auditoria.helper';
import {
  resolverNombresAuditoria,
  type ClienteNombresAuditoria,
} from './resolver-nombres-auditoria.helper';
import { obtenerAfectadoFila } from './obtener-afectado-fila.helper';
import { rellenarPlantilla } from './rellenar-plantilla.helper';
import {
  construirCambios,
  recolectarIds,
} from './construir-cambios-actividad.helper';
import {
  ACCION_MASIVA,
  ENTIDAD_POR_AFECTADO,
  VERBO_MASIVO,
} from './auditoria-referencias.constants';
import type { FilaAuditoriaActividad } from './fila-auditoria-actividad.helper';

export { INCLUIR_ACTOR_AUDITORIA } from './fila-auditoria-actividad.helper';
export type { FilaAuditoriaActividad } from './fila-auditoria-actividad.helper';
export { clasificarAccionAuditoria } from './clasificar-accion-auditoria.helper';
export { rellenarPlantilla } from './rellenar-plantilla.helper';

/**
 * Quita `{campos}` de una plantilla junto con el espacio y los dos puntos que lo anteceden.
 */
function quitarMarcadorCampos(plantilla: string): string {
  const marcador = '{campos}';
  const posicion = plantilla.indexOf(marcador);
  if (posicion === -1) return plantilla;

  const antes = plantilla.slice(0, posicion).trimEnd();
  const sinDosPuntos = antes.endsWith(':') ? antes.slice(0, -1) : antes;
  return sinDosPuntos + plantilla.slice(posicion + marcador.length);
}

/**
 * Contexto de presentación de una fila de actividad.
 */
interface ContextoResumen {
  afectado: FilaActividadAuditoria['afectado'];
  moduloEtiqueta: string;
  campos: string[];
  nombres: NombresResueltosAuditoria;
}

/**
 * Arma el resumen de una operación masiva; devuelve `null` si la acción no es masiva.
 */
function resumenMasivo(
  fila: FilaAuditoriaActividad,
  accion: AccionVistaAuditoria,
  afectado: FilaActividadAuditoria['afectado'],
  moduloEtiqueta: string
): string | null {
  if (!ACCION_MASIVA[fila.accion.toUpperCase()]) return null;

  const cantidad = comoValores(fila.valores_despues)?.registros_afectados;
  const registros =
    typeof cantidad === 'number'
      ? `${cantidad} registro(s)`
      : 'varios registros';
  const sufijo = afectado ? ` (${afectado.nombre})` : '';
  return `${VERBO_MASIVO[accion]} ${registros} de ${moduloEtiqueta}${sufijo}`;
}

/**
 * Elige la plantilla por estado (PLA-F11) y, si no existe, por acción o genérica.
 */
function plantillaResumen(
  fila: FilaAuditoriaActividad,
  accion: AccionVistaAuditoria,
  campos: string[]
): string {
  const tabla = TABLAS_AUDITORIA[fila.tabla_afectada];
  const estado = comoValores(fila.valores_despues)?.estado;
  const porEstado =
    typeof estado === 'string' ? tabla?.resumenPorEstado?.[estado] : undefined;
  const plantilla =
    porEstado ?? tabla?.resumen[accion] ?? RESUMEN_GENERICO_AUDITORIA[accion];
  return campos.length === 0 ? quitarMarcadorCampos(plantilla) : plantilla;
}

/**
 * Agrega un campo y su detalle de referencia al diccionario de la plantilla.
 */
function agregarValor(
  valores: Record<string, string>,
  fila: FilaAuditoriaActividad,
  campo: string,
  valor: unknown,
  nombres: NombresResueltosAuditoria
): void {
  const config = obtenerConfigCampoAuditoria(fila.tabla_afectada, campo);
  const texto = formatearValorAuditoria(config, valor, nombres);
  valores[campo] = texto === null ? '' : String(texto);

  if (
    config?.tipo === 'referencia' &&
    config.entidad &&
    typeof valor === 'string'
  )
    valores[`${campo}.detalle`] =
      nombres[config.entidad].get(valor)?.detalle ?? '';
}

/**
 * Construye los valores disponibles para rellenar la plantilla del resumen.
 */
function valoresResumen(
  fila: FilaAuditoriaActividad,
  contexto: ContextoResumen
): Record<string, string> {
  const { afectado, moduloEtiqueta, campos, nombres } = contexto;
  const valores: Record<string, string> = {
    afectado: afectado?.nombre ?? 'un registro',
    campos: campos.join(', '),
    modulo: moduloEtiqueta,
  };
  const fuente =
    comoValores(fila.valores_despues) ?? comoValores(fila.valores_antes);

  for (const [campo, valor] of Object.entries(fuente ?? {})) {
    if (campo in valores) continue;
    agregarValor(valores, fila, campo, valor, nombres);
  }
  return valores;
}

/**
 * Construye el resumen legible de una fila de actividad.
 */
function construirResumen(
  fila: FilaAuditoriaActividad,
  accion: AccionVistaAuditoria,
  contexto: ContextoResumen
): string {
  const masivo = resumenMasivo(
    fila,
    accion,
    contexto.afectado,
    contexto.moduloEtiqueta
  );
  if (masivo) return masivo;

  const plantilla = plantillaResumen(fila, accion, contexto.campos);
  return rellenarPlantilla(plantilla, valoresResumen(fila, contexto));
}

function presentarAfectado(
  afectado: AfectadoAuditoria | null,
  nombres: NombresResueltosAuditoria
): FilaActividadAuditoria['afectado'] {
  if (!afectado) return null;
  if (afectado.tipo === 'empresa') {
    return { tipo: 'empresa', id: null, nombre: 'Empresa', detalle: null };
  }
  const entidad = ENTIDAD_POR_AFECTADO[afectado.tipo];
  const resuelto =
    entidad && afectado.id ? nombres[entidad].get(afectado.id) : undefined;
  return {
    tipo: afectado.tipo,
    id: afectado.id,
    nombre:
      resuelto?.nombre ?? `${humanizarAuditoria(afectado.tipo)} no disponible`,
    detalle: resuelto?.detalle ?? null,
  };
}

function presentarActor(
  fila: FilaAuditoriaActividad
): FilaActividadAuditoria['actor'] {
  if (!fila.usuarios) return null;
  const { id, rol, email, empleados } = fila.usuarios;
  const nombre = empleados
    ? `${empleados.nombre} ${empleados.apellido}`.trim()
    : '';
  return { id, nombre: nombre || email, rol };
}

function presentarFilaCompleta(
  fila: FilaAuditoriaActividad,
  afectado: AfectadoAuditoria | null,
  nombres: NombresResueltosAuditoria
): { fila: FilaActividadAuditoria; cambios: CambioActividadAuditoria[] } {
  const accion = clasificarAccionAuditoria(fila);
  const cambios = construirCambios(fila, accion, nombres);
  const camposModificados = cambios.map((cambio) => cambio.etiqueta);
  const moduloEtiqueta =
    TABLAS_AUDITORIA[fila.tabla_afectada]?.moduloEtiqueta ??
    humanizarAuditoria(fila.tabla_afectada);
  const afectadoPresentado = presentarAfectado(afectado, nombres);

  const filaPresentada: FilaActividadAuditoria = {
    id: fila.id,
    fecha: fila.created_at.toISOString(),
    accion: fila.accion,
    accion_etiqueta: ETIQUETAS_ACCION_AUDITORIA[accion],
    modulo: fila.tabla_afectada,
    modulo_etiqueta: moduloEtiqueta,
    registro_id: fila.registro_id,
    actor: presentarActor(fila),
    afectado: afectadoPresentado,
    resumen: construirResumen(fila, accion, {
      afectado: afectadoPresentado,
      moduloEtiqueta,
      campos: camposModificados,
      nombres,
    }),
    campos_modificados: camposModificados,
  };
  return { fila: filaPresentada, cambios };
}

async function presentarFilas(
  prisma: ClienteNombresAuditoria,
  filas: FilaAuditoriaActividad[]
): Promise<
  { fila: FilaActividadAuditoria; cambios: CambioActividadAuditoria[] }[]
> {
  const afectados = filas.map(obtenerAfectadoFila);
  const nombres = await resolverNombresAuditoria(
    prisma,
    recolectarIds(filas, afectados)
  );
  return filas.map((fila, posicion) =>
    presentarFilaCompleta(fila, afectados[posicion], nombres)
  );
}

/**
 * Presenta una página de auditoría para RRHH: resuelve en lote los nombres de todas las
 * referencias (una consulta por entidad, nunca una por fila) y arma el resumen y los campos
 * modificados de cada fila.
 *
 * @param prisma - Cliente con los modelos de catálogo.
 * @param filas - Filas de `audit_log` de la página, con su actor.
 * @returns Las filas de actividad en el mismo orden.
 */
export async function presentarActividad(
  prisma: ClienteNombresAuditoria,
  filas: FilaAuditoriaActividad[]
): Promise<FilaActividadAuditoria[]> {
  const presentadas = await presentarFilas(prisma, filas);
  return presentadas.map(({ fila }) => fila);
}

/**
 * Presenta una fila de auditoría con su lista de cambios: IDs reemplazados por nombres, enums con
 * etiqueta, fechas normalizadas y listas comparadas por elemento.
 *
 * @param prisma - Cliente con los modelos de catálogo.
 * @param fila - Fila de `audit_log` con su actor.
 * @returns La fila de actividad más `cambios`.
 */
export async function presentarDetalleActividad(
  prisma: ClienteNombresAuditoria,
  fila: FilaAuditoriaActividad
): Promise<DetalleActividadAuditoria> {
  const [presentada] = await presentarFilas(prisma, [fila]);
  return { ...presentada.fila, cambios: presentada.cambios };
}
