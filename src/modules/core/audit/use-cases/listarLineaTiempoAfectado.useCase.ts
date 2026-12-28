//src/modules/core/audit/use-cases/listarLineaTiempoAfectado.useCase.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import type {
  AfectadoParamsDto,
  ListaActividadAuditoria,
} from '@jyp/shared-contracts';
import { consultarActividadAuditoria } from '../helpers/consultar-actividad-auditoria.helper';
import {
  construirFiltroBase,
  type UsuarioSolicitanteAuditoria,
} from '../helpers/construir-filtro-base-auditoria.helper';
import { resolverTablasLineaTiempo } from '../helpers/tablas-linea-tiempo.helper';
import { resolverFiltroAccionAuditoria } from '../helpers/filtrar-accion-auditoria.helper';
import type { LineaTiempoAfectadoFiltrosQueryDto } from '../schemas/linea-tiempo-afectado.schema';

/** Línea de tiempo de cambios de un empleado, área, cargo o jornada (AUD-M2, AUD-M4). */
@Injectable()
export class ListarLineaTiempoAfectadoUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Devuelve la actividad de un afectado, de la más reciente a la más antigua, con el mismo
   * formato de fila que `/actividad`. Permite filtrar por módulo agrupado, excluir marcaciones
   * y filtrar por acción de negocio o técnica respetando las tablas visibles del rol.
   *
   * @param params - Tipo e ID del afectado.
   * @param query - Paginación, rango de fechas y filtros opcionales de AUD-M4.
   * @param usuario - Usuario autenticado; su rol limita las tablas visibles.
   * @returns La página de actividad y sus metadatos.
   * @throws {ForbiddenException} Si el rol no puede consultar la auditoría o la tabla pedida.
   */
  async execute(
    params: AfectadoParamsDto,
    query: LineaTiempoAfectadoFiltrosQueryDto,
    usuario: UsuarioSolicitanteAuditoria
  ): Promise<ListaActividadAuditoria> {
    const {
      page,
      limit,
      desde,
      hasta,
      modulo,
      excluir_marcaciones,
      accion,
    } = query;
    const tablas = resolverTablasLineaTiempo(modulo, excluir_marcaciones);
    const filtroAccion = resolverFiltroAccionAuditoria(accion);
    const where = construirFiltroBase(
      usuario,
      {
        afectado_tipo: params.tipo,
        afectado_id: params.id,
        desde,
        hasta,
        ...(tablas !== undefined ? { tablas_afectadas: tablas } : {}),
        ...(filtroAccion.accionTecnica
          ? { accion: filtroAccion.accionTecnica }
          : {}),
      },
      { diasEnHoraLima: true }
    );
    return consultarActividadAuditoria(
      this.prisma,
      where,
      page,
      limit,
      filtroAccion.predicado
    );
  }
}
