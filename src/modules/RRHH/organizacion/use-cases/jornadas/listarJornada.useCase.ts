//src/modules/RRHH/use-cases/jornadas/listarJornada.useCase.ts
//Caso de uso para listar las jornadas laborales con paginación y filtrado
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/common/prisma/prisma.service';
import type { ListarJornadasLocalQueryDto } from '../../schemas/listar-jornadas.schema';
import { evaluarAdmisionJornada } from '@/modules/asistencia/domain/admitida-asistencia.helper';

/**
 * Caso de uso para listar las jornadas laborales en el sistema.
 * Permite a los usuarios con los roles adecuados (ADMIN, RRHH)
 * obtener un listado de jornadas laborales con soporte para paginación y filtrado por estado y tipo de jornada.
 */
@Injectable()
export class ListarJornadaUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta el caso de uso para listar las jornadas laborales con paginación y filtrado.
   * @param query - Parámetros de consulta para la paginación y filtrado de las jornadas laborales.
   * @returns Un objeto que contiene la lista de jornadas laborales y metadatos de paginación.
   */
  async execute(query: ListarJornadasLocalQueryDto) {
    //Desestructurar los parámetros de consulta y establecer valores predeterminados
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 10;
    const skip = (page - 1) * limit;

    //Construir la condición WHERE para filtrar las jornadas laborales según los parámetros proporcionados en la consulta
    const where: Prisma.jornadaWhereInput = { deleted_at: null };

    if (query.activo !== undefined) where.activo = query.activo;
    if (query.turno) where.turno = query.turno;
    if (query.modalidad) where.modalidad = query.modalidad;
    if (query.duracion) where.duracion = query.duracion;

    //Filtrado por búsqueda de texto en nombre o descripción de la jornada laboral
    if (query.search && query.search.trim() !== '')
      where.OR = [
        { nombre: { contains: query.search.trim(), mode: 'insensitive' } },
        { descripcion: { contains: query.search.trim(), mode: 'insensitive' } },
      ];

    //Filtrado directo por área aplicable a través de la tabla pivote
    if (query.area_id)
      where.jornada_areas = { some: { area_id: query.area_id } };

    const select = {
      id: true,
      nombre: true,
      descripcion: true,
      duracion: true,
      turno: true,
      modalidad: true,
      total_horas_semana: true,
      tolerancia_minutos: true,
      activo: true,
      //JOR-M1: el horario semanal se necesita para calcular si asistencia admite la jornada.
      horario_semanal: true,
      _count: {
        select: {
          empleados: { where: { activo: true, deleted_at: null } },
          jornada_areas: true,
        },
      },
      jornada_areas: {
        include: { area: { select: { id: true, nombre: true } } },
      },
    } satisfies Prisma.jornadaSelect;

    //JOR-M1: el filtro `admitida_por_asistencia` se calcula con la misma regla del motor,
    //por lo que se evalúa en memoria sobre las jornadas filtradas y luego se pagina.
    if (query.admitida_por_asistencia !== undefined) {
      const jornadas = await this.prisma.jornada.findMany({
        where,
        orderBy: { created_at: 'desc' },
        select,
      });
      const filtradas = jornadas.filter(
        (j) =>
          evaluarAdmisionJornada(j).admitida_por_asistencia ===
          query.admitida_por_asistencia
      );
      const data = filtradas.slice(skip, skip + limit).map((j) => this.mapear(j));
      return {
        data,
        meta: {
          total: filtradas.length,
          page,
          limit,
          totalPages: Math.ceil(filtradas.length / limit),
        },
      };
    }

    //Realizar la consulta a la base de datos con transacción para obtener el total y los registros paginados
    const [total, jornadas] = await Promise.all([
      this.prisma.jornada.count({ where }),
      this.prisma.jornada.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        select,
      }),
    ]);

    const data = jornadas.map((j) => this.mapear(j));

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Mapea una jornada del listado incluyendo su admisión por el motor de asistencia (JOR-M1).
   */
  private mapear(j: {
    id: string;
    nombre: string;
    descripcion: string | null;
    duracion: string;
    turno: string;
    modalidad: string;
    total_horas_semana: Prisma.Decimal;
    tolerancia_minutos: number;
    activo: boolean;
    horario_semanal: Prisma.JsonValue;
    _count: { empleados: number; jornada_areas: number };
    jornada_areas: Array<{ area: { id: string; nombre: string } }>;
  }) {
    const admision = evaluarAdmisionJornada(j);
    return {
      id: j.id,
      nombre: j.nombre,
      descripcion: j.descripcion,
      duracion: j.duracion,
      turno: j.turno,
      modalidad: j.modalidad,
      tolerancia_minutos: j.tolerancia_minutos,
      total_horas_semana: Number(j.total_horas_semana),
      activo: j.activo,
      total_empleados: j._count.empleados,
      total_areas: j._count.jornada_areas,
      areas: j.jornada_areas.map((ja) => ja.area),
      ...admision,
    };
  }

  /**
   * Obtiene la ficha completa. Un ID inexistente responde 404, sin crear otro caso de uso.
   */
  async obtenerPorId(id: string) {
    const elemento = await this.prisma.jornada.findUnique({
      where: { id, deleted_at: null },
      include: {
        jornada_areas: {
          include: { area: { select: { id: true, nombre: true } } },
        },
      },
    });
    if (!elemento)
      throw new NotFoundException('No se encontró el registro solicitado.');
    return {
      ...elemento,
      ...evaluarAdmisionJornada(elemento),
    };
  }
}
