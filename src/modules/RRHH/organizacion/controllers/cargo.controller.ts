//src/modules/RRHH/controller/cargo.controller.ts
//Controlador para manejar las operaciones relacionadas con los cargos en el módulo de RRHH
import { Controller, Post, Body, HttpCode, HttpStatus, Put, Param, Patch, Delete, UseGuards, UsePipes, ParseUUIDPipe, Get, Query} from '@nestjs/common';
//casos de uso
import { CrearCargoUseCase } from '../use-cases/cargos/crearCargo.useCase';
import { EditarCargoUseCase } from '../use-cases/cargos/editarCargo.useCase';
import { EstadoCargoUseCase } from '../use-cases/cargos/estadoCargo.useCase';
import { ListarCargosUseCase } from '../use-cases/cargos/listarCargos.useCase';
//Importar guardias de autenticación y autorización
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { Roles } from '@/common/decorators/roles.decorator';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
//Importar esquemas y DTOs para validación y tipado
import { CrearCargoSchema, ActualizarCargoSchema, ListarCargosQuerySchema } from '@jyp/shared-contracts';
import type {CrearCargoDto, ActualizarCargoDto, ListarCargosQueryDto} from '@jyp/shared-contracts';
//Importar decoradores de Swagger para documentación de la API
import { ApiSwaggerCargosController, ApiSwaggerCrearCargo, ApiSwaggerActualizarCargo, ApiSwaggerDesactivarCargo, ApiSwaggerReactivarCargo, ApiSwaggerListarCargos, ApiDetalleCargo } from '../decorators/cargo-swagger.decorator';

/**
 * Controlador para gestionar los cargos en el módulo de RRHH.
 * Los endpoints expuestos permiten crear, actualizar, desactivar/reactivar y listar cargos, así como obtener detalles de un cargo específico.
 * Se aplican validaciones de seguridad y autorización mediante JWT y roles, asegurando que solo usuarios con los permisos adecuados puedan realizar estas operaciones.
 * Además, se utilizan esquemas de validación para garantizar la integridad de los datos recibidos en las solicitudes.
 * Los endpoints dispuestos son:
 * - POST /api/v1/rrhh/cargo/crear: Crear un nuevo cargo.
 * - PUT /api/v1/rrhh/cargo/:id: Actualizar un cargo existente.
 * - PATCH /api/v1/rrhh/cargo/:id/reactivar: Reactivar un cargo desactivado.
 * - DELETE /api/v1/rrhh/cargo/:id/desactivar: Desactivar un cargo (soft delete).
 * - GET /api/v1/rrhh/cargo: Listar cargos con soporte para paginación y filtros.
 * - GET /api/v1/rrhh/cargo/:id: Obtener detalles de un cargo por su ID.
 * @requires - JWT Bearer token para autenticación.
 * @requires - Roles: ADMIN, RRHH para autorización.
 */
@ApiSwaggerCargosController()
@Controller('api/v1/rrhh/cargo')
@UseGuards(JwtAccessGuard, RolesGuard)
export class CargoController {
  constructor(
    private readonly crearCargoUseCase: CrearCargoUseCase,
    private readonly editarCargoUseCase: EditarCargoUseCase,
    private readonly estadoCargoUseCase: EstadoCargoUseCase,
    private readonly listarCargosUseCase: ListarCargosUseCase
  ) {}

  /**
   * Crear un nuevo cargo
   * Solamente los usuarios con rol de "ADMIN" o "RRHH" pueden crear un nuevo cargo.
   * @POST /api/v1/rrhh/cargo/crear
   * @DTO : {
   *    "id_area": string (UUID válido),
   *    "nombre": string (2-100 carácteres),
   *    "descripcion"?: string | null (máx 255 carácteres),
   *    "sueldo_minimo"?: number (mínimo referencial/base, default 1130.00),
   *    "sueldo_maximo"?: number | null (tope de banda salarial)
   * }
   * @returns: 201 Created - El cargo ha sido creado exitosamente.
   *           400 Bad Request - Datos inválidos o banda salarial inconsistente.
   *           404 Not Found - El área especificada no existe o está inactiva.
   *           409 Conflict - Ya existe un cargo con el mismo nombre en el área.
   */
  @ApiSwaggerCrearCargo()
  @Post('crear')
  @UsePipes(new ZodValidationPipe(CrearCargoSchema))
  @Roles('ADMIN', 'RRHH')
  async crear(@Body() payload: CrearCargoDto) {
    return await this.crearCargoUseCase.execute(payload);
  }

  /**
   * Editar un cargo existente
   * Solamente los usuarios con rol de "ADMIN" o "RRHH" pueden editar un cargo existente.
   * @PUT /api/v1/rrhh/cargo/:id
   * @param id - string (UUID)
   * @DTO : {
   *    "id_area"?: string (UUID válido),
   *    "nombre"?: string (2-100 carácteres),
   *    "descripcion"?: string | null,
   *    "sueldo_minimo"?: number | null,
   *    "sueldo_maximo"?: number | null
   * }
   * @returns: 200 OK - El cargo ha sido actualizado exitosamente.
   *           404 Not Found - El cargo con el ID proporcionado no existe o fue eliminado.
   *           400 Bad Request - Datos inválidos o banda salarial inconsistente.
   *           409 Conflict - Ya existe un cargo con el mismo nombre en el área destino.
   */
  @ApiSwaggerActualizarCargo()
  @Put(':id')
  @UsePipes(new ZodValidationPipe(ActualizarCargoSchema, true))
  @Roles('ADMIN', 'RRHH')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() payload: ActualizarCargoDto) {
    return await this.editarCargoUseCase.execute(id, payload);
  }

  /**
   * Eliminar un cargo (SOFT DELETE)
   * Solamente los usuarios con rol de "ADMIN" o "RRHH" pueden eliminar un cargo.
   * @DELETE /api/v1/rrhh/cargo/@param /desactivar
   * @param id string - uuid
   */
  @ApiSwaggerDesactivarCargo()
  @Delete(':id/desactive')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'RRHH')
  async eliminar(@Param('id', ParseUUIDPipe) id: string) {
    return await this.estadoCargoUseCase.desactivar(id);
  }

  /**
   * Reactivar un cargo que se encuentra desactivado
   * Solamente los usuarios con rol de "ADMIN" o "RRHH" pueden reactivar un cargo desactivado.
   * Valida que el área a la que pertenece se encuentre activa.
   * @PATCH /api/v1/rrhh/cargo/:id/reactivar
   * @param id - string (UUID)
   */
  @ApiSwaggerReactivarCargo()
  @Patch(':id/reactivar')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'RRHH')
  async reactive(@Param('id', ParseUUIDPipe) id: string) {
    return await this.estadoCargoUseCase.reactivar(id);
  }

  /**
   * Listar cargos con paginación y filtros
   * Permite listar cargos con soporte de búsqueda global y filtros por área o estado.
   * @GET /api/v1/rrhh/cargo
   * @Query queryParams : ListarCargosQueryDto {
   *    "page"?: number (default 1),
   *    "limit"?: number (default 10, max 100),
   *    "search"?: string (búsqueda por nombre o descripción),
   *    "id_area"?: string (UUID del área),
   *    "activo"?: boolean
   * }
   * @returns Un objeto con los cargos encontrados, su área, bandas salariales y metadatos de paginación.
   */
  @ApiSwaggerListarCargos()
  @Get()
  @Roles('ADMIN', 'RRHH')
  @UsePipes(new ZodValidationPipe(ListarCargosQuerySchema))
  async listarCargos(@Query() queryParams: ListarCargosQueryDto) {
    return await this.listarCargosUseCase.listar(queryParams);
  }

  /**
   * Obtener detalles de un cargo por su ID
   * Permite obtener información detallada de un cargo específico, incluyendo su área y cantidad de empleados activos asociados.
   * @GET /api/v1/rrhh/cargo/:id
   * @param id - string (UUID)
   * @returns Un objeto con los detalles del cargo, su área y metadatos asociados.
   *          404 Not Found - El cargo con el ID proporcionado no existe o fue eliminado.
   * 
   */
  @Get(':id')
  @Roles('ADMIN', 'RRHH')
  @ApiDetalleCargo()
  async obtenerPorId(@Param('id', ParseUUIDPipe) id: string) {
    return this.listarCargosUseCase.obtenerPorId(id);
  }
}
