//src/modules/RRHH/contrato/use-cases/listarContrato.useCase.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { buscarEmpleadoIdsPorBusqueda } from '@/common/utils/busqueda-normalizada.util';
import type { ListarContratosLocalQueryDto } from '../schemas/listar-contratos.schema';
import dayjs from 'dayjs';
import { Prisma, estado_contrato_enum } from '@prisma/client';
import { calcularAccionesContrato } from '../helpers/acciones-contrato.helper';

//Definición de los posibles estados de alerta para el vencimiento de un contrato
type AlertaVencimiento = 'VENCIDO' | 'CRITICO' | 'PREVENTIVO' | 'REGULAR';

/**
 * Caso de uso para listar los contratos asociados a un empleado.
 * Este caso de uso permite obtener todos los contratos activos y sus detalles,
 * filtrando por el ID del empleado y otros parámetros opcionales como estado, área, días para vencimiento y si ha sido renovado.
 * Los contratos se ordenan de manera descendente por fecha de inicio, a menos que se especifique un filtro de vencimiento.
 */
@Injectable()
export class ListarContratoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta el caso de uso para listar contratos.
   * Utiliza los parámetros de consulta proporcionados para filtrar y paginar los resultados.
   * @param query - Parámetros de consulta que incluyen paginación, búsqueda por empleado, estado, área, días para vencimiento y si ha sido renovado.
   * @returns - Un objeto que contiene la lista de contratos y metadatos de paginación.
   * @throws NotFoundException si el empleado especificado no existe.
   */
  async execute(query: ListarContratosLocalQueryDto) {
    //Desestructurar los parámetros de consulta con valores predeterminados
    const {
      page = 1,
      limit = 10,
      search,
      empleado_id,
      estado,
      area_id,
      por_vencer_dias,
      empleado_activo,
      incluir_anulados,
      orden,
    } = query;
    const skip = (page - 1) * limit;

    //Validar la existencia del empleado si se proporciona un ID
    if (empleado_id) {
      const empleado = await this.prisma.empleados.findUnique({
        where: { id: empleado_id, deleted_at: null },
        select: { id: true },
      });
      if (!empleado)
        throw new NotFoundException('Empleado no encontrado o inactivo.');
    }

    //CON-M3: por defecto solo contratos vigentes en el historial; `incluir_anulados` suma los anulados.
    const where: Prisma.contratosWhereInput = incluir_anulados
      ? {
          OR: [
            { deleted_at: null },
            { estado: estado_contrato_enum.ANULADO },
          ],
        }
      : { deleted_at: null };

    if (empleado_id) where.empleado_id = empleado_id;
    if (estado) where.estado = estado as estado_contrato_enum;

    //Filtro de vencimiento próximo para contratos vigentes
    if (por_vencer_dias) {
      const hoy = dayjs().startOf('day').toDate();
      const fechaTope = dayjs()
        .add(por_vencer_dias, 'day')
        .endOf('day')
        .toDate();

      where.estado = estado_contrato_enum.VIGENTE;
      where.fecha_fin = {
        gte: hoy,
        lte: fechaTope,
      };
    }

    //Filtro anidado por colaborador / área
    const idsEmpleadosBusqueda = search?.trim()
      ? await buscarEmpleadoIdsPorBusqueda(this.prisma, search)
      : null;
    //CON-F7: buscar o filtrar por área ya no oculta a los colaboradores cesados;
    //`empleado_activo` permite pedir explícitamente solo activos o solo inactivos.
    if (area_id || idsEmpleadosBusqueda || empleado_activo !== undefined) {
      where.empleados = {
        deleted_at: null,
        ...(empleado_activo !== undefined && { activo: empleado_activo }),
        ...(area_id && { area_id }),
        ...(idsEmpleadosBusqueda && { id: { in: idsEmpleadosBusqueda } }),
      };
    }

    //CON-M2: orden configurable por fecha de creación o de inicio; el vencimiento tiene prioridad.
    const orderBy: Prisma.contratosOrderByWithRelationInput = por_vencer_dias
      ? { fecha_fin: 'asc' }
      : orden === 'created_at_desc'
        ? { created_at: 'desc' }
        : orden === 'created_at_asc'
          ? { created_at: 'asc' }
          : orden === 'fecha_inicio_asc'
            ? { fecha_inicio: 'asc' }
            : { fecha_inicio: 'desc' };

    //Realizar la consulta de contratos y el conteo total en paralelo para optimizar el rendimiento
    const [total, contratos] = await Promise.all([
      this.prisma.contratos.count({ where }),
      this.prisma.contratos.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          empleados: {
            select: {
              id: true,
              nombre: true,
              apellido: true,
              nro_documento: true,
              activo: true,
              area: { select: { id: true, nombre: true } },
              cargo: { select: { id: true, nombre: true } },
            },
          },
        },
      }),
    ]);

    //Calcular los días restantes y el estado de alerta para cada contrato, y preparar la respuesta final
    const hoy = dayjs();
    const data = contratos.map((c) => {
      const diasRestantes = c.fecha_fin
        ? dayjs(c.fecha_fin).diff(hoy, 'day')
        : null;
      const alertaVencimiento =
        diasRestantes !== null
          ? this.calcularAlertaVencimiento(diasRestantes)
          : null;

      //Construir el objeto de contrato con los campos requeridos para la respuesta
      return {
        id: c.id,
        empleado_id: c.empleado_id,
        colaborador:
          `${c.empleados?.nombre ?? ''} ${c.empleados?.apellido ?? ''}`.trim(),
        nro_documento: c.empleados?.nro_documento ?? '',
        area: c.empleados?.area?.nombre ?? 'Sin Área',
        cargo: c.empleados?.cargo?.nombre ?? 'Sin Cargo',
        estado: c.estado,
        tipo_modalidad: c.tipo_modalidad ?? 'No especificado',
        fecha_inicio: c.fecha_inicio,
        fecha_fin: c.fecha_fin,
        dias_restantes: diasRestantes,
        alerta_vencimiento: alertaVencimiento,
        contrato_origen_id: c.contrato_origen_id,
        es_prorroga: Boolean(c.contrato_origen_id),
        tiene_archivo: Boolean(c.url),
        archivo_nombre: this.nombreArchivo(c.url),
        archivo_subido_at: c.archivo_subido_at ?? null,
        created_at: c.created_at,
        //COM-M4: acciones permitidas según estado, archivo y situación del empleado.
        acciones: calcularAccionesContrato({
          estado: c.estado,
          url: c.url,
          fecha_fin: c.fecha_fin,
          deleted_at: c.deleted_at,
          empleado_activo: c.empleados?.activo ?? null,
        }),
      };
    });

    //Devolver la respuesta con los datos y metadatos de paginación
    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Obtiene el nombre de archivo visible del PDF del contrato a partir de su URL almacenada (CON-M2).
   * @param url - Ruta o URL almacenada en `contratos.url`.
   * @returns El nombre del archivo o `null` si el contrato no tiene PDF.
   */
  private nombreArchivo(url: string | null | undefined): string | null {
    if (!url) return null;
    const nombre = url.split(/[\\/]/).pop();
    return nombre || null;
  }

  /**
   * Funcion privada para calcular el estado de alerta de vencimiento de un contrato basado en los días restantes.
   * @param dias - Los días restantes hasta la fecha de fin del contrato.
   * @returns - Un string que representa el estado de alerta: 'VENCIDO', 'CRITICO', 'PREVENTIVO' o 'REGULAR'.
   * - 'VENCIDO' si los días restantes son negativos.
   * - 'CRITICO' si los días restantes son 15 o menos.
   * - 'PREVENTIVO' si los días restantes son entre 16 y 30.
   * - 'REGULAR' si los días restantes son más de 30.
   */
  private calcularAlertaVencimiento(dias: number): AlertaVencimiento {
    if (dias < 0) return 'VENCIDO';
    if (dias <= 15) return 'CRITICO';
    if (dias <= 30) return 'PREVENTIVO';
    return 'REGULAR';
  }

  /**
   * Obtiene un contrato específico por su ID, incluyendo información del empleado y las prórrogas asociadas.
   * @param id - El ID del contrato a obtener.
   * @returns - Un objeto que contiene los detalles del contrato, el empleado asociado y las prórrogas.
   * @throws NotFoundException si el contrato no existe o ha sido eliminado.
   */
  async obtenerPorId(id: string) {
    const contrato = await this.prisma.contratos.findUnique({
      where: { id, deleted_at: null },
      include: {
        empleados: {
          select: { id: true, nombre: true, apellido: true, activo: true },
        },
        prorrogas: { where: { deleted_at: null } },
      },
    });
    if (!contrato) throw new NotFoundException('Contrato no encontrado.');
    return {
      ...contrato,
      archivo_nombre: this.nombreArchivo(contrato.url),
      acciones: calcularAccionesContrato({
        estado: contrato.estado,
        url: contrato.url,
        fecha_fin: contrato.fecha_fin,
        deleted_at: contrato.deleted_at,
        empleado_activo: contrato.empleados?.activo ?? null,
      }),
    };
  }
}
