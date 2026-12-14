//src/modules/RRHH/organizacion/use-cases/carga-masiva/procesarFilaEmpleado.useCase.ts
import { Injectable, Optional } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { CLS_USER_ID } from '@/common/cls/cls.constants';
import { PrismaService } from '@/common/prisma/prisma.service';
import type { CargaMasivaFilaDTO } from '@jyp/shared-contracts';
import { IdentityGenerator } from '@/common/utils/uuid.util';
import { CryptoUtil } from '@/common/utils/crypto.util';
import { sanitizarTexto } from '@/common/utils/transformacion.util';
import { Prisma } from '@prisma/client';
import { normalizarFecha } from './helpers/normalizaciones.helper';
import { validarRegimenSalud } from '@/modules/RRHH/datoFinanciero/use-case/helper/validacionesDatoFinanciero.helper';
import { sincronizarJornadaInicialEmpleado } from '@/modules/RRHH/common/sincronizar-jornada-inicial.helper';
import { registrarVinculoLaboralInicial } from '@/modules/RRHH/common/vinculo-laboral.helper';
import type { ContextoCatalogosCargaMasiva } from './helpers/catalogos-carga-masiva.helper';

/**
 * Caso de uso para procesar una fila de datos de empleado en la carga masiva.
 * Recibe un `contexto` con los catálogos ya resueltos (área, cargo, jornada, régimen, AFP y bancos)
 * para no consultar la base de datos por cada fila (elimina el patrón N+1).
 */
@Injectable()
export class ProcesarFilaEmpleadoUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly cls?: ClsService
  ) {}

  /**
   * Procesa una fila de la carga masiva: valida, resuelve catálogos desde el contexto y persiste
   * el empleado y sus datos financieros de manera atómica.
   * @param fila - Objeto con los datos de la fila a procesar.
   * @param jobId - ID del job de carga masiva.
   * @param contexto - Catálogos resueltos una sola vez por el worker.
   * @throws - Lanza errores si ocurre algún fallo durante el procesamiento, los cuales son manejados por el worker.
   */
  async execute(
    fila: CargaMasivaFilaDTO,
    jobId: string,
    contexto: ContextoCatalogosCargaMasiva
  ): Promise<void> {
    const nroDoc = fila.nro_documento.trim();
    //También protege los trabajos antiguos que quedaron en cola antes del contrato obligatorio.
    if (!fila.nombre?.trim() || !fila.apellido?.trim())
      throw new Error(
        `La fila del trabajo ${jobId} requiere nombre y apellido completos.`
      );
    const nombre = fila.nombre.trim();
    const apellido = fila.apellido.trim();
    const estadoSincronizacion = 'COMPLETO' as const;

    //Resolución de catálogos en memoria (sin consultas por fila).
    const tipoDoc = contexto.tipoDocumento.get(
      fila.tipo_documento.trim().toLowerCase()
    );
    if (!tipoDoc)
      throw new Error(
        `El tipo de documento '${fila.tipo_documento}' no existe en la base de datos.`
      );

    const area = contexto.area.get(fila.area.trim().toLowerCase());
    if (!area) throw new Error(`El área '${fila.area}' no se pudo resolver.`);

    const cargo = contexto.cargo.get(
      `${area.id}::${fila.cargo.trim().toLowerCase()}`
    );
    if (!cargo)
      throw new Error(`El cargo '${fila.cargo}' no se pudo resolver.`);

    const jornadaId = fila.jornada
      ? (contexto.jornada.get(fila.jornada.trim().toLowerCase())?.id ?? null)
      : null;

    //Normalizar las fechas previamente validadas por el contrato de carga.
    const fechaNacimiento = normalizarFecha(fila.fecha_nacimiento);
    const fechaInicio = normalizarFecha(fila.fecha_inicio);
    if (!fechaInicio || !fechaNacimiento)
      throw new Error('Las fechas de nacimiento e ingreso son obligatorias.');

    //Persistir los datos del empleado y su información financiera de manera atómica.
    await this.prisma.$transaction(async (tx) => {
      const empleado = await tx.empleados.upsert({
        where: { nro_documento: nroDoc },
        update: {
          nombre,
          apellido,
          email: fila.email.trim(),
          telefono: fila.telefono.trim(),
          sexo: fila.sexo,
          estado_civil: fila.estado_civil,
          fecha_nacimiento: fechaNacimiento,
          direccion: fila.direccion.trim(),
          referencia_direccion: fila.referencia_direccion.trim(),
          nacionalidad: fila.nacionalidad,
          afp_fecha_filiacion: normalizarFecha(fila.afp_fecha_filiacion),
          departamento: fila.departamento.trim(),
          provincia: fila.provincia.trim(),
          distrito: fila.distrito.trim(),
          ubigeo: fila.ubigeo.trim(),
          area_id: area.id,
          cargo_id: cargo.id,
          jornada_id: jornadaId,
          fecha_inicio: fechaInicio,
          asig_familiar: Boolean(fila.asig_familiar),
          estado_sincronizacion: estadoSincronizacion,
          activo: true,
        },
        create: {
          id: IdentityGenerator.generateId(),
          documento_id: tipoDoc.id,
          nro_documento: nroDoc,
          nombre,
          apellido,
          email: fila.email.trim(),
          telefono: fila.telefono.trim(),
          sexo: fila.sexo,
          estado_civil: fila.estado_civil,
          fecha_nacimiento: fechaNacimiento,
          direccion: fila.direccion.trim(),
          referencia_direccion: fila.referencia_direccion.trim(),
          nacionalidad: fila.nacionalidad,
          afp_fecha_filiacion: normalizarFecha(fila.afp_fecha_filiacion),
          departamento: fila.departamento.trim(),
          provincia: fila.provincia.trim(),
          distrito: fila.distrito.trim(),
          ubigeo: fila.ubigeo.trim(),
          area_id: area.id,
          cargo_id: cargo.id,
          estado_laboral: 'ACTIVO',
          jornada_id: jornadaId,
          fecha_inicio: fechaInicio,
          asig_familiar: Boolean(fila.asig_familiar),
          estado_sincronizacion: estadoSincronizacion,
          activo: true,
        },
      });

      //Sincronizar la jornada inicial del empleado de manera atómica dentro de la transacción.
      await sincronizarJornadaInicialEmpleado(tx, {
        empleadoId: empleado.id,
        jornadaId: empleado.jornada_id,
        fechaInicio,
        usuarioId: this.cls?.get<string>(CLS_USER_ID),
        motivo:
          'Asignación inicial automática vía carga masiva de colaboradores.',
      });

      // EMP-M4: abrir el vínculo laboral inicial del alta masiva (idempotente por empleado)
      await registrarVinculoLaboralInicial(tx, empleado.id, fechaInicio);

      //Persistir o actualizar los datos financieros del empleado de manera atómica.
      await this.upsertDatoFinanciero(tx, empleado.id, fila, contexto);
    });
  }

  /**
   * Resuelve el régimen de pensión del contexto o lanza un error de fila.
   */
  private resolverRegimen(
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
  private resolverTipoAfp(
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
  private resolverBanco(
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
  private cifrarCuentas(fila: CargaMasivaFilaDTO) {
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
  private datosSctr(fila: CargaMasivaFilaDTO) {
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
   * Inserta o actualiza los datos financieros del empleado usando los catálogos resueltos en el contexto.
   * @param tx - Transacción de Prisma.
   * @param empleadoId - ID del empleado.
   * @param fila - Fila de carga masiva con la información financiera.
   * @param contexto - Catálogos resueltos del job.
   */
  private async upsertDatoFinanciero(
    tx: Prisma.TransactionClient,
    empleadoId: string,
    fila: CargaMasivaFilaDTO,
    contexto: ContextoCatalogosCargaMasiva
  ): Promise<void> {
    const regimen = this.resolverRegimen(fila, contexto);
    const tipoAfpId = this.resolverTipoAfp(fila, contexto);
    const bancoSueldo = this.resolverBanco(
      fila.banco_sueldo,
      contexto,
      'El banco de sueldo indicado no existe.'
    );
    const bancoCts = this.resolverBanco(
      fila.banco_cts,
      contexto,
      'El banco CTS indicado no existe.'
    );
    const cuentas = this.cifrarCuentas(fila);
    //Rechaza el régimen obsoleto SCTR de archivos antiguos (FIN-F4).
    const regimenSalud =
      validarRegimenSalud(fila.regimen_salud) ?? 'ESSALUD_REGULAR';

    const dataPayload = {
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
      ...this.datosSctr(fila),
    };

    //Persistir o actualizar los datos financieros del empleado de manera atómica usando upsert.
    await tx.dato_financiero.upsert({
      where: { empleado_id: empleadoId },
      update: dataPayload,
      create: {
        id: IdentityGenerator.generateId(),
        empleado_id: empleadoId,
        ...dataPayload,
      },
    });
  }
}
