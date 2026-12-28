//src/modules/jornada/use-cases/estadoJornada.useCase.ts
import {
  Controller,
  Post,
  Param,
  Body,
  Get,
  Query,
  UseGuards,
  UsePipes,
  ParseUUIDPipe,
  HttpCode,
  Put,
  Delete,
  HttpStatus,
  Patch,
} from '@nestjs/common';
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { Roles } from '@/common/decorators/roles.decorator';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
//Casos de uso
import { EstadoJornadaUseCase } from '../use-cases/jornadas/estadoJornada.useCase';
import { CrearJornadaUseCase } from '../use-cases/jornadas/crearJornada.useCase';
import { EditarJornadaUseCase } from '../use-cases/jornadas/editarJornada.useCase';
import { ListarJornadaUseCase } from '../use-cases/jornadas/listarJornada.useCase';
//DTOs y esquemas de validación
import type {
  CrearJornadaDto,
  ActualizarJornadaDto,
} from '@jyp/shared-contracts';
import {
  CrearJornadaSchema,
  ActualizarJornadaSchema,
} from '@jyp/shared-contracts';
import { ListarJornadasLocalQuerySchema } from '../schemas/listar-jornadas.schema';
import type { ListarJornadasLocalQueryDto } from '../schemas/listar-jornadas.schema';
import {
  ApiSwaggerJornadaController,
  ApiSwaggerCrearJornada,
  ApiSwaggerListarJornada,
  ApiSwaggerActualizarJornada,
  ApiSwaggerDesactivarJornada,
  ApiSwaggerReactivarJornada,
  ApiDetalleJornada,
} from '../decorators/jornada-swagger.decorator';
/**
 * Controlador para gestionar las jornadas laborales en el módulo de RRHH.
 * @requires - JWT Bearer token para autenticación.
 * @requires - Roles: ADMIN, RRHH para operaciones de escritura; CONTADOR para lectura.
 * @url /api/v1/rrhh/jornadas
 * Las URIS implementadas son:
 * - POST /api/v1/rrhh/jornadas: Permite crear una nueva jornada laboral.
 * - GET /api/v1/rrhh/jornadas: Permite listar las jornadas laborales con filtros y paginación.
 * - PUT /api/v1/rrhh/jornadas/:id: Permite actualizar los detalles de una jornada laboral existente.
 * - PATCH /api/v1/rrhh/jornadas/:id/desactivar: Permite desactivar una jornada laboral.
 * - PATCH /api/v1/rrhh/jornadas/:id/reactivar: Permite reactivar una jornada laboral previamente desactivada.
 */
@ApiSwaggerJornadaController()
@Controller('api/v1/rrhh/jornadas')
@UseGuards(JwtAccessGuard, RolesGuard)
export class JornadaController {
  constructor(
    private readonly estadoJornadaUseCase: EstadoJornadaUseCase,
    private readonly crearJornadaUseCase: CrearJornadaUseCase,
    private readonly editarJornadaUseCase: EditarJornadaUseCase,
    private readonly listarJornadaUseCase: ListarJornadaUseCase
  ) {}

  /**
   * Crear una nueva jornada laboral
   * Permite crear una nueva jornada laboral en el sistema. Se requiere que el usuario tenga el rol de "ADMIN" o "RRHH" para realizar esta acción.
   * @POST /api/v1/rrhh/jornadas
   * @roles ADMIN, RRHH
   * @param dto - Datos de la nueva jornada laboral a crear, validados mediante el esquema CrearJornadaSchema.
   * @DTO {
   *   nombre: string (3-100 carácteres),
   *   descripcion?: string (máx 255),
   *   duracion: 'TIEMPO_COMPLETO' | 'TIEMPO_PARCIAL',
   *   turno: 'MANANA' | 'TARDE' | 'NOCHE' | 'MIXTO' | 'ROTATIVO',
   *   modalidad: 'PRESENCIAL' | 'REMOTO' | 'HIBRIDO',
   *   tolerancia_minutos: number (0-60, default 5),
   *   areas_ids: string[] (Array de UUIDs de áreas donde aplicará el turno),
   *   horario_semanal: Array<{
   *     dia: 'LUNES' | 'MARTES' | 'MIERCOLES' | 'JUEVES' | 'VIERNES' | 'SABADO' | 'DOMINGO',
   *     laborable: boolean,
   *     modalidad: 'PRESENCIAL' | 'REMOTO',
   *     entrada?: string (HH:mm),
   *     inicio_descanso?: string (HH:mm),
   *     fin_descanso?: string (HH:mm),
   *     salida?: string (HH:mm),
   *     total_horas?: number
   *   }> (7 días obligatorios),
   *   patron_rotacion?: {
   *     tipo_ciclo: string (ej. "6x1", "5x2"),
   *     dias_trabajo: number,
   *     dias_descanso: number,
   *     frecuencia_cambio: 'SEMANAL' | 'QUINCENAL' | 'MENSUAL',
   *     turnos_base: string[] (ej. ["MANANA", "TARDE"])
   *   } (Obligatorio solo si turno == ROTATIVO),
   *   activo?: boolean (default true)
   * }
   * @returns La jornada laboral creada con sus detalles y áreas vinculadas.
   * @throws {BadRequestException, NotFoundException}
   */
  @ApiSwaggerCrearJornada()
  @Post()
  @Roles('ADMIN', 'RRHH')
  @UsePipes(new ZodValidationPipe(CrearJornadaSchema))
  async crearJornada(@Body() dto: CrearJornadaDto) {
    return await this.crearJornadaUseCase.execute(dto);
  }

  /**
   * Listar jornadas laborales
   * Permite obtener un listado de jornadas laborales con paginación y filtros por estado, modalidad, turno, duración, búsqueda o área aplicable.
   * @url /api/v1/rrhh/jornadas
   * @roles ADMIN, RRHH, CONTADOR
   * @Query {
   *   page?: number (default 1),
   *   limit?: number (default 10, max 100),
   *   search?: string (búsqueda por nombre o descripción),
   *   area_id?: string (UUID del área para filtrar turnos disponibles),
   *   turno?: 'MANANA' | 'TARDE' | 'NOCHE' | 'MIXTO' | 'ROTATIVO',
   *   modalidad?: 'PRESENCIAL' | 'REMOTO' | 'HIBRIDO',
   *   duracion?: 'TIEMPO_COMPLETO' | 'TIEMPO_PARCIAL',
   *   activo?: boolean (true/false)
   * }
   * @returns Un objeto con las jornadas laborales encontradas, conteo de empleados y metadatos de paginación.
   */
  @ApiSwaggerListarJornada()
  @Get()
  @Roles('ADMIN', 'RRHH', 'CONTADOR')
  @UsePipes(new ZodValidationPipe(ListarJornadasLocalQuerySchema))
  async listarJornadas(@Query() query: ListarJornadasLocalQueryDto) {
    return await this.listarJornadaUseCase.execute(query);
  }

  /**
   * Actualizar una jornada laboral
   * Permite actualizar los detalles de una jornada laboral existente. Se requiere que el usuario tenga el rol de "ADMIN" o "RRHH" para realizar esta acción.
   * @PUT /api/v1/rrhh/jornadas/:id
   * @roles ADMIN, RRHH
   * @param id - ID de la jornada laboral a actualizar (UUID).
   * @param dto - Datos actualizados de la jornada laboral, validados mediante el esquema ActualizarJornadaSchema.
   * @DTO {
   *   nombre?: string,
   *   descripcion?: string,
   *   duracion?: 'TIEMPO_COMPLETO' | 'TIEMPO_PARCIAL',
   *   turno?: 'MANANA' | 'TARDE' | 'NOCHE' | 'MIXTO' | 'ROTATIVO',
   *   modalidad?: 'PRESENCIAL' | 'REMOTO' | 'HIBRIDO',
   *   tolerancia_minutos?: number,
   *   areas_ids?: string[],
   *   horario_semanal?: Array<{
   *     dia: 'LUNES' | 'MARTES' | 'MIERCOLES' | 'JUEVES' | 'VIERNES' | 'SABADO' | 'DOMINGO',
   *     laborable: boolean,
   *     modalidad: 'PRESENCIAL' | 'REMOTO',
   *     entrada?: string,
   *     inicio_descanso?: string,
   *     fin_descanso?: string,
   *     salida?: string
   *   }>,
   *   patron_rotacion?: {
   *     tipo_ciclo: string,
   *     dias_trabajo: number,
   *     dias_descanso: number,
   *     frecuencia_cambio: 'SEMANAL' | 'QUINCENAL' | 'MENSUAL',
   *     turnos_base: string[]
   *   },
   *   activo?: boolean
   * }
   * @returns La jornada laboral actualizada con sus detalles.
   * @throws {NotFoundException, BadRequestException}
   */
  @ApiSwaggerActualizarJornada()
  @Put('/:id')
  @Roles('ADMIN', 'RRHH')
  @UsePipes(new ZodValidationPipe(ActualizarJornadaSchema, true))
  async actualizarJornada(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarJornadaDto
  ) {
    return await this.editarJornadaUseCase.execute(id, dto);
  }

  /**
   * Desactivar una jornada laboral
   * Permite desactivar una jornada laboral existente. Se requiere que el usuario tenga el rol de "ADMIN" o "RRHH" para realizar esta acción.
   * @DELETE /api/v1/rrhh/jornadas/:id/desactivar
   * @roles ADMIN, RRHH
   * @param id - ID de la jornada laboral a desactivar (UUID).
   * @returns La jornada laboral desactivada con sus detalles.
   * @throws {NotFoundException, BadRequestException}
   */
  @ApiSwaggerDesactivarJornada()
  @Delete('/:id/desactivar')
  @Roles('ADMIN', 'RRHH')
  @HttpCode(HttpStatus.OK)
  async desactivarJornada(@Param('id', ParseUUIDPipe) id: string) {
    return await this.estadoJornadaUseCase.desactivar(id);
  }

  /**
   * Reactivar una jornada laboral
   * Permite reactivar una jornada laboral desactivada. Se requiere que el usuario tenga el rol de "ADMIN" o "RRHH" para realizar esta acción.
   * @PATCH /api/v1/rrhh/jornadas/:id/reactivar
   * @roles ADMIN, RRHH
   * @param id - ID de la jornada laboral a reactivar (UUID).
   * @returns La jornada laboral reactivada con sus detalles.
   * @throws {NotFoundException}
   */
  @ApiSwaggerReactivarJornada()
  @Patch('/:id/reactivar')
  @Roles('ADMIN', 'RRHH')
  @HttpCode(HttpStatus.OK)
  async reactivarJornada(@Param('id', ParseUUIDPipe) id: string) {
    return await this.estadoJornadaUseCase.reactivar(id);
  }

  /**
   * Obtener jornada laboral por ID
   * Permite obtener los detalles de una jornada laboral específica mediante su ID. Se requiere que el usuario tenga el rol de "ADMIN" o "RRHH" para realizar esta acción.
   * @GET /api/v1/rrhh/jornadas/:id
   * @roles ADMIN, RRHH
   * @param id - ID de la jornada laboral a obtener (UUID).
   * @returns - La jornada laboral encontrada con sus detalles y áreas vinculadas.
   * @throws {NotFoundException} - Si no se encuentra una jornada laboral con el ID proporcionado.
   */
  @Get(':id')
  @Roles('ADMIN', 'RRHH')
  @ApiDetalleJornada()
  async obtenerPorId(@Param('id', ParseUUIDPipe) id: string) {
    return this.listarJornadaUseCase.obtenerPorId(id);
  }
}
