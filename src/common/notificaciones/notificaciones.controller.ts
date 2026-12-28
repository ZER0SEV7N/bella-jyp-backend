//src/common/notificaciones/notificaciones.controller.ts
import { NotificacionSchema } from '@jyp/shared-contracts';
import { Body, Controller, Get, HttpCode, Patch, Req, UseGuards } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { SchemaObject } from '@nestjs/swagger';
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import {
  ApiOperacionDocumentada,
  esquemaContrato,
} from '@/common/decorators/api-contrato.decorator';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { NotificacionesService } from './notificaciones.service';
import {
  MarcarNotificacionesLeidasSchema,
  type MarcarNotificacionesLeidasDto,
} from './schemas/marcar-notificaciones-leidas.schema';

/**
 * Controlador de notificaciones que expone un endpoint para listar el historial de alertas del rol autenticado.
 * Este controlador utiliza el servicio NotificacionesService para recuperar las alertas almacenadas en Redis y filtrarlas según el rol del usuario.
 */
@Controller('api/v1/notificaciones')
@UseGuards(JwtAccessGuard)
@ApiTags('Notificaciones')
@ApiBearerAuth('JWT-auth')
export class NotificacionesController {
  constructor(private readonly notificaciones: NotificacionesService) {}

  /**
   * Endpoint GET para listar el historial de alertas del rol autenticado.
   * Recupera hasta 50 alertas de los últimos 90 días para el rol del usuario autenticado.
   * @param req - Requiere del Fastify
   * @returns - Un arreglo de objetos Notificacion que representan las alertas recientes para el rol especificado.
   */
  @Get()
  @ApiOperacionDocumentada({
    summary: 'Historial de alertas del rol autenticado',
    description:
      'Recupera desde Redis hasta 50 alertas emitidas en los últimos 90 días para el rol del usuario autenticado. Cada alerta incluye `leida` según la marca de última lectura del usuario (`PATCH /notificaciones/leidas`).',
    roles: [],
    respuesta: {
      type: 'array',
      items: {
        ...esquemaContrato(NotificacionSchema),
        properties: {
          ...((esquemaContrato(NotificacionSchema) as SchemaObject).properties ?? {}),
          leida: { type: 'boolean' },
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Token ausente, vencido o inválido.',
  })
  listar(@Req() req: FastifyRequest & { user: { rol: string; id: string } }) {
    return this.notificaciones.listar(req.user.rol, req.user.id);
  }

  /**
   * Endpoint PATCH para marcar como leídas todas las notificaciones hasta una fecha (COM-M6).
   * La marca se guarda por usuario en Redis, por lo que se comparte entre dispositivos.
   * @param req - Solicitud autenticada con rol e ID del usuario.
   * @param dto - Fecha ISO límite opcional (`hasta`); si no se envía se marca hasta ahora.
   * @returns - Límite de lectura guardado y cantidad de notificaciones del rol marcadas.
   */
  @Patch('leidas')
  @HttpCode(200)
  @ApiOperacionDocumentada({
    summary: 'Marcar notificaciones como leídas',
    description:
      'Guarda por usuario la fecha límite de última lectura (`hasta` ISO opcional; por defecto la fecha actual) y devuelve `leida_hasta` y `marcadas`. El historial del rol marca `leida: true` en las alertas emitidas hasta esa fecha.',
    roles: [],
    respuesta: {
      type: 'object',
      properties: {
        leida_hasta: { type: 'string', format: 'date-time' },
        marcadas: { type: 'integer' },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Token ausente, vencido o inválido.',
  })
  marcarLeidas(
    @Req() req: FastifyRequest & { user: { rol: string; id: string } },
    @Body(new ZodValidationPipe(MarcarNotificacionesLeidasSchema))
    dto: MarcarNotificacionesLeidasDto
  ) {
    return this.notificaciones.marcarLeidas(
      req.user.id,
      dto.hasta ?? null,
      req.user.rol
    );
  }
}
