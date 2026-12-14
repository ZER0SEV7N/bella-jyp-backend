//src/modules/RRHH/dashboard/controllers/dashboard.controller.ts
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Roles } from '@/common/decorators/roles.decorator';
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import {
  ApiSwaggerDashboardController,
  ApiSwaggerObtenerDashboard,
} from '../decorators/dashboard-swagger.decorator';
import { ObtenerDashboardRrhhUseCase } from '../use-cases/obtenerDashboardRrhh.useCase';
import {
  DashboardSemanaQuerySchema,
  type DashboardSemanaQueryDto,
  type DashboardSemanaResponseDto,
} from '../dashboard-semana.schema';

/**
 * Controlador del dashboard ejecutivo de RRHH.
 */
@ApiSwaggerDashboardController()
@Controller('api/v1/rrhh/dashboard')
@UseGuards(JwtAccessGuard, RolesGuard)
export class DashboardController {
  constructor(
    private readonly obtenerDashboardRrhhUseCase: ObtenerDashboardRrhhUseCase
  ) {}

  /**
   * `GET /api/v1/rrhh/dashboard` - Obtiene los indicadores consolidados de RRHH para un período y semana.
   *
   * @param query - Parámetros de consulta con `periodo` (`YYYY-MM`), `fecha_referencia` (`YYYY-MM-DD`)
   * y `desplazamiento_semanas`.
   * @returns Resumen consolidado de dotación, asistencia semanal (lunes a domingo), cierre,
   * cumpleaños, contratos y solicitudes, con los límites de la semana en `metadata`.
   */
  @Get()
  @Roles('ADMIN', 'RRHH')
  @ApiSwaggerObtenerDashboard()
  async obtenerDashboard(
    @Query(new ZodValidationPipe(DashboardSemanaQuerySchema))
    query: DashboardSemanaQueryDto
  ): Promise<DashboardSemanaResponseDto> {
    return await this.obtenerDashboardRrhhUseCase.execute(query);
  }
}
