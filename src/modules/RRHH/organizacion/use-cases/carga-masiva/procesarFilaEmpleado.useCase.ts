//src/modules/RRHH/organizacion/use-cases/carga-masiva/procesarFilaEmpleado.useCase.ts
import { Injectable, Optional } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { CLS_USER_ID } from '@/common/cls/cls.constants';
import { PrismaService } from '@/common/prisma/prisma.service';
import type { Prisma } from '@prisma/client';
import type { CargaMasivaFilaDTO } from '@jyp/shared-contracts';
import { IdentityGenerator } from '@/common/utils/uuid.util';
import { normalizarFecha } from './helpers/normalizaciones.helper';
import { sincronizarJornadaInicialEmpleado } from '@/modules/RRHH/common/sincronizar-jornada-inicial.helper';
import { registrarVinculoLaboralInicial } from '@/modules/RRHH/common/vinculo-laboral.helper';
import type { ContextoCatalogosCargaMasiva } from './helpers/catalogos-carga-masiva.helper';
import {
  clasificarEmpleadoCarga,
  mensajeEmpleadoCesado,
} from './helpers/clasificacion-carga.helper';
import { crearDatoFinancieroCargaMasiva } from './helpers/datos-financieros-carga-masiva.helper';
import {
  validarActualizacionEmpleadoCarga,
  type DatosActualizacionExistente,
  type EmpleadoExistenteCarga,
} from './helpers/actualizar-empleado-carga.helper';
import { resolverApellidos } from '@/modules/RRHH/common/apellidos.helper';
import { obtenerErrorRangoSalarial } from '@/modules/RRHH/common/validar-rango-salarial.helper';
import type { cargo } from '@prisma/client';

interface CamposEmpleadoCarga {
  nombre: string;
  apellido: string;
  apellido_paterno: string;
  apellido_materno: string;
  email: string;
  telefono: string;
  sexo: CargaMasivaFilaDTO['sexo'];
  estado_civil: CargaMasivaFilaDTO['estado_civil'];
  fecha_nacimiento: Date;
  direccion: string;
  referencia_direccion: string;
  nacionalidad: string;
  afp_fecha_filiacion: Date | null;
  departamento: string;
  provincia: string;
  distrito: string;
  ubigeo: string;
  jornada_id: string | null;
  fecha_inicio: Date;
  asig_familiar: boolean;
}

/**
 * Valida el sueldo de la fila contra el rango del cargo (ORG-M1): en altas nuevas usa el sueldo
 * de la fila; en existentes sin ficha financiera también, y si ya tiene ficha solo cuando cambia
 * el cargo (se valida el sueldo vigente del legajo contra el cargo nuevo).
 *
 * @param existente - Empleado existente con su ficha financiera mínima, o `null` si es alta.
 * @param fila - Fila de carga masiva pre-validada.
 * @param cargo - Cargo resuelto del contexto.
 */
function validarSueldoCargaMasiva(
  existente: EmpleadoExistenteCarga | null,
  fila: CargaMasivaFilaDTO,
  cargo: cargo
): void {
  const sueldoExistente = existente?.dato_financiero?.sueldo_basico;
  if (existente && existente.cargo_id === cargo.id && sueldoExistente != null)
    return;
  const sueldoAValidar =
    sueldoExistente != null ? Number(sueldoExistente) : fila.sueldo_basico;
  const errorRango = obtenerErrorRangoSalarial(sueldoAValidar, cargo);
  if (errorRango) throw new Error(errorRango);
}

/**
 * Caso de uso para procesar una fila de datos de empleado en la carga masiva.
 * Recibe un `contexto` con los catálogos ya resueltos (área, cargo, jornada, régimen, AFP y bancos)
 * para no consultar la base de datos por cada fila (elimina el patrón N+1).
 * Las filas nuevas crean el legajo completo; las existentes aplican las reglas de edición individual
 * y nunca sobrescriben datos financieros protegidos; los cesados se rechazan.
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
    const apellidos = resolverApellidos({
      apellido: fila.apellido,
      apellido_paterno: fila.apellido_paterno,
      apellido_materno: fila.apellido_materno,
    });
    //También protege los trabajos antiguos que quedaron en cola antes del contrato obligatorio.
    if (!fila.nombre?.trim() || !apellidos.apellido.trim())
      throw new Error(
        `La fila del trabajo ${jobId} requiere nombre y apellido completos.`
      );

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

    const jornadaNombre = fila.jornada?.trim();
    const jornada = jornadaNombre
      ? contexto.jornada.get(jornadaNombre.toLowerCase()) ?? null
      : null;
    if (jornadaNombre && !jornada)
      throw new Error(
        `La jornada '${fila.jornada}' no existe en la base de datos.`
      );
    const jornadaId = jornada?.id ?? null;

    //Normalizar las fechas previamente validadas por el contrato de carga.
    const fechaNacimiento = normalizarFecha(fila.fecha_nacimiento);
    const fechaInicio = normalizarFecha(fila.fecha_inicio);
    if (!fechaInicio || !fechaNacimiento)
      throw new Error('Las fechas de nacimiento e ingreso son obligatorias.');
    const afpFechaFiliacion = normalizarFecha(fila.afp_fecha_filiacion);

    const camposEmpleado: CamposEmpleadoCarga = {
      nombre: fila.nombre.trim(),
      apellido: apellidos.apellido,
      apellido_paterno: apellidos.apellido_paterno,
      apellido_materno: apellidos.apellido_materno,
      email: fila.email.trim(),
      telefono: fila.telefono.trim(),
      sexo: fila.sexo,
      estado_civil: fila.estado_civil,
      fecha_nacimiento: fechaNacimiento,
      direccion: fila.direccion.trim(),
      referencia_direccion: fila.referencia_direccion.trim(),
      nacionalidad: fila.nacionalidad,
      afp_fecha_filiacion: afpFechaFiliacion,
      departamento: fila.departamento.trim(),
      provincia: fila.provincia.trim(),
      distrito: fila.distrito.trim(),
      ubigeo: fila.ubigeo.trim(),
      jornada_id: jornadaId,
      fecha_inicio: fechaInicio,
      asig_familiar: Boolean(fila.asig_familiar),
    };

    //Persistir los datos del empleado y su información financiera de manera atómica.
    await this.prisma.$transaction(async (tx) => {
      const existente = await tx.empleados.findUnique({
        where: { nro_documento: nroDoc },
        select: {
          id: true,
          area_id: true,
          cargo_id: true,
          jornada_id: true,
          estado_laboral: true,
          deleted_at: true,
          activo: true,
          dato_financiero: {
            select: { id: true, id_tipo_afp: true, sueldo_basico: true },
          },
        },
      });
      const clasificacion = clasificarEmpleadoCarga(existente);
      if (clasificacion === 'cesado')
        throw new Error(mensajeEmpleadoCesado(nroDoc));
      validarSueldoCargaMasiva(existente, fila, cargo);

      if (!existente) {
        await this.crearEmpleado(tx, fila, contexto, {
          tipoDocId: tipoDoc.id,
          areaId: area.id,
          cargoId: cargo.id,
          fechaInicio,
          camposEmpleado,
        });
        return;
      }

      await this.actualizarEmpleadoExistente(tx, existente, fila, contexto, {
        documentoId: tipoDoc.id,
        area,
        cargo,
        jornada,
        jornadaId,
        afpFechaFiliacion,
      }, fechaInicio, camposEmpleado);
    });
  }

  /**
   * Crea un colaborador nuevo con su jornada inicial, vínculo laboral y ficha financiera.
   */
  private async crearEmpleado(
    tx: Prisma.TransactionClient,
    fila: CargaMasivaFilaDTO,
    contexto: ContextoCatalogosCargaMasiva,
    datos: {
      tipoDocId: string;
      areaId: string;
      cargoId: string;
      fechaInicio: Date;
      camposEmpleado: CamposEmpleadoCarga;
    }
  ): Promise<void> {
    const empleado = await tx.empleados.create({
      data: {
        id: IdentityGenerator.generateId(),
        documento_id: datos.tipoDocId,
        nro_documento: fila.nro_documento.trim(),
        area_id: datos.areaId,
        cargo_id: datos.cargoId,
        estado_laboral: 'ACTIVO',
        activo: true,
        estado_sincronizacion: 'COMPLETO',
        ...datos.camposEmpleado,
      },
    });

    await sincronizarJornadaInicialEmpleado(tx, {
      empleadoId: empleado.id,
      jornadaId: empleado.jornada_id,
      fechaInicio: datos.fechaInicio,
      usuarioId: this.cls?.get<string>(CLS_USER_ID),
      motivo:
        'Asignación inicial automática vía carga masiva de colaboradores.',
    });
    await registrarVinculoLaboralInicial(tx, empleado.id, datos.fechaInicio);
    await crearDatoFinancieroCargaMasiva(tx, empleado.id, fila, contexto);
  }

  /**
   * Actualiza un colaborador activo existente respetando las reglas de la edición individual:
   * bloquea cambios de jornada con historial y no sobrescribe la ficha financiera existente.
   */
  private async actualizarEmpleadoExistente(
    tx: Prisma.TransactionClient,
    existente: EmpleadoExistenteCarga,
    fila: CargaMasivaFilaDTO,
    contexto: ContextoCatalogosCargaMasiva,
    datos: DatosActualizacionExistente,
    fechaInicio: Date,
    camposEmpleado: CamposEmpleadoCarga
  ): Promise<void> {
    await validarActualizacionEmpleadoCarga(tx, existente, datos);

    await tx.empleados.update({
      where: { id: existente.id },
      data: {
        ...camposEmpleado,
        documento_id: datos.documentoId,
        area_id: datos.area.id,
        cargo_id: datos.cargo.id,
      },
    });

    if (datos.jornadaId !== existente.jornada_id)
      await sincronizarJornadaInicialEmpleado(tx, {
        empleadoId: existente.id,
        jornadaId: datos.jornadaId,
        fechaInicio,
        usuarioId: this.cls?.get<string>(CLS_USER_ID),
        motivo: 'Actualización de jornada vía carga masiva de colaboradores.',
      });

    //La ficha financiera existente está protegida; solo se crea si el legajo aún no tiene una.
    if (!existente.dato_financiero)
      await crearDatoFinancieroCargaMasiva(tx, existente.id, fila, contexto);
  }
}
