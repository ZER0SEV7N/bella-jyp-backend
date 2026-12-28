//src/modules/RRHH/organizacion/use-cases/derechohabiente/listarDerechohabientes.useCase.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { calcularAccionesDerechohabiente } from './helper/acciones-derechohabiente.helper';

/**
 * Caso de uso para listar los derechohabientes asociados a un empleado titular.
 * Este caso de uso permite obtener todos los derechohabientes activos y sus sustentos documentales,
 * filtrando por el ID del empleado titular y excluyendo aquellos que han sido eliminados.
 */
@Injectable()
export class ListarDerechohabientesUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Metodo principal para ejecutar el caso de uso de listado de derechohabientes.
   * @param empleadoId - ID del empleado titular cuyos derechohabientes se desean listar.
   * @param incluirInactivos - Si es `true`, incluye también los derechohabientes dados de baja (soft delete).
   * @returns - Una lista de derechohabientes asociados al empleado titular, incluyendo información de tipo de documento y sustentos documentales.
   */
  async listarPorEmpleado(empleadoId: string, incluirInactivos = false) {
    const titular = await this.prisma.empleados.findUnique({
      where: { id: empleadoId },
      select: { activo: true, deleted_at: true },
    });
    const titularActivo = titular
      ? Boolean(titular.activo) && !titular.deleted_at
      : false;
    const derechohabientes = await this.prisma.derechohabientes.findMany({
      where: {
        empleado_id: empleadoId,
        //Por defecto solo activos; con `incluir_inactivos` se conservan también los dados de baja.
        ...(incluirInactivos ? {} : { deleted_at: null }),
      },
      select: {
        id: true,
        empleado_id: true,
        nombres: true,
        apellidos: true,
        nro_documento: true,
        vinculo: true,
        fecha_nacimiento: true,
        tipo_documento: { select: { id: true, tipo_documento: true } },
        // DH-F3: se consulta solo para derivar `activo`; no se expone en la respuesta.
        deleted_at: true,
      },
      orderBy: { created_at: 'desc' },
    });

    // DH-F3: con `incluir_inactivos` el cliente distingue las bajas lógicas sin recibir `deleted_at`.
    return derechohabientes.map(({ deleted_at, ...derechohabiente }) => {
      const activo = deleted_at === null;
      return {
        ...derechohabiente,
        activo,
        acciones: calcularAccionesDerechohabiente({
          activo,
          titular_activo: titularActivo,
        }),
      };
    });
  }

  /**
   * Recupera la ficha completa al abrir un elemento de la tabla.
   */
  async obtenerPorId(id: string) {
    const elemento = await this.prisma.derechohabientes.findUnique({
      where: { id, deleted_at: null },
      include: {
        tipo_documento: true,
        documentos: { where: { deleted_at: null } },
      },
    });
    if (!elemento) throw new NotFoundException('Registro no encontrado.');
    const titular = await this.prisma.empleados.findUnique({
      where: { id: elemento.empleado_id },
      select: { activo: true, deleted_at: true },
    });
    const titularActivo = titular
      ? Boolean(titular.activo) && !titular.deleted_at
      : false;
    return {
      ...elemento,
      acciones: calcularAccionesDerechohabiente({
        activo: elemento.deleted_at === null && elemento.activo,
        titular_activo: titularActivo,
      }),
    };
  }
}
