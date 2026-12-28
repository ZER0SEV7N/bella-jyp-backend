//src/modules/core/audit/controller/audit.controller.ts
//Controlador de consulta de la auditoría: logs, historial, actividad y línea de tiempo.
import {
  Controller,
  Get,
  Query,
  UseGuards,
  Req,
  UsePipes,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { Roles } from '@/common/decorators/roles.decorator';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { ObtenerLogsUseCase } from '../use-cases/obtenerLogs.useCase';
import { ObtenerHistorialUseCase } from '../use-cases/obtenerHistorial.useCase';
import type { FastifyRequest } from 'fastify';
import { ListarActividadUseCase } from '../use-cases/listarActividad.useCase';
import { ObtenerActividadPorIdUseCase } from '../use-cases/obtenerActividadPorId.useCase';
import { ListarLineaTiempoAfectadoUseCase } from '../use-cases/listarLineaTiempoAfectado.useCase';
import {
  ObtenerAuditQuerySchema,
  ActividadAuditoriaQuerySchema,
  ActividadIdParamsSchema,
  AfectadoParamsSchema,
} from '@jyp/shared-contracts';
import type {
  ObtenerAuditQueryDto,
  ActividadAuditoriaQueryDto,
  ActividadIdParamsDto,
  AfectadoParamsDto,
} from '@jyp/shared-contracts';
import {
  LineaTiempoAfectadoFiltrosQuerySchema,
  type LineaTiempoAfectadoFiltrosQueryDto,
} from '../schemas/linea-tiempo-afectado.schema';
import {
  ApiSwaggerAuditoriaController,
  ApiSwaggerListarAuditoria,
  ApiSwaggerObtenerAuditoriaPorId,
  ApiSwaggerObtenerHistorialRegistro,
  ApiSwaggerListarActividad,
  ApiSwaggerObtenerActividadPorId,
  ApiSwaggerLineaTiempoAfectado,
} from '../decorators/audit-swagger.decorator';

/**
 * Controlador de consulta de la auditoría.
 * Proporciona endpoints para listar logs, ver un registro, su historial y la actividad en lenguaje
 * de negocio. La escritura es interna: la hacen los casos de uso del backend, nunca el cliente
 * (AUD-F6), para que la bitácora siga siendo evidencia.
 * Requiere autenticación mediante JWT y autorización basada en roles.
 * Los roles permitidos son: ADMIN, CONTADOR, ASISTENTE, RRHH.
 * @Uri /api/v1/core/audit
 * @roles ADMIN, CONTADOR, ASISTENTE, RRHH
 */
@ApiSwaggerAuditoriaController()
@Controller('api/v1/core/audit')
@UseGuards(JwtAccessGuard, RolesGuard)
export class AuditController {
  constructor(
    private readonly obtenerLogsUseCase: ObtenerLogsUseCase,
    private readonly obtenerHistorialUseCase: ObtenerHistorialUseCase,
    private readonly listarActividadUseCase: ListarActividadUseCase,
    private readonly obtenerActividadPorIdUseCase: ObtenerActividadPorIdUseCase,
    private readonly listarLineaTiempoAfectadoUseCase: ListarLineaTiempoAfectadoUseCase
  ) {}

  /**
   * Obtiene los logs de auditoría con filtros y paginación.
   * Requiere que el usuario tenga el rol de 'ADMIN', 'CONTADOR'.
   * @summary Listar logs de auditoría
   * GET /api/v1/core/audit/logs
   * @param query: Parámetros de consulta para filtrar los logs de auditoría.
   * @query page: Número de página (opcional, por defecto 1).
   * @query limit: Número de registros por página (opcional, por defecto 50, máximo 100).
   * @query tabla_afectada: Filtrar por tabla afectada (opcional).
   * @query accion: Filtrar por acción (opcional).
   * @query usuario_id: Filtrar por ID de usuario (opcional).
   * @query registro_id: Filtrar por ID de registro (opcional).
   * @returns: Un objeto con los logs de auditoría y la información de paginación.
   */
  @ApiSwaggerListarAuditoria()
  @Get('logs')
  @Roles('ADMIN', 'RRHH', 'CONTADOR')
  @UsePipes(new ZodValidationPipe(ObtenerAuditQuerySchema))
  async obtenerLogs(
    @Query() queryParams: ObtenerAuditQueryDto,
    @Req() req: FastifyRequest & { user: { id: string; rol: string } }
  ) {
    return await this.obtenerLogsUseCase.execute(queryParams, req.user);
  }

  /**
   * Obtiene un log de auditoría por su ID.
   * Requiere que el usuario tenga el rol de 'ADMIN' o 'CONTADOR'.
   * @summary Obtener log de auditoría por ID
   * @GET /api/v1/core/audit/logs/:id
   * @param id - El ID del log de auditoría a obtener.
   * @param req - La solicitud HTTP.
   * @returns El log de auditoría correspondiente al ID proporcionado.
   */
  @Get('logs/:id')
  @Roles('ADMIN', 'RRHH', 'CONTADOR')
  @ApiSwaggerObtenerAuditoriaPorId()
  async obtenerPorId(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: FastifyRequest & { user: { id: string; rol: string } }
  ) {
    return this.obtenerLogsUseCase.obtenerPorId(id, req.user);
  }

  /**
   * Obtiene el historial de auditoría de un registro específico.
   * Requiere que el usuario tenga el rol de 'ADMIN', 'RRHH' o 'CONTADOR'.
   * @summary Obtener historial de auditoría de un registro
   * @description Obtiene el historial de auditoría de un registro específico, incluyendo los cambios realizados en sus campos.
   * @GET /api/v1/core/audit/historial/:tabla/:registroId
   * @param tabla - Nombre de la tabla afectada.
   * @param registroId - ID del registro afectado.
   * @param req - La solicitud HTTP.
   * @param page - Número de página para la paginación (opcional, por defecto 1).
   * @param limit - Cantidad de registros por página para la paginación (opcional, por defecto 20).
   * @returns Un objeto con el historial de auditoría del registro, incluyendo los cambios realizados en sus campos.
   */
  @ApiSwaggerObtenerHistorialRegistro()
  @Get('historial/:tabla/:registroId')
  @Roles('ADMIN', 'RRHH', 'CONTADOR')
  async obtenerHistorialRegistro(
    @Param('tabla') tabla: string,
    @Param('registroId', ParseUUIDPipe) registroId: string,
    @Req() req: FastifyRequest & { user: { id: string; rol: string } },
    @Query('page') page = '1',
    @Query('limit') limit = '20'
  ) {
    return this.obtenerHistorialUseCase.obtenerHistorialRegistro(
      tabla,
      registroId,
      req.user,
      Math.max(1, Number(page) || 1),
      Math.min(100, Math.max(1, Number(limit) || 20))
    );
  }

  /**
   * `GET /api/v1/core/audit/actividad`
   *
   * Lista la actividad auditada en lenguaje de negocio: qué pasó, quién lo hizo, a quién afectó,
   * un resumen y los campos modificados. Acepta los filtros de `/logs` más `afectado_tipo`,
   * `afectado_id`, `desde` y `hasta`.
   *
   * @param query - Filtros y paginación validados con Zod.
   * @param req - Solicitud con el usuario autenticado.
   * @returns La página de actividad y sus metadatos.
   */
  @ApiSwaggerListarActividad()
  @Get('actividad')
  @Roles('ADMIN', 'RRHH', 'CONTADOR')
  async listarActividad(
    @Query(new ZodValidationPipe(ActividadAuditoriaQuerySchema))
    query: ActividadAuditoriaQueryDto,
    @Req() req: FastifyRequest & { user: { id: string; rol: string } }
  ) {
    return this.listarActividadUseCase.execute(query, req.user);
  }

  /**
   * `GET /api/v1/core/audit/actividad/:id`
   *
   * Devuelve una fila de actividad con sus cambios: IDs reemplazados por nombres, enums con
   * etiqueta, fechas normalizadas y listas (como el horario) comparadas por elemento.
   *
   * @param params - Parámetros de ruta validados con Zod.
   * @param req - Solicitud con el usuario autenticado.
   * @returns El detalle de la actividad.
   */
  @ApiSwaggerObtenerActividadPorId()
  @Get('actividad/:id')
  @Roles('ADMIN', 'RRHH', 'CONTADOR')
  async obtenerActividadPorId(
    @Param(new ZodValidationPipe(ActividadIdParamsSchema, false, true))
    params: ActividadIdParamsDto,
    @Req() req: FastifyRequest & { user: { id: string; rol: string } }
  ) {
    return this.obtenerActividadPorIdUseCase.execute(params.id, req.user);
  }

  /**
   * `GET /api/v1/core/audit/afectados/:tipo/:id`
   *
   * Línea de tiempo paginada de un empleado, área, cargo o jornada, con el mismo formato de fila
   * que `/actividad`.
   *
   * @param params - Tipo e ID del afectado, validados con Zod.
   * @param query - Paginación, rango de fechas y filtros de módulo, marcaciones y acción.
   * @param req - Solicitud con el usuario autenticado.
   * @returns La página de actividad y sus metadatos.
   */
  @ApiSwaggerLineaTiempoAfectado()
  @Get('afectados/:tipo/:id')
  @Roles('ADMIN', 'RRHH', 'CONTADOR')
  async listarLineaTiempoAfectado(
    @Param(new ZodValidationPipe(AfectadoParamsSchema, false, true))
    params: AfectadoParamsDto,
    @Query(new ZodValidationPipe(LineaTiempoAfectadoFiltrosQuerySchema))
    query: LineaTiempoAfectadoFiltrosQueryDto,
    @Req() req: FastifyRequest & { user: { id: string; rol: string } }
  ) {
    return this.listarLineaTiempoAfectadoUseCase.execute(
      params,
      query,
      req.user
    );
  }
}
