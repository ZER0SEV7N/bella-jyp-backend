//src/modules/RRHH/organizacion/use-cases/empleado/helper/opciones-empleado.helper.ts
import { Prisma } from '@prisma/client';
import type { OpcionesEmpleadoQueryDto } from '@jyp/shared-contracts';

//Expresión SQL normalizada: minúsculas y sin tildes sobre nombre, apellido y documento.
//Incluye mayúsculas acentuadas por si la collation de la base no las convierte con lower().
const TEXTO_BUSQUEDA_EMPLEADO = Prisma.sql`translate(lower(coalesce(e.nombre, '') || ' ' || coalesce(e.apellido, '') || ' ' || coalesce(e.nro_documento, '')), 'áàäâéèëêíìïîóòöôúùüûñçÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇ', 'aaaaeeeeiiiioooouuuuncaaaaeeeeiiiioooouuuunc')`;

/**
 * Normaliza un token de búsqueda para compararlo contra el texto SQL normalizado.
 * Elimina tildes, pasa a minúsculas y descarta caracteres no alfanuméricos.
 * @param texto - Fragmento ingresado por el usuario.
 * @returns Token normalizado o cadena vacía si no queda contenido útil.
 */
export function normalizarTokenOpcionEmpleado(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Divide la búsqueda en palabras normalizadas; todas deberán coincidir (AND).
 * @param search - Texto libre recibido en el filtro search.
 * @returns Lista de tokens no vacíos.
 */
export function tokenizarBusquedaEmpleado(search?: string | null): string[] {
  if (!search) return [];
  return search
    .split(/\s+/)
    .map(normalizarTokenOpcionEmpleado)
    .filter((token) => token.length > 0);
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

  for (const token of tokenizarBusquedaEmpleado(query.search)) {
    filtros.push(Prisma.sql`${TEXTO_BUSQUEDA_EMPLEADO} LIKE ${`%${token}%`}`);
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
