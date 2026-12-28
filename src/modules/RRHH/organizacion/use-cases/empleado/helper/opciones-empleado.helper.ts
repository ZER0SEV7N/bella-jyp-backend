//src/modules/RRHH/organizacion/use-cases/empleado/helper/opciones-empleado.helper.ts
import { Prisma } from '@prisma/client';
import type { OpcionesEmpleadoQueryDto } from '@jyp/shared-contracts';
import {
  construirCondicionBusquedaEmpleado,
  normalizarTokenBusqueda,
  tokenizarBusqueda,
} from '@/common/utils/busqueda-normalizada.util';

/**
 * Normaliza un token de búsqueda para compararlo contra el texto SQL normalizado.
 * Elimina tildes, pasa a minúsculas y descarta caracteres no alfanuméricos.
 * @param texto - Fragmento ingresado por el usuario.
 * @returns Token normalizado o cadena vacía si no queda contenido útil.
 */
export function normalizarTokenOpcionEmpleado(texto: string): string {
  return normalizarTokenBusqueda(texto);
}

/**
 * Divide la búsqueda en palabras normalizadas; todas deberán coincidir (AND).
 * @param search - Texto libre recibido en el filtro search.
 * @returns Lista de tokens no vacíos.
 */
export function tokenizarBusquedaEmpleado(search?: string | null): string[] {
  return tokenizarBusqueda(search);
}

/**
 * Convierte el parámetro ids separado por comas en una lista limpia de identificadores.
 * La validez UUID se garantiza en el esquema compartido antes de llegar al caso de uso.
 * @param ids - Cadena con UUID separados por comas.
 * @returns Identificadores recortados y sin elementos vacíos.
 */
export function parsearIdsOpcionesEmpleado(ids?: string | null): string[] {
  if (!ids) return [];
  return ids
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
}

/**
 * Construye la consulta SQL liviana del catálogo de opciones de colaboradores (EMP-M6).
 * Aplica los filtros activo, ids y búsqueda multi-palabra antes del ORDER BY y LIMIT.
 * @param query - Filtros validados del endpoint.
 * @returns Consulta parametrizada de Prisma con solo id, nombre_completo y nro_documento.
 */
export function construirConsultaOpcionesEmpleado(
  query: OpcionesEmpleadoQueryDto
): Prisma.Sql {
  const filtros: Prisma.Sql[] = [];

  if (query.activo !== undefined) {
    filtros.push(Prisma.sql`e.activo = ${query.activo}`);
  }

  const ids = parsearIdsOpcionesEmpleado(query.ids);
  if (ids.length > 0) {
    const idsSql = Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));
    filtros.push(Prisma.sql`e.id IN (${idsSql})`);
  }

  const tokens = tokenizarBusquedaEmpleado(query.search);
  if (tokens.length > 0) {
    filtros.push(construirCondicionBusquedaEmpleado(tokens));
  }

  const whereSql = filtros.length
    ? Prisma.sql`WHERE ${Prisma.join(filtros, ' AND ')}`
    : Prisma.empty;
  const limite = query.limit ?? 50;

  return Prisma.sql`
    SELECT e.id,
           btrim(concat_ws(' ', e.nombre, e.apellido)) AS nombre_completo,
           e.nro_documento
    FROM empleados e
    ${whereSql}
    ORDER BY e.apellido ASC, e.nombre ASC
    LIMIT ${limite}
  `;
}
