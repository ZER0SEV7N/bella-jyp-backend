//src/modules/core/audit/helpers/construir-cambios-actividad.helper.ts
import type { CambioActividadAuditoria } from '@jyp/shared-contracts';
import {
  TABLAS_AUDITORIA,
  obtenerConfigCampoAuditoria,
  type AccionVistaAuditoria,
} from '../config/auditoria-tablas.config';
import { calcularCambiosAuditoria } from './calcular-cambios-auditoria.helper';
import {
  compararListaAuditoria,
  formatearValorAuditoria,
  inferirConfigCampoAuditoria,
  ordenarSegunConfig,
  type NombresResueltosAuditoria,
} from './formatear-valor-auditoria.helper';
import type { AfectadoAuditoria } from './resolver-afectado-auditoria.helper';
import {
  crearIdsPorEntidadVacios,
  type IdsPorEntidadAuditoria,
} from './resolver-nombres-auditoria.helper';
import { comoValores } from './clasificar-accion-auditoria.helper';
import {
  ACCION_MASIVA,
  ENTIDAD_POR_AFECTADO,
} from './auditoria-referencias.constants';
import type { FilaAuditoriaActividad } from './fila-auditoria-actividad.helper';

type Valores = Record<string, unknown>;
type CambioBaseAuditoria = ReturnType<typeof calcularCambiosAuditoria>[number];

/**
 * Recolecta en lote los IDs de todas las entidades referenciadas por las filas.
 *
 * @param filas Filas de auditoría.
 * @param afectados Afectado resuelto de cada fila.
 * @returns IDs únicos por entidad.
 */
export function recolectarIds(
  filas: FilaAuditoriaActividad[],
  afectados: (AfectadoAuditoria | null)[]
): IdsPorEntidadAuditoria {
  const ids = crearIdsPorEntidadVacios();
  filas.forEach((fila, posicion) => {
    const afectado = afectados[posicion];
    const entidadAfectado = afectado && ENTIDAD_POR_AFECTADO[afectado.tipo];
    if (entidadAfectado && afectado.id) ids[entidadAfectado].add(afectado.id);

    const campos = TABLAS_AUDITORIA[fila.tabla_afectada]?.campos ?? {};
    for (const [campo, config] of Object.entries(campos)) {
      if (config.tipo !== 'referencia' || !config.entidad) continue;
      for (const origen of [fila.valores_antes, fila.valores_despues]) {
        const valor = comoValores(origen)?.[campo];
        if (typeof valor === 'string' && valor) ids[config.entidad].add(valor);
      }
    }
  });
  return ids;
}

function aplanarNombres(
  nombres: NombresResueltosAuditoria
): Record<string, string> {
  const planos: Record<string, string> = {};
  for (const entidad of Object.values(nombres)) {
    for (const [id, resuelto] of entidad) planos[id] = resuelto.nombre;
  }
  return planos;
}

function debeOmitirCambio(
  cambio: CambioBaseAuditoria,
  accion: AccionVistaAuditoria,
  campoContexto: string | undefined,
  tabla: string
): boolean {
  const config = obtenerConfigCampoAuditoria(tabla, cambio.campo);
  const esCambioDeEstado =
    (accion === 'BAJA' || accion === 'REACTIVACION') &&
    (cambio.campo === 'deleted_at' || cambio.campo === 'activo');
  return Boolean(
    config?.oculto ||
      esCambioDeEstado ||
      (accion === 'CREACION' && cambio.campo === campoContexto)
  );
}

function construirCambioProtegido(
  cambio: CambioBaseAuditoria,
  tabla: string
): CambioActividadAuditoria {
  const config = obtenerConfigCampoAuditoria(tabla, cambio.campo);
  return {
    campo: cambio.campo,
    etiqueta: cambio.etiqueta,
    tipo: config?.tipo ?? 'texto',
    antes: null,
    despues: null,
    protegido: true,
  };
}

function construirCambioLista(
  cambio: CambioBaseAuditoria,
  campo: ReturnType<typeof inferirConfigCampoAuditoria>,
  valorAntes: unknown,
  valorDespues: unknown,
  nombres: NombresResueltosAuditoria
): CambioActividadAuditoria | null {
  const antesLista = campo.ruta
    ? comoValores(valorAntes)?.[campo.ruta]
    : valorAntes;
  const despuesLista = campo.ruta
    ? comoValores(valorDespues)?.[campo.ruta]
    : valorDespues;
  const detalle = compararListaAuditoria(
    campo,
    antesLista,
    despuesLista,
    nombres
  );
  if (detalle.length === 0) return null;
  return {
    campo: cambio.campo,
    etiqueta: cambio.etiqueta,
    tipo: 'lista',
    antes: null,
    despues: null,
    detalle,
  };
}

function construirCambioTexto(
  cambio: CambioBaseAuditoria,
  campo: ReturnType<typeof inferirConfigCampoAuditoria>,
  valorAntes: unknown,
  valorDespues: unknown,
  nombres: NombresResueltosAuditoria
): CambioActividadAuditoria | null {
  const textoAntes = formatearValorAuditoria(campo, valorAntes, nombres);
  const textoDespues = formatearValorAuditoria(campo, valorDespues, nombres);
  if (textoAntes === textoDespues) return null;
  return {
    campo: cambio.campo,
    etiqueta: cambio.etiqueta,
    tipo: campo.tipo,
    antes: textoAntes,
    despues: textoDespues,
  };
}

function construirCambio(
  cambio: CambioBaseAuditoria,
  antes: Valores | null,
  despues: Valores | null,
  tabla: string,
  nombres: NombresResueltosAuditoria
): CambioActividadAuditoria | null {
  const config = obtenerConfigCampoAuditoria(tabla, cambio.campo);
  if (cambio.protegido) return construirCambioProtegido(cambio, tabla);

  const valorAntes = antes?.[cambio.campo];
  const valorDespues = despues?.[cambio.campo];
  const campo =
    config ?? inferirConfigCampoAuditoria(cambio.campo, valorDespues ?? valorAntes);
  return campo.tipo === 'lista'
    ? construirCambioLista(cambio, campo, valorAntes, valorDespues, nombres)
    : construirCambioTexto(cambio, campo, valorAntes, valorDespues, nombres);
}

/**
 * Construye la lista de cambios visibles de una fila de auditoría.
 *
 * @param fila Fila de auditoría.
 * @param accion Acción de negocio clasificada.
 * @param nombres Nombres resueltos de las referencias.
 * @returns Cambios ordenados según la configuración de la tabla.
 */
export function construirCambios(
  fila: FilaAuditoriaActividad,
  accion: AccionVistaAuditoria,
  nombres: NombresResueltosAuditoria
): CambioActividadAuditoria[] {
  if (ACCION_MASIVA[fila.accion.toUpperCase()]) return [];

  const tabla = fila.tabla_afectada;
  const antes = comoValores(fila.valores_antes);
  const despues = comoValores(fila.valores_despues);
  const afectadoConfig = TABLAS_AUDITORIA[tabla]?.afectado;
  //Solo el campo que ES el afectado se omite; el derechohabiente de un documento no lo es.
  const campoContexto =
    afectadoConfig?.origen === 'campo' ? afectadoConfig.campo : undefined;
  const base = calcularCambiosAuditoria(
    antes,
    despues,
    aplanarNombres(nombres),
    tabla
  );

  const cambios = base.flatMap((cambio) => {
    if (debeOmitirCambio(cambio, accion, campoContexto, tabla)) return [];
    const resultado = construirCambio(cambio, antes, despues, tabla, nombres);
    return resultado ? [resultado] : [];
  });

  //El jsonb de Postgres devuelve las claves por longitud y alfabéticamente; la vista las muestra
  //en el orden en que las define la configuración de la tabla.
  const ordenados = ordenarSegunConfig(
    cambios.map((cambio) => cambio.campo),
    Object.keys(TABLAS_AUDITORIA[tabla]?.campos ?? {})
  );
  const porCampo = new Map(cambios.map((cambio) => [cambio.campo, cambio]));
  return ordenados.flatMap((campo) => {
    const cambio = porCampo.get(campo);
    return cambio ? [cambio] : [];
  });
}
