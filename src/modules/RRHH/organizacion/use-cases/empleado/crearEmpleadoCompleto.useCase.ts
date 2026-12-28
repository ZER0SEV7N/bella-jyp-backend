//src/modules/RRHH/use-cases/empleado/crearEmpleadoCompleto.useCase.ts
import { CrearSchemaEmpleadoCompletoDto } from '@jyp/shared-contracts';
import { PrismaService } from '@/common/prisma/prisma.service';
import { Injectable, Optional } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { CLS_USER_ID } from '@/common/cls/cls.constants';
import { ReniecAdapter } from '../../services/reniec.adapter';
import { verificarDocumentoUnico } from '@/modules/RRHH/common/verificacciones-rrhh.helper';
import { sincronizarJornadaInicialEmpleado } from '@/modules/RRHH/common/sincronizar-jornada-inicial.helper';
import { registrarVinculoLaboralInicial } from '@/modules/RRHH/common/vinculo-laboral.helper';
import { resolverApellidos } from '@/modules/RRHH/common/apellidos.helper';
import { validarPrevisionYBancos } from '@/modules/RRHH/common/validar-prevision-bancos.helper';
import {
  encontrarIdentidad,
  validarEntidadesEmpleado,
} from './helper/validacionesEmpleado';
import { validarRegimenSalud } from '@/modules/RRHH/datoFinanciero/use-case/helper/validacionesDatoFinanciero.helper';
import { validarSueldoCargo } from '@/modules/RRHH/datoFinanciero/use-case/helper/validacionesDatoFinanciero.helper';
import { prepararContratoInicial } from './helper/contrato-inicial.helper';
import { estado_contrato_enum } from '@prisma/client';
import { IdentityGenerator } from '@/common/utils/uuid.util';
import { CryptoUtil } from '@/common/utils/crypto.util';
import {
  sanitizarFecha,
  sanitizarTexto,
} from '@/common/utils/transformacion.util';

/**
 * Caso de uso para crear un empleado completo: datos del empleado,
 * datos financieros (encriptados) y derechohabientes, todo en una sola operación atómica.
 */
@Injectable()
export class CrearEmpladoCompletoUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reniecAdapter: ReniecAdapter,
    @Optional() private readonly cls?: ClsService
  ) {}

  /**
   * Crea un nuevo empleado con su información financiera, contrato inicial opcional,
   * derechohabientes y jornada inicial de asistencia en una única transacción atómica.
   * @param dto - Objeto que contiene los datos del empleado a crear.
   * @returns El empleado creado con sus datos completos.
   */
  async execute(dto: CrearSchemaEmpleadoCompletoDto) {
    // separación de bloques de datos del dto principal
    const empleado_datos = dto.datosEmpleado;
    const datos_financiero = dto.datosFinanciero;
    const derechos_habientes = dto.derechosHabientes ?? [];
    //Rechaza el régimen obsoleto SCTR antes de abrir la transacción (FIN-F4).
    const regimenSalud =
      validarRegimenSalud(datos_financiero.regimen_salud) ?? 'ESSALUD_REGULAR';

    // ── Validaciones del empleado ──
    await verificarDocumentoUnico(this.prisma, empleado_datos.nro_documento);
    await validarEntidadesEmpleado(this.prisma, empleado_datos);
    const apellidoBase = resolverApellidos({
      apellido: empleado_datos.apellido,
      apellido_paterno: empleado_datos.apellido_paterno,
      apellido_materno: empleado_datos.apellido_materno,
    });
    const { nombre, apellido } = await encontrarIdentidad(
      this.reniecAdapter,
      empleado_datos.nro_documento,
      empleado_datos.nombre,
      apellidoBase.apellido
    );
    const apellidos = resolverApellidos({
      apellido: apellido ?? apellidoBase.apellido,
      apellido_paterno: apellidoBase.apellido_paterno || undefined,
      apellido_materno: apellidoBase.apellido_materno || undefined,
    });

    const afpFechaFiliacion = sanitizarFecha(
      empleado_datos.afp_fecha_filiacion
    );

    // ── Validaciones financieras y del contrato inicial (si se envía) ──
    await validarPrevisionYBancos(
      this.prisma,
      datos_financiero,
      afpFechaFiliacion
    );
    await validarSueldoCargo(
      this.prisma,
      empleado_datos.cargo_id,
      datos_financiero.sueldo_basico
    );
    const contratoInicial = dto.contrato
      ? prepararContratoInicial(dto.contrato)
      : null;

    // Activación automática de Asignación Familiar (Ley 25129)
    const generaAsignacionFamiliar = derechos_habientes.some(
      (dh) =>
        dh.vinculo === 'HIJO_MENOR' || dh.vinculo === 'HIJO_MAYOR_ESTUDIANTE'
    );

    // ── Encriptación AES-256-GCM de CUSPP, cuentas y CCIs (FIN-F1) ──
    const cusppEncrypted = CryptoUtil.encryptOptional(
      sanitizarTexto(datos_financiero.cuspp)
    );
    const nroCuentaSueldoEncrypted = CryptoUtil.encryptOptional(
      datos_financiero.nro_cuenta_sueldo
    );
    const cciSueldoEncrypted = CryptoUtil.encryptOptional(
      datos_financiero.cci_sueldo
    );
    const nroCuentaCtsEncrypted = CryptoUtil.encryptOptional(
      datos_financiero.nro_cuenta_cts
    );
    const cciCtsEncrypted = CryptoUtil.encryptOptional(
      datos_financiero.cci_cts
    );

    const fechaInicio = new Date(empleado_datos.fecha_inicio);
    const usuarioId = this.cls?.get<string>(CLS_USER_ID);

    // JOR-F1: Alta completa + fotografía inicial en `asistencia_jornada` dentro de la misma transacción
    return await this.prisma.$transaction(async (tx) => {
      const empleado = await tx.empleados.create({
        data: {
          id: IdentityGenerator.generateId(),
          cargo_id: empleado_datos.cargo_id,
          area_id: empleado_datos.area_id,
          documento_id: empleado_datos.documento_id,
          jornada_id: empleado_datos.jornada_id ?? null,
          estado_laboral: 'ACTIVO',
          nro_documento: empleado_datos.nro_documento.trim(),
          nombre,
          apellido: apellidos.apellido,
          apellido_paterno: apellidos.apellido_paterno,
          apellido_materno: apellidos.apellido_materno,
          email: empleado_datos.email.trim(),
          telefono: empleado_datos.telefono.trim(),
          sexo: empleado_datos.sexo,
          estado_civil: empleado_datos.estado_civil ?? 'SOLTERO',
          nacionalidad:
            sanitizarTexto(empleado_datos.nacionalidad) ?? 'PERUANA',
          direccion: empleado_datos.direccion.trim(),
          referencia_direccion: empleado_datos.referencia_direccion.trim(),
          ubigeo: empleado_datos.ubigeo.trim(),
          distrito: empleado_datos.distrito.trim(),
          provincia: empleado_datos.provincia.trim(),
          departamento: empleado_datos.departamento.trim(),
          fecha_nacimiento: new Date(empleado_datos.fecha_nacimiento),
          fecha_inicio: fechaInicio,
          afp_fecha_filiacion: afpFechaFiliacion,
          asig_familiar:
            (empleado_datos.asig_familiar ?? false) || generaAsignacionFamiliar,
          activo: true,
          estado_sincronizacion: 'COMPLETO',

          dato_financiero: {
            create: this.datosFinancierosCreate(datos_financiero, {
              cuspp: cusppEncrypted,
              nroCuentaSueldo: nroCuentaSueldoEncrypted,
              cciSueldo: cciSueldoEncrypted,
              nroCuentaCts: nroCuentaCtsEncrypted,
              cciCts: cciCtsEncrypted,
              regimenSalud,
            }),
          },

          derechohabientes: {
            create: derechos_habientes.map((dh) => ({
              id: IdentityGenerator.generateId(),
              documento_id: dh.documento_id,
              nro_documento: dh.nro_documento.trim(),
              nombres: sanitizarTexto(dh.nombres),
              apellidos: sanitizarTexto(dh.apellidos),
              vinculo: dh.vinculo,
              estado_civil: dh.estado_civil,
              sexo: dh.sexo,
              fecha_nacimiento: sanitizarFecha(dh.fecha_nacimiento)!,
              activo: true,
              acreditado_essalud: false,
            })),
          },
        },
        include: {
          area: { select: { id: true, nombre: true } },
          cargo: { select: { id: true, nombre: true } },
          jornada: { select: { id: true, nombre: true } },
        },
      });

      await sincronizarJornadaInicialEmpleado(tx, {
        empleadoId: empleado.id,
        jornadaId: empleado.jornada_id,
        fechaInicio,
        usuarioId,
      });

      // EMP-M4: abrir el vínculo laboral inicial con la fecha de ingreso del alta completa
      await registrarVinculoLaboralInicial(tx, empleado.id, fechaInicio);

      // EMP-F1: el contrato inicial se crea en la misma transacción atómica (todo o nada)
      if (contratoInicial) {
        await tx.contratos.create({
          data: {
            id: IdentityGenerator.generateId(),
            empleado_id: empleado.id,
            estado: estado_contrato_enum.VIGENTE,
            contrato_origen_id: null,
            tipo_modalidad: contratoInicial.tipo_modalidad,
            fecha_inicio: contratoInicial.fecha_inicio,
            fecha_fin: contratoInicial.fecha_fin,
            observacion: contratoInicial.observacion,
            url: null,
          },
        });
      }

      return empleado;
    });
  }

  /**
   * Construye los datos financieros anidados del alta completa.
   * @param datos Datos financieros del DTO.
   * @param cifrado Campos sensibles ya cifrados y el régimen de salud validado.
   * @returns Payload de `dato_financiero.create`.
   */
  private datosFinancierosCreate(
    datos: CrearSchemaEmpleadoCompletoDto['datosFinanciero'],
    cifrado: {
      cuspp?: string | null;
      nroCuentaSueldo?: string | null;
      cciSueldo?: string | null;
      nroCuentaCts?: string | null;
      cciCts?: string | null;
      regimenSalud: NonNullable<ReturnType<typeof validarRegimenSalud>>;
    }
  ) {
    return {
      id: IdentityGenerator.generateId(),
      id_regimen: datos.id_regimen,
      id_tipo_afp: datos.id_tipo_afp ?? null,
      sueldo_basico: datos.sueldo_basico,
      cuspp: cifrado.cuspp,
      tipo_comision: sanitizarTexto(datos.tipo_comision),
      id_banco_sueldo: datos.id_banco_sueldo ?? null,
      tipo_cuenta_sueldo: datos.tipo_cuenta_sueldo,
      nro_cuenta_sueldo: cifrado.nroCuentaSueldo,
      cci_sueldo: cifrado.cciSueldo,
      id_banco_cts: datos.id_banco_cts ?? null,
      tipo_cuenta_cts: datos.tipo_cuenta_cts,
      nro_cuenta_cts: cifrado.nroCuentaCts,
      cci_cts: cifrado.cciCts,
      regimen_salud: cifrado.regimenSalud,
      eps_nombre: sanitizarTexto(datos.eps_nombre),
      eps_plan: sanitizarTexto(datos.eps_plan),
      eps_costo_adicional: datos.eps_costo_adicional ?? 0,
      sctr_salud: datos.sctr_salud ?? false,
      sctr_salud_condicion: datos.sctr_salud_condicion ?? null,
      sctr_salud_entidad: sanitizarTexto(datos.sctr_salud_entidad),
      sctr_salud_tasa: datos.sctr_salud_tasa ?? 0,
      sctr_pension: datos.sctr_pension ?? false,
      sctr_pension_condicion: datos.sctr_pension_condicion ?? null,
      sctr_pension_entidad: sanitizarTexto(datos.sctr_pension_entidad),
      sctr_pension_tasa: datos.sctr_pension_tasa ?? 0,
    };
  }
}
