//src/modules/nomina/planillas/controller/desembolsos-planilla.controller.ts
import { Roles } from '@/common/decorators/roles.decorator';
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import type { SolicitudAutenticada } from '@/common/utils/actor-operacion.util';
import { actorSolicitud } from '@/common/utils/actor-operacion.util';
import type { RegistrarDesembolsoDto } from '@jyp/shared-contracts';
import { RegistrarDesembolsoSchema } from '@jyp/shared-contracts';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiSwaggerPlanillasController, ApiSwaggerListarAdelantosPendientesDesembolso, ApiSwaggerRegistrarDesembolso, ApiSwaggerAnularDesembolso } from '../decorators/planillas-swagger.decorator';
import { RegistrarDesembolsoUseCase } from '../use-case/desembolso/registrarDesembolso.useCase';
import { ListarAdelantosPendientesDesembolsoUseCase } from '../use-case/desembolso/listarAdelantosPendientesDesembolso.useCase';
import { AnularDesembolsoUseCase } from '../use-case/desembolso/anularDesembolso.useCase';
import { AnularDesembolsoSchema, type AnularDesembolsoDto } from '../schemas/anular-desembolso.schema';
import {
    ListarDesembolsosQuerySchema,
    type ListarDesembolsosQueryDto,
} from '../schemas/listar-desembolsos.schema';

/**
 * Controlador para manejar las operaciones de desembolso de planillas.
 * Este controlador expone un endpoint para registrar los desembolsos de planilla.
 * Se aplican guardias de autenticación y autorización para asegurar que solo usuarios con roles específicos puedan acceder a este recurso.
 * La validación de los datos de entrada se realiza mediante un esquema Zod.
 */
@ApiSwaggerPlanillasController()
@Controller('api/v1/nomina/planillas/desembolsos')
@UseGuards(JwtAccessGuard, RolesGuard)
@Roles('ADMIN', 'CONTADOR', 'ASISTENTE')
export class DesembolsosPlanillaController {
    constructor(
        private readonly registrarDesembolso: RegistrarDesembolsoUseCase,
        private readonly listarAdelantosPendientes: ListarAdelantosPendientesDesembolsoUseCase,
        private readonly anularDesembolso: AnularDesembolsoUseCase
    ) {}

    /**
     * Endpoint para listar adelantos pendientes de desembolso y entregas registradas (PLA-F9/PLA-M12).
     * @param query - Filtros estado (`POR_PAGAR` | `ENTREGADO`), periodo_descuento, search y paginación.
     * @returns Página de adelantos con trazabilidad de entrega y anulación.
     */
    @Get()
    @ApiSwaggerListarAdelantosPendientesDesembolso()
    @Roles('CONTADOR')
    listarPendientes(
        @Query(new ZodValidationPipe(ListarDesembolsosQuerySchema))
        query: ListarDesembolsosQueryDto
    ) {
        return this.listarAdelantosPendientes.execute(query);
    }

    /**
     * Endpoint para registrar un desembolso de planilla.
     * @param dto - Objeto que contiene los datos necesarios para registrar el desembolso.
     * @param req - Solicitud autenticada que contiene información del usuario que realiza la operación.
     * @returns Una promesa que se resuelve con el resultado del registro del desembolso.
     * @throws Excepciones de validación si los datos de entrada no cumplen con el esquema definido.
     */
    @Post()
    @ApiSwaggerRegistrarDesembolso()
    @Roles('CONTADOR')
    desembolsar(@Body(new ZodValidationPipe(RegistrarDesembolsoSchema)) dto: RegistrarDesembolsoDto, @Req() req: SolicitudAutenticada) {
        return this.registrarDesembolso.execute(dto, actorSolicitud(req));
    }

    /**
     * Endpoint para anular de forma controlada una entrega de adelanto registrada (PLA-F16).
     * @param id - Identificador de la entrega en `adelanto_desembolso`.
     * @param dto - Motivo obligatorio de la anulación.
     * @param req - Solicitud autenticada que contiene el usuario que anula.
     * @returns La entrega anulada con motivo, responsable y fecha de anulación.
     * @throws ConflictException si la planilla del período de descuento está congelada o declarada.
     */
    @Post(':id/anular')
    @HttpCode(HttpStatus.OK)
    @ApiSwaggerAnularDesembolso()
    @Roles('CONTADOR')
    anular(
        @Param('id', ParseUUIDPipe) id: string,
        @Body(new ZodValidationPipe(AnularDesembolsoSchema)) dto: AnularDesembolsoDto,
        @Req() req: SolicitudAutenticada
    ) {
        return this.anularDesembolso.execute(id, dto, actorSolicitud(req));
    }
}
