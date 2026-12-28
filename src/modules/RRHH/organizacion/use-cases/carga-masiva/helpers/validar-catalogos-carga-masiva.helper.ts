import type { CargaMasivaFilaDTO } from '@jyp/shared-contracts';
import { obtenerErrorRangoSalarial } from '@/modules/RRHH/common/validar-rango-salarial.helper';
import type { ContextoCatalogosCargaMasiva } from './catalogos-carga-masiva.helper';

/** Error de catálogo detectado en una fila antes de confirmar la carga masiva. */
export interface ErrorCatalogoCarga {
  columna: string;
  valor_recibido: unknown;
  mensaje: string;
}

/**
 * Valida tipo de documento, área, cargo (dentro del área) y jornada contra los catálogos
 * existentes cargados una sola vez (CMA-F2).
 */
function validarCatalogosOrganizacion(
  data: CargaMasivaFilaDTO,
  contexto: ContextoCatalogosCargaMasiva
): ErrorCatalogoCarga[] {
  const errores: ErrorCatalogoCarga[] = [];
  if (!contexto.tipoDocumento.has(data.tipo_documento.trim().toLowerCase())) {
    errores.push({
      columna: 'tipo_documento',
      valor_recibido: data.tipo_documento,
      mensaje: `El tipo de documento '${data.tipo_documento}' no existe en la base de datos.`,
    });
  }

  const area = contexto.area.get(data.area.trim().toLowerCase());
  const cargo = area
    ? contexto.cargo.get(`${area.id}::${data.cargo.trim().toLowerCase()}`)
    : undefined;
  if (!area) {
    errores.push({
      columna: 'area',
      valor_recibido: data.area,
      mensaje: `El área '${data.area}' no existe en la base de datos.`,
    });
  } else if (!cargo) {
    errores.push({
      columna: 'cargo',
      valor_recibido: data.cargo,
      mensaje: `El cargo '${data.cargo}' no existe en el área '${data.area}'.`,
    });
  } else {
    //ORG-M1: el sueldo básico debe respetar el rango configurado en el cargo.
    const errorRango = obtenerErrorRangoSalarial(data.sueldo_basico, cargo);
    if (errorRango)
      errores.push({
        columna: 'sueldo_basico',
        valor_recibido: data.sueldo_basico,
        mensaje: errorRango,
      });
  }

  const jornada = data.jornada?.trim();
  if (jornada && !contexto.jornada.has(jornada.toLowerCase())) {
    errores.push({
      columna: 'jornada',
      valor_recibido: jornada,
      mensaje: `La jornada '${jornada}' no existe en la base de datos.`,
    });
  }
  return errores;
}

/**
 * Valida régimen/AFP y bancos de la fila contra los catálogos existentes y exactos (CMA-F3).
 */
function validarCatalogosEconomicos(
  data: CargaMasivaFilaDTO,
  contexto: ContextoCatalogosCargaMasiva
): ErrorCatalogoCarga[] {
  const errores: ErrorCatalogoCarga[] = [];
  if (data.regimen_pension === 'AFP') {
    if (!contexto.regimenAfp)
      errores.push({
        columna: 'regimen_pension',
        valor_recibido: data.regimen_pension,
        mensaje: 'El régimen AFP no existe en el catálogo.',
      });
    if (
      data.tipo_afp &&
      !contexto.tipoAfp.has(data.tipo_afp.trim().toLowerCase())
    )
      errores.push({
        columna: 'tipo_afp',
        valor_recibido: data.tipo_afp,
        mensaje: `La AFP '${data.tipo_afp}' no existe en el catálogo.`,
      });
  } else if (!contexto.regimenOnp) {
    errores.push({
      columna: 'regimen_pension',
      valor_recibido: data.regimen_pension,
      mensaje: 'El régimen ONP no existe en el catálogo.',
    });
  }

  const bancoSueldo = data.banco_sueldo?.trim();
  if (bancoSueldo && !contexto.banco.has(bancoSueldo.toLowerCase()))
    errores.push({
      columna: 'banco_sueldo',
      valor_recibido: bancoSueldo,
      mensaje: `El banco de sueldo '${bancoSueldo}' no existe en el catálogo.`,
    });

  const bancoCts = data.banco_cts?.trim();
  if (bancoCts && !contexto.banco.has(bancoCts.toLowerCase()))
    errores.push({
      columna: 'banco_cts',
      valor_recibido: bancoCts,
      mensaje: `El banco CTS '${bancoCts}' no existe en el catálogo.`,
    });
  return errores;
}

/**
 * Valida todos los catálogos de una fila y devuelve la lista de errores encontrados.
 *
 * @param data - Fila ya validada por el contrato compartido.
 * @param contexto - Catálogos existentes resueltos una sola vez.
 * @returns Errores de catálogo para reportar en la pre-validación.
 */
export function validarCatalogosFilaCarga(
  data: CargaMasivaFilaDTO,
  contexto: ContextoCatalogosCargaMasiva
): ErrorCatalogoCarga[] {
  return [
    ...validarCatalogosOrganizacion(data, contexto),
    ...validarCatalogosEconomicos(data, contexto),
  ];
}
