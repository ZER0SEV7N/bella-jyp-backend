//src/modules/RRHH/use-cases/empleado/editarEmpleado.useCase.ts
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { estado_planilla_enum } from '@prisma/client';
import { PrismaService } from '@/common/prisma/prisma.service';
import { EditarEmpleadoDto } from '@jyp/shared-contracts';
import {
  sanitizarTexto,
  sanitizarFecha,
} from '@/common/utils/transformacion.util';
import { verificarDocumentoUnico } from '@/modules/RRHH/common/verificacciones-rrhh.helper';
import { resolverApellidosEdicion } from '@/modules/RRHH/common/apellidos.helper';
import { validarEntidadesEmpleado } from './helper/validacionesEmpleado';
import { validarSueldoCargo } from '@/modules/RRHH/datoFinanciero/use-case/helper/validacionesDatoFinanciero.helper';

/**
 * Caso de uso para editar un empleado en el módulo de RRHH.
 * Este caso de uso permite actualizar los datos de un empleado existente,
 * validando la unicidad del documento y las entidades relacionadas.
 */
@Injectable()
export class EditarEmpleadoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Edita un empleado existente en la base de datos (COM-F3).
   * @param id - ID del empleado a editar.
   * @param payload - Objeto que contiene los datos a actualizar del empleado.
   * @returns El empleado actualizado con sus datos completos.
   * @throws {NotFoundException} Si el empleado no existe o ha sido dado de baja.
   * @throws {BadRequestException} Si alguna validación de negocio falla.
   * @throws {ConflictException} Si el número de documento ya está registrado para otro empleado.
   */
  async execute(id: string, payload: EditarEmpleadoDto) {
    const empleado = await this.prisma.empleados.findUnique({
      where: { id, deleted_at: null },
    });

    if (!empleado)
      throw new NotFoundException({
        title: 'Colaborador no encontrado',
        detail: 'El legajo no existe o ha sido dado de baja (cesado).',
      });

    //Una vez que hay historia de asistencia, la jornada cambia con fecha de vigencia y actor.
    if (
      payload.jornada_id !== undefined &&
      payload.jornada_id !== empleado.jornada_id
    ) {
      const historial = await this.prisma.asistencia_jornada.count({
        where: { empleado_id: id },
      });
      if (historial > 0)
        throw new BadRequestException(
          'Asigne la nueva jornada desde gestión de asistencia indicando su fecha de vigencia.'
        );
    }

    //EMP-F7: la fecha de ingreso no puede moverse si ya existen planillas cerradas o declaradas.
    const fechaInicioPayload =
      payload.fecha_inicio !== undefined
        ? sanitizarFecha(payload.fecha_inicio)
        : undefined;
    if (
      fechaInicioPayload &&
      (!empleado.fecha_inicio ||
        fechaInicioPayload.toISOString().slice(0, 10) !==
          empleado.fecha_inicio.toISOString().slice(0, 10))
    ) {
      const planillasCerradas = await this.prisma.historial_planillas.count({
        where: {
          empleado_id: id,
          estado: {
            in: [
              estado_planilla_enum.CONGELADO,
              estado_planilla_enum.DECLARADO,
            ],
          },
        },
      });
      if (planillasCerradas > 0)
        throw new ConflictException({
          title: 'Fecha de ingreso bloqueada',
          detail:
            'No se puede modificar la fecha de ingreso porque el colaborador ya tiene planillas congeladas o declaradas.',
          campo: 'fecha_inicio',
        });
    }

    if (payload.afp_fecha_filiacion === null) {
      const financiero = await this.prisma.dato_financiero.findUnique({
        where: { empleado_id: id },
        select: { id_tipo_afp: true },
      });
      if (financiero?.id_tipo_afp)
        throw new BadRequestException(
          'No puede retirar la fecha de afiliación mientras el legajo tenga AFP.'
        );
    }

    //Validar unicidad del número de documento si se ha modificado
    if (
      payload.nro_documento &&
      payload.nro_documento.trim() !== empleado.nro_documento
    )
      await verificarDocumentoUnico(this.prisma, payload.nro_documento, id);

    //Validar que las entidades relacionadas (área, cargo, jornada) existan y estén activas
    await validarEntidadesEmpleado(this.prisma, payload, {
      area_id: empleado.area_id,
      cargo_id: empleado.cargo_id,
      jornada_id: empleado.jornada_id,
    });

    //ORG-M1: al cambiar el cargo, el sueldo vigente debe seguir dentro del rango del cargo nuevo.
    if (payload.cargo_id && payload.cargo_id !== empleado.cargo_id) {
      const financiero = await this.prisma.dato_financiero.findUnique({
        where: { empleado_id: id },
        select: { sueldo_basico: true },
      });
      if (financiero?.sueldo_basico != null)
        await validarSueldoCargo(
          this.prisma,
          payload.cargo_id,
          Number(financiero.sueldo_basico)
        );
    }

    const apellidos = resolverApellidosEdicion(payload, {
      apellido: empleado.apellido,
      apellido_paterno: empleado.apellido_paterno,
      apellido_materno: empleado.apellido_materno,
    });

    //Devolver el empleado actualizado con los datos sanitizados
    return await this.prisma.empleados.update({
      where: { id },
      data: {
        cargo_id: payload.cargo_id,
        area_id: payload.area_id,
        documento_id: payload.documento_id,
        jornada_id: payload.jornada_id,
        nro_documento: sanitizarTexto(payload.nro_documento),
        nombre: sanitizarTexto(payload.nombre),
        apellido: apellidos.apellido,
        apellido_paterno: apellidos.apellido_paterno,
        apellido_materno: apellidos.apellido_materno,
        email: sanitizarTexto(payload.email),
        telefono: sanitizarTexto(payload.telefono),
        sexo: payload.sexo,
        estado_civil: payload.estado_civil,
        nacionalidad: sanitizarTexto(payload.nacionalidad),
        direccion: sanitizarTexto(payload.direccion),
        referencia_direccion: sanitizarTexto(payload.referencia_direccion),
        ubigeo: sanitizarTexto(payload.ubigeo),
        distrito: sanitizarTexto(payload.distrito),
        provincia: sanitizarTexto(payload.provincia),
        departamento: sanitizarTexto(payload.departamento),
        fecha_nacimiento: sanitizarFecha(payload.fecha_nacimiento),
        fecha_inicio: fechaInicioPayload,
        afp_fecha_filiacion: sanitizarFecha(payload.afp_fecha_filiacion),
        asig_familiar: payload.asig_familiar,
      },
      include: {
        area: { select: { id: true, nombre: true } },
        cargo: { select: { id: true, nombre: true } },
        jornada: { select: { id: true, nombre: true } },
      },
    });
  }
}
