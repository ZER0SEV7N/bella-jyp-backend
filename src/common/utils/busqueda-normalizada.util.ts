//src/common/utils/busqueda-normalizada.util.ts
import { Prisma } from '@prisma/client';
import type { PrismaService } from '@/common/prisma/prisma.service';

//Tabla de sustitución para normalize SQL sin depender de la extensión unaccent.
const ACENTOS_SQL =
  'áàäâéèëêíìïîóòöôúùüûñçÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇ';
const SIN_ACENTO_SQL =
  'aaaaeeeeiiiioooouuuuncaaaaeeeeiiiioooouuuunc';

/**
 * Normaliza texto para búsqueda: minúsculas y sin diacríticos (NFD).
 * @param texto - Texto original.
 * @returns Texto normalizado.
 */
export function normalizarTextoBusqueda(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Normaliza un token de búsqueda dejando solo letras y números.
 * @param texto - Fragmento original.
 * @returns Token normalizado o cadena vacía.
 */
export function normalizarTokenBusqueda(texto: string): string {
  return normalizarTextoBusqueda(texto).replace(/[^a-z0-9]/g, '');
}

/**
 * Divide una búsqueda en palabras normalizadas; todas deberán coincidir (AND).
 * @param search - Texto libre recibido del usuario.
 * @returns Tokens no vacíos.
 */
export function tokenizarBusqueda(search?: string | null): string[] {
  if (!search) return [];
  return search
    .split(/\s+/)
    .map(normalizarTokenBusqueda)
    .filter((token) => token.length > 0);
}

/**
 * Construye una expresión SQL que concatena columnas y las normaliza a minúsculas
 * sin tildes, sin depender de la extensión `unaccent`.
 * @param columnas - Fragmentos de columnas controlados por el llamador.
 * @returns Expresión SQL normalizada.
 */
export function expresionSqlTextosNormalizados(
  columnas: Prisma.Sql[]
): Prisma.Sql {
  return Prisma.sql`translate(lower(concat_ws(' ', ${Prisma.join(columnas, ', ')})), ${Prisma.raw(`'${ACENTOS_SQL}'`)}, ${Prisma.raw(`'${SIN_ACENTO_SQL}'`)})`;
}

/**
 * Construye la condición SQL para que todos los tokens coincidan en cualquier parte
 * del nombre, apellido, documento (y opcionalmente correo) del empleado.
 * @param tokens - Palabras normalizadas de la búsqueda.
 * @param incluirEmail - Agrega la columna email a la búsqueda.
 * @returns Condición SQL parametrizada o TRUE si no hay tokens.
 */
export function construirCondicionBusquedaEmpleado(
  tokens: string[],
  incluirEmail = false
): Prisma.Sql {
  if (tokens.length === 0) return Prisma.sql`TRUE`;

  const columnas = [
    Prisma.sql`e.nombre`,
    Prisma.sql`e.apellido`,
    Prisma.sql`e.nro_documento`,
  ];
  if (incluirEmail) columnas.push(Prisma.sql`e.email`);
  const expresion = expresionSqlTextosNormalizados(columnas);

  const condiciones = tokens.map(
    (token) => Prisma.sql`${expresion} LIKE ${`%${token}%`}`
  );
  return Prisma.sql`(${Prisma.join(condiciones, ' AND ')})`;
}

/**
 * Busca identificadores de empleados cuyo nombre, apellido o documento contengan
 * todas las palabras de `search`, ignorando tildes y mayúsculas (EMP-F5).
 * @param prisma - Cliente con acceso a `$queryRaw`.
 * @param search - Texto libre de búsqueda.
 * @param opciones - `incluirEmail` para conservar la búsqueda por correo en empleados.
 * @returns IDs que coinciden, o null si la búsqueda no contiene tokens.
 */
export async function buscarEmpleadoIdsPorBusqueda(
  prisma: Pick<PrismaService, '$queryRaw'>,
  search?: string | null,
  opciones: { incluirEmail?: boolean } = {}
): Promise<string[] | null> {
  const tokens = tokenizarBusqueda(search);
  if (tokens.length === 0) return null;

  const condicion = construirCondicionBusquedaEmpleado(
    tokens,
    opciones.incluirEmail === true
  );
  const filas = await prisma.$queryRaw<Array<{ id: string }>>(
    Prisma.sql`SELECT e.id FROM empleados e WHERE ${condicion}`
  );
  return filas.map((fila) => fila.id);
}
