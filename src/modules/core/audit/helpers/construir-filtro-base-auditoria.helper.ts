// src/modules/core/audit/helpers/construir-filtro-base-auditoria.helper.ts
import { ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  TABLAS_PERMITIDAS_CONTADOR,
  TABLAS_PERMITIDAS_RRHH,
} from '../config/auditoria-tablas.config';

/**
 * Helper que construye un filtro base para consultar los registros de auditoría (`audit_log`) según los parámetros proporcionados y el rol del usuario solicitante.
 * Este helper permite aplicar restricciones de visibilidad según el rol del usuario, asegurando que solo pueda acceder a los registros que le corresponden.
 */
export interface UsuarioSolicitanteAuditoria {
  id: string;
  rol: string;
}

/**
 * Filtros de auditoría que pueden ser aplicados para consultar los registros de auditoría.
 * Estos filtros incluyen la tabla afectada, la acción realizada, el usuario que realizó la acción, el registro afectado, el tipo y ID del afectado, así como un rango de fechas.
 */
export interface FiltrosAuditoria {
  tabla_afectada?: string;
  /** Lista explícita de tablas permitidas (por ejemplo los módulos de AUD-M4). */
  tablas_afectadas?: string[];
  accion?: string;
  usuario_id?: string;
  registro_id?: string;
  afectado_tipo?: string;
  afectado_id?: string;
  desde?: string;
  hasta?: string;
}

/**
 * Opciones de interpretación de los filtros.
 */
export interface OpcionesFiltroAuditoria {
  /**
   * Interpreta `desde` y `hasta` como días de Lima (UTC-5 fijo): de las 05:00Z del día `desde`
   * hasta las 05:00Z del día siguiente a `hasta`, exclusive. Sin esta opción se mantienen los
   * límites en UTC que usa `/logs`.
   */
  diasEnHoraLima?: boolean;
}

const DESFASE_LIMA_HORAS = 5;

/**
 * Construye un rango de fechas para filtrar los registros de auditoría según los filtros proporcionados.
 *
 * @param filtros - Filtros de auditoría que pueden incluir `desde` y `hasta` para definir el rango de fechas.
 * @param opciones - Opciones de interpretación de los filtros, como si se deben considerar los días en hora de Lima.
 * @returns - Un objeto de filtro de Prisma que representa el rango de fechas para la consulta de auditoría.
 */
function construirRangoFechas(
  filtros: FiltrosAuditoria,
  opciones: OpcionesFiltroAuditoria
): Prisma.audit_logWhereInput {
  // Si no se especifican los filtros de fecha `desde` y `hasta`, se devuelve un objeto vacío, lo que significa que no se aplicará ningún filtro de rango de fechas.
  if (!filtros.desde && !filtros.hasta) return {};

  // Si se especifica la opción `diasEnHoraLima`, se ajusta el rango de fechas para que considere los días en la zona horaria de Lima (UTC-5).
  // Se calcula el inicio del día y el final del día siguiente para establecer el rango.
  if (opciones.diasEnHoraLima) {
    const inicioDia = (fecha: string, sumarDias: number) => {
      const [anio, mes, dia] = fecha.slice(0, 10).split('-').map(Number);
      return new Date(
        Date.UTC(anio, mes - 1, dia + sumarDias, DESFASE_LIMA_HORAS)
      );
    };
    return {
      created_at: {
        ...(filtros.desde && { gte: inicioDia(filtros.desde, 0) }),
        ...(filtros.hasta && { lt: inicioDia(filtros.hasta, 1) }),
      },
    };
  }

  // Si no se especifica la opción `diasEnHoraLima`, se construye el rango de fechas en UTC, considerando el inicio del día y el final del día siguiente.
  return {
    created_at: {
      ...(filtros.desde && { gte: new Date(filtros.desde) }),
      ...(filtros.hasta && {
        lte: new Date(`${filtros.hasta.slice(0, 10)}T23:59:59.999Z`),
      }),
    },
  };
}

/**
 * Construye el filtro de `audit_log` según los parámetros y el rol de quien consulta.
 *
 * @param usuario - Usuario autenticado; su rol limita las tablas visibles.
 * @param filtros - Filtros pedidos.
 * @param opciones - Cómo interpretar las fechas.
 * @returns El filtro de Prisma.
 * @throws {ForbiddenException} Si el rol no puede auditar o la tabla pedida.
 */
function construirFiltrosConsulta(
  filtros: FiltrosAuditoria,
  opciones: OpcionesFiltroAuditoria
): Prisma.audit_logWhereInput {
  const filtroTabla = filtros.tabla_afectada
    ? { tabla_afectada: filtros.tabla_afectada }
    : filtros.tablas_afectadas !== undefined
      ? { tabla_afectada: { in: filtros.tablas_afectadas } }
      : {};
  return {
    ...filtroTabla,
    ...(filtros.accion && { accion: filtros.accion }),
    ...(filtros.usuario_id && { usuario_id: filtros.usuario_id }),
    ...(filtros.registro_id && { registro_id: filtros.registro_id }),
    ...(filtros.afectado_tipo && { afectado_tipo: filtros.afectado_tipo }),
    ...(filtros.afectado_id && { afectado_id: filtros.afectado_id }),
    ...construirRangoFechas(filtros, opciones),
  };
}

/**
 * Aplica la lista permitida del rol sobre una tabla explícita o un grupo de tablas.
 * Un grupo se intersecta con las tablas que el rol puede ver; si no queda ninguna, rechaza.
 *
 * @param where - Filtro base de `audit_log`.
 * @param permitidas - Tablas visibles para el rol.
 * @param tablaAfectada - Tabla única solicitada, si existe.
 * @param tablasAfectadas - Grupo de tablas solicitado, si existe.
 * @returns El filtro con las restricciones aplicadas.
 * @throws {ForbiddenException} Si ninguna de las tablas solicitadas es visible para el rol.
 */
function aplicarTablasPermitidas(
  where: Prisma.audit_logWhereInput,
  permitidas: readonly string[],
  tablaAfectada?: string,
  tablasAfectadas?: string[]
): Prisma.audit_logWhereInput {
  if (tablaAfectada) {
    if (!permitidas.includes(tablaAfectada))
      throw new ForbiddenException(
        'Su rol no tiene permiso para auditar la tabla solicitada.'
      );
    return where;
  }
  if (tablasAfectadas !== undefined) {
    const interseccion = tablasAfectadas.filter((tabla) =>
      permitidas.includes(tabla)
    );
    if (interseccion.length === 0)
      throw new ForbiddenException(
        'Su rol no tiene permiso para auditar la tabla solicitada.'
      );
    return { ...where, tabla_afectada: { in: interseccion } };
  }
  return { ...where, tabla_afectada: { in: [...permitidas] } };
}

/**
 * Construye el filtro de `audit_log` según los parámetros y el rol de quien consulta.
 *
 * @param where - Filtro base de `audit_log`.
 * @param usuario - Usuario autenticado; su rol limita las tablas visibles.
 * @param tablaAfectada - Tabla afectada, si se especifica.
 * @param tablasAfectadas - Grupo de tablas solicitado, si se especifica.
 * @returns El filtro de Prisma con las restricciones aplicadas.
 */
function aplicarRestriccionRol(
  where: Prisma.audit_logWhereInput,
  usuario: UsuarioSolicitanteAuditoria,
  tablaAfectada?: string,
  tablasAfectadas?: string[]
): Prisma.audit_logWhereInput {
  // Los administradores pueden ver todo; el grupo solicitado ya quedó acotado en el filtro base.
  if (usuario.rol === 'ADMIN') return where;

  // RRHH solo ve las tablas de su ámbito funcional (AUD-F4).
  if (usuario.rol === 'RRHH')
    return aplicarTablasPermitidas(
      where,
      TABLAS_PERMITIDAS_RRHH,
      tablaAfectada,
      tablasAfectadas
    );

  //Los contadores ven una lista fija de tablas de nómina, aunque la acción la haya hecho RRHH
  //o el cálculo masivo (AUD-M3). Reemplaza la regla anterior "sus logs y los de ASISTENTE".
  if (usuario.rol === 'CONTADOR')
    return aplicarTablasPermitidas(
      where,
      TABLAS_PERMITIDAS_CONTADOR,
      tablaAfectada,
      tablasAfectadas
    );

  throw new ForbiddenException(
    'No tiene los privilegios para auditar el sistema.'
  );
}

/**
 * Construye el filtro de `audit_log` según los parámetros y el rol de quien consulta.
 *
 * @param usuario - Usuario autenticado; su rol limita las tablas visibles.
 * @param filtros - Filtros pedidos.
 * @param opciones - Cómo interpretar las fechas.
 * @returns El filtro de Prisma.
 * @throws {ForbiddenException} Si el rol no puede auditar o la tabla pedida.
 */
export function construirFiltroBase(
  usuario: UsuarioSolicitanteAuditoria,
  filtros: FiltrosAuditoria,
  opciones: OpcionesFiltroAuditoria = {}
): Prisma.audit_logWhereInput {
  const where = construirFiltrosConsulta(filtros, opciones);
  return aplicarRestriccionRol(
    where,
    usuario,
    filtros.tabla_afectada,
    filtros.tablas_afectadas
  );
}
