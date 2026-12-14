//src/modules/asistencia/controller/asistencias.controller.ts
import {
  Controller,
  Post,
  HttpCode,
  HttpStatus,
  Body,
  UseGuards,
  Query,
  Get,
  Param,
  ParseUUIDPipe,
  Req,
  Res,
  BadRequestException,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import * as fs from 'node:fs';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import {
  ListarMarcacionesQuerySchema,
  marcarAsistenciaSchema,
} from '@jyp/shared-contracts';
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { Roles } from '@/common/decorators/roles.decorator';
import type {
  ListarMarcacionesQueryDto,
  MarcarAsistenciaDto,
} from '@jyp/shared-contracts';
import { CrearMarcacionManualUseCase } from '../use-cases/asistencias/crearMarcacionManual.useCase';
import { DescargarEvidenciaMarcacionUseCase } from '../use-cases/asistencias/descargarEvidenciaMarcacion.useCase';
import { ListarMarcacionesUseCase } from '../use-cases/asistencias/listarMarcaciones.useCase';
import { leerMarcacionMultipart } from '../helpers/marcacion-multipart.helper';
import type { SolicitudAutenticada } from '@/common/utils/actor-operacion.util';
import { actorSolicitud } from '@/common/utils/actor-operacion.util';
import {
  ApiSwaggerCrearMarcacion,
  ApiSwaggerDescargarEvidenciaMarcacion,
  ApiSwaggerGestionAsistenciaController,
  ApiSwaggerListarMarcaciones,
} from '../decorator/gestion-asistencia-swagger.decorator';

/**
 * Controlador para la gestión de marcaciones de asistencia.
 * Este controlador expone endpoints para crear marcaciones manuales, listar las marcaciones
 * existentes y descargar la evidencia adjunta a una marcación manual.
 * Se asegura de que solo usuarios autenticados y con los roles adecuados puedan acceder a estos endpoints.
 * @Url /api/v1/asistencia/marcacion
 * Las URIS implementadas son:
 * - POST /api/v1/asistencia/marcacion/web: Permite crear una marcación manual, con evidencia opcional.
 * - GET /api/v1/asistencia/marcacion: Permite listar las marcaciones de asistencia según los filtros proporcionados.
 * - GET /api/v1/asistencia/marcacion/:id/evidencia: Permite descargar o visualizar la evidencia (ASI-M8).
 */
@ApiSwaggerGestionAsistenciaController()
@Controller('api/v1/asistencia/marcacion')
@UseGuards(JwtAccessGuard, RolesGuard)
@Roles('ADMIN', 'RRHH', 'CONTADOR', 'ASISTENTE')
export class AsistenciaController {
  constructor(
    private readonly crearMarcacionManualUseCase: CrearMarcacionManualUseCase,
    private readonly listarMarcacionesUseCase: ListarMarcacionesUseCase,
    private readonly descargarEvidenciaMarcacionUseCase: DescargarEvidenciaMarcacionUseCase
  ) {}

  /**
   * Endpoint para crear una marcación manual de asistencia.
   * Acepta JSON (contrato de siempre) o `multipart/form-data` con una evidencia opcional
   * (`evidencia`: JPG, JPEG, PNG, WEBP o PDF de hasta 5 MB) junto a los campos de la marcación.
   * @Post /api/v1/asistencia/marcacion/web
   * @HttpCode 200 - OK
   * @Roles ADMIN, RRHH, CONTADOR, ASISTENTE - Solo usuarios con estos roles pueden acceder a este endpoint.
   * @param body {
   *  - nro_documento: string - Documento del colaborador.
   *  - fecha_hora: string - Instante con zona horaria (por ejemplo 2026-09-01T09:00:00-05:00).
   *  - motivo: string - Justificación de la marcación manual (5 a 1000 caracteres).
   *  - tipo_marcacion: 'ENTRADA' | 'SALIDA_ALMUERZO' | 'ENTRADA_ALMUERZO' | 'SALIDA'.
   * }
   * @returns Un objeto con la marcación creada, incluida la referencia de su evidencia.
   * @throws BadRequestException - Si el DTO o la evidencia son inválidos.
   * @throws ConflictException - Si ya existe la marcación o el período no es editable.
   */
  @Post('web')
  @ApiSwaggerCrearMarcacion()
  @HttpCode(HttpStatus.OK)
  async generarCierre(@Body() body: unknown, @Req() req: SolicitudAutenticada) {
    //Cabecera multipart: los campos llegan como texto y la evidencia se guarda en disco.
    if (req.isMultipart()) {
      const { dto, evidencia } = await leerMarcacionMultipart(req);
      return await this.crearMarcacionManualUseCase.execute(
        dto,
        actorSolicitud(req),
        evidencia
      );
    }

    //JSON: se conserva el contrato operativo anterior.
    if (
      body &&
      typeof body === 'object' &&
      Object.keys(body as object).length === 0
    )
      throw new BadRequestException(
        'La petición debe incluir los datos de la marcación como JSON o multipart/form-data.'
      );

    const dto = new ZodValidationPipe(marcarAsistenciaSchema).transform(
      body ?? {},
      { type: 'body' }
    ) as MarcarAsistenciaDto;
    return await this.crearMarcacionManualUseCase.execute(
      dto,
      actorSolicitud(req)
    );
  }

  /**
   * Endpoint para listar las marcaciones de asistencia según los filtros proporcionados.
   * @Get /api/v1/asistencia/marcacion
   * @HttpCode 200 - OK
   * @Roles ADMIN, RRHH, CONTADOR, ASISTENTE - Solo usuarios con estos roles pueden acceder a este endpoint.
   * @UsePipes ZodValidationPipe(ListarMarcacionesQuerySchema) - Valida los parámetros de consulta contra el esquema definido.
   * @param query {
   *  - empleado_id?: string - (Opcional) ID del empleado para filtrar las marcaciones.
   *  - fecha_inicio?: string - (Opcional) Fecha de inicio para filtrar las marcaciones (formato YYYY-MM-DD).
   *  - fecha_fin?: string - (Opcional) Fecha de fin para filtrar las marcaciones (formato YYYY-MM-DD).
   * }
   * @returns Un objeto con la lista de marcaciones que cumplen con los filtros proporcionados.
   * @throws BadRequestException - Si los parámetros de consulta son inválidos.
   */
  @Get()
  @ApiSwaggerListarMarcaciones()
  async listarMarcaciones(
    @Query(new ZodValidationPipe(ListarMarcacionesQuerySchema))
    query: ListarMarcacionesQueryDto
  ) {
    return await this.listarMarcacionesUseCase.execute(query);
  }

  /**
   * Endpoint para descargar o visualizar la evidencia adjunta a una marcación manual (ASI-M8).
   * Usa el mismo control de acceso por rol que el resto de la consulta de asistencia y valida
   * que la ruta almacenada pertenezca a `archivos/marcaciones` para impedir path traversal.
   * @Get /api/v1/asistencia/marcacion/:id/evidencia
   * @Roles ADMIN, RRHH, CONTADOR, ASISTENTE
   * @param id UUID de la marcación.
   * @returns El archivo de evidencia como stream, con su tipo de contenido.
   * @throws NotFoundException - Si la marcación no existe o no tiene evidencia adjunta.
   * @throws BadRequestException - Si la ruta almacenada es inválida o el archivo no existe en disco.
   */
  @Get(':id/evidencia')
  @ApiSwaggerDescargarEvidenciaMarcacion()
  @Roles('ADMIN', 'RRHH', 'CONTADOR', 'ASISTENTE')
  async descargarEvidencia(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: FastifyReply
  ) {
    const { rutaArchivo, nombreArchivo, tipoContenido } =
      await this.descargarEvidenciaMarcacionUseCase.execute(id);

    //Se muestra en el navegador (inline) con el nombre físico, que ya está libre de rutas.
    res.header(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(nombreArchivo)}`
    );
    res.type(tipoContenido).send(fs.createReadStream(rutaArchivo));
  }
}
