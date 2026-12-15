//src/modules/RRHH/organizacion/use-cases/carga-masiva/helpers/datos-financieros-carga-masiva.helper.ts
import type { Prisma } from '@prisma/client';
import type { CargaMasivaFilaDTO } from '@jyp/shared-contracts';
import { CryptoUtil } from '@/common/utils/crypto.util';
import { IdentityGenerator } from '@/common/utils/uuid.util';
import { sanitizarTexto } from '@/common/utils/transformacion.util';
import { validarRegimenSalud } from '@/modules/RRHH/datoFinanciero/use-case/helper/validacionesDatoFinanciero.helper';
import type { ContextoCatalogosCargaMasiva } from './catalogos-carga-masiva.helper';

/**
 * Resuelve el régimen de pensión del contexto o lanza un error de fila.
 */
function resolverRegimen(
  fila: CargaMasivaFilaDTO,
  contexto: ContextoCatalogosCargaMasiva
) {
  const regimen =
    fila.regimen_pension === 'AFP'
      ? contexto.regimenAfp
      : contexto.regimenOnp;
  if (!regimen)
    throw new Error(
      `El régimen '${fila.regimen_pension}' no existe en el catálogo.`
    );
  return regimen;
}

/**
 * Resuelve el tipo de AFP cuando corresponde; si no, devuelve `null`.
 */
function resolverTipoAfp(
  fila: CargaMasivaFilaDTO,
  contexto: ContextoCatalogosCargaMasiva
): string | null {
  if (fila.regimen_pension !== 'AFP' || !fila.tipo_afp) return null;

  const afp = contexto.tipoAfp.get(fila.tipo_afp.trim().toLowerCase());
  if (!afp) throw new Error('La AFP indicada no existe.');
  return afp.id;
}

/**
 * Resuelve un banco del catálogo o lanza el error indicado.
 */
function resolverBanco(
  nombre: string | undefined,
  contexto: ContextoCatalogosCargaMasiva,
  mensaje: string
) {
  if (!nombre) return null;

  const banco = contexto.banco.get(nombre.trim().toLowerCase()) ?? null;
  if (!banco) throw new Error(mensaje);
  return banco;
}

/**
 * Cifra las cuentas y CCI antes de persistirlos.
 */
function cifrarCuentas(fila: CargaMasivaFilaDTO) {
  return {
    nroCuentaSueldo: CryptoUtil.encryptOptional(fila.nro_cuenta_sueldo),
    cciSueldo: CryptoUtil.encryptOptional(fila.cci_sueldo),
    nroCuentaCts: CryptoUtil.encryptOptional(fila.nro_cuenta_cts),
    cciCts: CryptoUtil.encryptOptional(fila.cci_cts),
  };
}

/**
 * Construye el bloque SCTR del payload financiero.
 */
function datosSctr(fila: CargaMasivaFilaDTO) {
  return {
    sctr_salud: fila.sctr_salud ?? false,
    sctr_salud_condicion: fila.sctr_salud_condicion ?? null,
    sctr_salud_entidad: sanitizarTexto(fila.sctr_salud_entidad),
    sctr_salud_tasa: fila.sctr_salud_tasa ?? 0,
    sctr_pension: fila.sctr_pension ?? false,
    sctr_pension_condicion: fila.sctr_pension_condicion ?? null,
    sctr_pension_entidad: sanitizarTexto(fila.sctr_pension_entidad),
    sctr_pension_tasa: fila.sctr_pension_tasa ?? 0,
  };
}

/**
 * Construye el payload financiero completo de una fila usando los catálogos ya resueltos.
 */
export function construirDatosFinancierosCargaMasiva(
  fila: CargaMasivaFilaDTO,
  contexto: ContextoCatalogosCargaMasiva
) {
  const regimen = resolverRegimen(fila, contexto);
  const tipoAfpId = resolverTipoAfp(fila, contexto);
  const bancoSueldo = resolverBanco(
    fila.banco_sueldo,
    contexto,
    'El banco de sueldo indicado no existe.'
  );
  const bancoCts = resolverBanco(
    fila.banco_cts,
    contexto,
    'El banco CTS indicado no existe.'
  );
  const cuentas = cifrarCuentas(fila);
  const regimenSalud =
    validarRegimenSalud(fila.regimen_salud) ?? 'ESSALUD_REGULAR';

  return {
    id_regimen: regimen.id,
    id_tipo_afp: tipoAfpId,
    sueldo_basico: fila.sueldo_basico,
    cuspp: CryptoUtil.encryptOptional(sanitizarTexto(fila.cuspp)),
    tipo_comision: sanitizarTexto(fila.tipo_comision),
    id_banco_sueldo: bancoSueldo?.id ?? null,
    tipo_cuenta_sueldo: fila.tipo_cuenta_sueldo,
    nro_cuenta_sueldo: cuentas.nroCuentaSueldo,
    cci_sueldo: cuentas.cciSueldo,
    id_banco_cts: bancoCts?.id ?? null,
    tipo_cuenta_cts: fila.tipo_cuenta_cts,
    nro_cuenta_cts: cuentas.nroCuentaCts,
    cci_cts: cuentas.cciCts,
    regimen_salud: regimenSalud,
    eps_costo_adicional: fila.eps_costo_adicional,
    ...datosSctr(fila),
  };
}

/**
 * Crea la ficha financiera inicial de un colaborador procesado por carga masiva.
 * Solo se invoca cuando el colaborador aún no tiene `dato_financiero`, para no sobrescribir
 * datos protegidos que en la edición individual exigen confirmación de contraseña.
 */
export async function crearDatoFinancieroCargaMasiva(
  tx: Prisma.TransactionClient,
  empleadoId: string,
  fila: CargaMasivaFilaDTO,
  contexto: ContextoCatalogosCargaMasiva
): Promise<void> {
  const dataPayload = construirDatosFinancierosCargaMasiva(fila, contexto);
  await tx.dato_financiero.create({
    data: {
      id: IdentityGenerator.generateId(),
      empleado_id: empleadoId,
      ...dataPayload,
    },
  });
}
