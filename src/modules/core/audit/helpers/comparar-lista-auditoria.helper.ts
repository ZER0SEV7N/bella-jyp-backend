//src/modules/core/audit/helpers/comparar-lista-auditoria.helper.ts
import type { CampoAuditoriaConfig } from '../config/auditoria-tablas.config';
import type { DetalleElementoAuditoria } from '@jyp/shared-contracts';
import {
  humanizarAuditoria,
  type NombresResueltosAuditoria,
} from './nombres-auditoria.helper';
import {
  esObjeto,
  formatearValorAuditoria,
  inferirConfigCampoAuditoria,
} from './formatear-valor-campo.helper';

type ElementoLista = Record<string, unknown>;

/**
 * Indexa una lista por la clave que identifica a cada elemento. Un objeto suelto se trata como
 * un único elemento y un elemento que no es objeto se envuelve en `{ valor }`.
 */
function indexarElementos(
  valor: unknown,
  clave: string | undefined
): Map<string, ElementoLista> {
  const elementos = new Map<string, ElementoLista>();
  if (Array.isArray(valor)) {
    (valor as unknown[]).forEach((item, posicion) => {
      const elemento = esObjeto(item) ? item : { valor: item };
      const identificador = clave ? elemento[clave] : undefined;
      elementos.set(
        typeof identificador === 'string' ? identificador : `#${posicion + 1}`,
        elemento
      );
    });
  } else if (esObjeto(valor)) {
    elementos.set('', valor);
  }
  return elementos;
}

/**
 * Ordena un conjunto de claves según el orden de la configuración. Las claves que no están en la
 * configuración quedan después, en el orden en que llegaron. El orden es estable: un `jsonb` de
 * Postgres ordena sus claves por longitud y alfabéticamente, no como las define la vista.
 *
 * @param claves - Claves que se quieren ordenar.
 * @param ordenConfig - Claves de la configuración, en el orden en que deben mostrarse.
 * @returns Una lista nueva con las claves ordenadas.
 */
export function ordenarSegunConfig(
  claves: readonly string[],
  ordenConfig: readonly string[]
): string[] {
  const posicion = new Map<string, number>();
  ordenConfig.forEach((clave, indice) => posicion.set(clave, indice));
  const desconocida = ordenConfig.length;

  return claves
    .map((clave, indice) => ({ clave, indice }))
    .sort((a, b) => {
      const diferencia =
        (posicion.get(a.clave) ?? desconocida) -
        (posicion.get(b.clave) ?? desconocida);
      return diferencia !== 0 ? diferencia : a.indice - b.indice;
    })
    .map(({ clave }) => clave);
}

/** Día de la semana abreviado en español, según `Date.getUTCDay()` (0 = domingo). */
const DIAS_SEMANA_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const PATRON_CLAVE_FECHA = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Convierte una clave ISO (`2026-11-01`) en `01/11 dom`. Usa UTC para que la fecha no se corra por
 * la zona horaria.
 */
function formatearClaveFecha(identificador: string): string | null {
  const coincidencia = PATRON_CLAVE_FECHA.exec(identificador);
  if (!coincidencia) return null;
  const [, anio, mes, dia] = coincidencia;
  const fecha = new Date(Date.UTC(Number(anio), Number(mes) - 1, Number(dia)));
  if (Number.isNaN(fecha.getTime())) return null;
  return `${dia}/${mes} ${DIAS_SEMANA_CORTOS[fecha.getUTCDay()]}`;
}

function describirElemento(
  config: CampoAuditoriaConfig,
  identificador: string
): string {
  if (identificador === '') return config.etiqueta;
  const etiqueta = config.elemento?.etiquetas?.[identificador];
  if (etiqueta) return etiqueta;
  if (config.elemento?.formatoClave === 'fecha') {
    const fecha = formatearClaveFecha(identificador);
    if (fecha) return fecha;
  }
  if (identificador.startsWith('#'))
    return `Elemento ${identificador.slice(1)}`;
  return humanizarAuditoria(identificador);
}

/**
 * Compara dos listas (o JSON anidados) elemento por elemento y devuelve solo los elementos que
 * cambiaron. En una creación no hay valor anterior, así que devuelve todos los elementos que
 * tengan algún valor.
 *
 * @param config - Descripción del campo de tipo `lista`.
 * @param antes - Lista previa.
 * @param despues - Lista posterior.
 * @param nombres - Nombres de referencias ya resueltos en lote.
 * @returns Los elementos modificados, cada uno con sus campos cambiados.
 */
export function compararListaAuditoria(
  config: CampoAuditoriaConfig,
  antes: unknown,
  despues: unknown,
  nombres: NombresResueltosAuditoria
): DetalleElementoAuditoria[] {
  const clave = config.elemento?.clave;
  const camposConocidos = config.elemento?.campos ?? {};
  const etiquetasConocidas = config.elemento?.etiquetas ?? {};
  const elementosAntes = indexarElementos(antes, clave);
  const elementosDespues = indexarElementos(despues, clave);
  const identificadores = ordenarSegunConfig(
    [...new Set([...elementosDespues.keys(), ...elementosAntes.keys()])],
    Object.keys(etiquetasConocidas)
  );

  const detalle: DetalleElementoAuditoria[] = [];
  for (const identificador of identificadores) {
    const previo = elementosAntes.get(identificador);
    const posterior = elementosDespues.get(identificador);
    const campos = ordenarSegunConfig(
      [
        ...new Set([
          ...Object.keys(posterior ?? {}),
          ...Object.keys(previo ?? {}),
        ]),
      ],
      Object.keys(camposConocidos)
    );

    const cambios: DetalleElementoAuditoria['cambios'] = [];
    for (const campo of campos) {
      if (campo === clave) continue;
      const configCampo = camposConocidos[campo];
      if (configCampo?.oculto) continue;
      const valorAntes = previo?.[campo];
      const valorDespues = posterior?.[campo];
      const configFormato =
        configCampo ??
        inferirConfigCampoAuditoria(campo, valorDespues ?? valorAntes);
      const textoAntes = formatearValorAuditoria(
        configFormato,
        valorAntes,
        nombres
      );
      const textoDespues = formatearValorAuditoria(
        configFormato,
        valorDespues,
        nombres
      );
      if (textoAntes === textoDespues) continue;
      cambios.push({
        campo,
        etiqueta: configFormato.etiqueta,
        tipo: configFormato.tipo,
        antes: textoAntes,
        despues: textoDespues,
      });
    }

    if (cambios.length === 0) continue;
    detalle.push({
      elemento: identificador,
      etiqueta: describirElemento(config, identificador),
      cambios,
    });
  }
  return detalle;
}
