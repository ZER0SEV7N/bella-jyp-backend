// src/modules/RRHH/organizacion/use-cases/carga-masiva/helpers/catalogos-carga-masiva.helper.ts
import { PrismaService } from '@/common/prisma/prisma.service';
import { normalizarParaBusqueda } from '@/common/utils/transformacion.util';
import type { CargaMasivaFilaDTO } from '@jyp/shared-contracts';
import type {
  area,
  bancos,
  cargo,
  jornada,
  regimen_pension,
  tipo_afp,
  tipo_documento,
} from '@prisma/client';

/**
 * Catálogos resueltos una única vez por job de carga masiva, indexados por nombre en minúsculas.
 * Evita el patrón N+1 y solo acepta catálogos existentes: las áreas y cargos inexistentes se
 * rechazan en la pre-validación en lugar de crearse automáticamente (CMA-F2/F3).
 */
export interface ContextoCatalogosCargaMasiva {
  tipoDocumento: Map<string, tipo_documento>;
  area: Map<string, area>;
  /** Clave compuesta `${areaId}::${nombre.toLowerCase()}` porque el cargo pertenece a un área. */
  cargo: Map<string, cargo>;
  jornada: Map<string, Pick<jornada, 'id' | 'activo'>>;
  regimenOnp: regimen_pension | null;
  regimenAfp: regimen_pension | null;
  tipoAfp: Map<string, tipo_afp>;
  banco: Map<string, bancos>;
}

/** Alias de códigos habituales de banco hacia su nombre oficial en catálogo. */
const ALIAS_BANCOS = new Map<string, string>([
  ['bcp', 'BANCO DE CREDITO DEL PERU (BCP)'],
  ['banco de credito', 'BANCO DE CREDITO DEL PERU (BCP)'],
  ['banco de credito del peru', 'BANCO DE CREDITO DEL PERU (BCP)'],
  ['bbva', 'BBVA PERU'],
]);

/** Alias de códigos habituales de AFP hacia su nombre oficial en catálogo. */
const ALIAS_AFP = new Map<string, string>([
  ['afp integra', 'INTEGRA'],
  ['afp prima', 'PRIMA'],
  ['afp habitat', 'HABITAT'],
  ['afp profuturo', 'PROFUTURO'],
]);

/**
 * Devuelve los nombres únicos (recortados y conservando el caso de la primera aparición) para
 * resolver cada catálogo una sola vez.
 */
function nombresUnicos(valores: Array<string | null | undefined>): string[] {
  const vistos = new Set<string>();
  const resultado: string[] = [];
  for (const valor of valores) {
    if (!valor) continue;
    const limpio = valor.trim();
    const clave = limpio.toLowerCase();
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    resultado.push(limpio);
  }
  return resultado;
}

/**
 * Busca un catálogo por nombre exacto (insensible a mayúsculas) o por alias de código conocido.
 * Nunca usa `contains`, para evitar que un texto genérico elija un banco o AFP equivocados.
 */
async function buscarPorNombreExacto<T>(
  nombre: string,
  aliases: Map<string, string>,
  buscar: (nombreExacto: string) => Promise<T | null>
): Promise<T | null> {
  const original = nombre.trim();
  const alias = aliases.get(normalizarParaBusqueda(original));
  const candidatos =
    alias && alias.toLowerCase() !== original.toLowerCase()
      ? [original, alias]
      : [original];
  for (const candidato of candidatos) {
    const encontrado = await buscar(candidato);
    if (encontrado) return encontrado;
  }
  return null;
}

/** Resuelve los tipos de documento por nombre exacto. */
async function cargarTiposDocumento(
  prisma: PrismaService,
  registros: CargaMasivaFilaDTO[]
): Promise<Map<string, tipo_documento>> {
  const tipoDocumento = new Map<string, tipo_documento>();
  for (const nombre of nombresUnicos(registros.map((r) => r.tipo_documento))) {
    const encontrado = await prisma.tipo_documento.findFirst({
      where: { tipo_documento: { equals: nombre, mode: 'insensitive' } },
    });
    if (encontrado) tipoDocumento.set(nombre.toLowerCase(), encontrado);
  }
  return tipoDocumento;
}

/** Resuelve solo áreas existentes, sin crear catálogos por errores de tipeo (CMA-F2). */
async function cargarAreas(
  prisma: PrismaService,
  registros: CargaMasivaFilaDTO[]
): Promise<Map<string, area>> {
  const area = new Map<string, area>();
  for (const nombre of nombresUnicos(registros.map((r) => r.area))) {
    const encontrada = await prisma.area.findFirst({
      where: {
        nombre: { equals: nombre, mode: 'insensitive' },
        deleted_at: null,
      },
    });
    if (encontrada) area.set(nombre.toLowerCase(), encontrada);
  }
  return area;
}

/** Resuelve cargos existentes dentro del área ya resuelta, sin crearlos (CMA-F2). */
async function cargarCargos(
  prisma: PrismaService,
  registros: CargaMasivaFilaDTO[],
  areas: Map<string, area>
): Promise<Map<string, cargo>> {
  const cargo = new Map<string, cargo>();
  for (const registro of registros) {
    const areaResuelta = areas.get(registro.area.trim().toLowerCase());
    if (!areaResuelta) continue;
    const nombre = registro.cargo.trim();
    const clave = `${areaResuelta.id}::${nombre.toLowerCase()}`;
    if (cargo.has(clave)) continue;

    const encontrado = await prisma.cargo.findFirst({
      where: {
        nombre: { equals: nombre, mode: 'insensitive' },
        id_area: areaResuelta.id,
        deleted_at: null,
      },
    });
    if (encontrado) cargo.set(clave, encontrado);
  }
  return cargo;
}

/** Resuelve jornadas existentes por nombre exacto. */
async function cargarJornadas(
  prisma: PrismaService,
  registros: CargaMasivaFilaDTO[]
): Promise<Map<string, Pick<jornada, 'id' | 'activo'>>> {
  const jornada = new Map<string, Pick<jornada, 'id' | 'activo'>>();
  for (const nombre of nombresUnicos(registros.map((r) => r.jornada))) {
    const encontrada = await prisma.jornada.findFirst({
      where: {
        nombre: { equals: nombre, mode: 'insensitive' },
        deleted_at: null,
      },
      select: { id: true, activo: true },
    });
    if (encontrada) jornada.set(nombre.toLowerCase(), encontrada);
  }
  return jornada;
}

/** Resuelve AFP por nombre exacto o alias, sin `contains` (CMA-F3). */
async function cargarTiposAfp(
  prisma: PrismaService,
  registros: CargaMasivaFilaDTO[]
): Promise<Map<string, tipo_afp>> {
  const tipoAfp = new Map<string, tipo_afp>();
  const nombres = nombresUnicos(
    registros
      .filter((r) => r.regimen_pension === 'AFP')
      .map((r) => r.tipo_afp)
  );
  for (const nombre of nombres) {
    const encontrada = await buscarPorNombreExacto(nombre, ALIAS_AFP, (exacto) =>
      prisma.tipo_afp.findFirst({
        where: { nombre: { equals: exacto, mode: 'insensitive' } },
      })
    );
    if (encontrada) tipoAfp.set(nombre.toLowerCase(), encontrada);
  }
  return tipoAfp;
}

/** Resuelve bancos por nombre exacto o alias de código, sin `contains` (CMA-F3). */
async function cargarBancos(
  prisma: PrismaService,
  registros: CargaMasivaFilaDTO[]
): Promise<Map<string, bancos>> {
  const banco = new Map<string, bancos>();
  const nombres = nombresUnicos([
    ...registros.map((r) => r.banco_sueldo),
    ...registros.map((r) => r.banco_cts),
  ]);
  for (const nombre of nombres) {
    const encontrado = await buscarPorNombreExacto(nombre, ALIAS_BANCOS, (exacto) =>
      prisma.bancos.findFirst({
        where: { nombre: { equals: exacto, mode: 'insensitive' } },
      })
    );
    if (encontrado) banco.set(nombre.toLowerCase(), encontrado);
  }
  return banco;
}

/**
 * Resuelve todos los catálogos que necesita la carga masiva en una sola pasada por nombre único.
 * No crea áreas ni cargos: los inexistentes quedan fuera del contexto y se rechazan al validar/procesar.
 * @param prisma - Servicio de base de datos.
 * @param registros - Filas del archivo de carga masiva.
 * @returns Contexto con los catálogos existentes indexados para consulta en memoria.
 */
export async function prepararCatalogosCargaMasiva(
  prisma: PrismaService,
  registros: CargaMasivaFilaDTO[]
): Promise<ContextoCatalogosCargaMasiva> {
  const tipoDocumento = await cargarTiposDocumento(prisma, registros);
  const area = await cargarAreas(prisma, registros);
  const cargo = await cargarCargos(prisma, registros, area);
  const jornada = await cargarJornadas(prisma, registros);

  // Regímenes pensionarios por la bandera explícita es_afp (CAT-M2).
  const regimenOnp = await prisma.regimen_pension.findFirst({
    where: { es_afp: false },
  });
  const regimenAfp = await prisma.regimen_pension.findFirst({
    where: { es_afp: true },
  });
  const tipoAfp = await cargarTiposAfp(prisma, registros);
  const banco = await cargarBancos(prisma, registros);

  return {
    tipoDocumento,
    area,
    cargo,
    jornada,
    regimenOnp,
    regimenAfp,
    tipoAfp,
    banco,
  };
}
