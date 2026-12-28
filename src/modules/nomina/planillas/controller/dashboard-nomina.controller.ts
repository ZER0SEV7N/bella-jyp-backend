//src/modules/nomina/planillas/controller/dashboard-nomina.controller.ts
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  DashboardNominaQuerySchema,
  type DashboardNominaQueryDto,
  type DashboardNominaResponseDto,
} from '@jyp/shared-contracts';
import { Roles } from '@/common/decorators/roles.decorator';
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import {
  ApiSwaggerDashboardNominaController,
  ApiSwaggerObtenerDashboardNomina,
} from '../decorators/dashboard-nomina-swagger.decorator';
import { ObtenerDashboardNominaUseCase } from '../use-case/planillas/obtenerDashboardNomina.useCase';

/**
 * Controlador del dashboard agregado de nómina para el contador (PLA-M10).
 */
@ApiSwaggerDashboardNominaController()
@Controller('api/v1/nomina/dashboard')
@UseGuards(JwtAccessGuard, RolesGuard)
export class DashboardNominaController {
  constructor(
    private readonly obtenerDashboardNominaUseCase: ObtenerDashboardNominaUseCase
  ) {}

  /**
   * `GET /api/v1/nomina/dashboard?periodo=YYYY-MM` - Obtiene el resumen agregado del período.
   * @param query - Período opcional `YYYY-MM`; si se omite, usa el mes actual en Lima.
   * @returns Planillas por estado, comparativa de neto y costo del empleador, pendientes y exportaciones.
   */
  @Get()
  @Roles('ADMIN', 'CONTADOR')
  @ApiSwaggerObtenerDashboardNomina()
  async obtenerDashboard(
    @Query(new ZodValidationPipe(DashboardNominaQuerySchema))
    query: DashboardNominaQueryDto
  ): Promise<DashboardNominaResponseDto> {
    return await this.obtenerDashboardNominaUseCase.execute(query);
  }
}
