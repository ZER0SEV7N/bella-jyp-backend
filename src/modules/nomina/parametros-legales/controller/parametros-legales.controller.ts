//src/modules/nomina/parametros-legales/controller/parametros-legales.controller.ts
import { Controller, Get, UseGuards } from '@nestjs/common';
import { Roles } from '@/common/decorators/roles.decorator';
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import {
  ParametrosLegalesService,
  type AlertasVencimientoLegales,
} from '../../services/parametros-legales.service';
import {
  ApiSwaggerAlertasVencimiento,
  ApiSwaggerParametrosLegalesController,
} from '../decorators/parametros-legales-swagger.decorator';

/**
 * Controlador de consulta preventiva de parámetros legales.
 */
@ApiSwaggerParametrosLegalesController()
@Controller('api/v1/nomina/parametros-legales')
@UseGuards(JwtAccessGuard, RolesGuard)
export class ParametrosLegalesController {
  constructor(
    private readonly parametrosLegalesService: ParametrosLegalesService
  ) {}

  /**
   * `GET /api/v1/nomina/parametros-legales/alertas-vencimiento` - Devuelve los parámetros
   * legales y comisiones AFP que vencen en menos de 30 días y la bandera `tiene_alertas`.
   * @returns Alerta preventiva normalizada con fecha de referencia y días restantes.
   */
  @Get('alertas-vencimiento')
  @Roles('ADMIN', 'CONTADOR', 'RRHH')
  @ApiSwaggerAlertasVencimiento()
  async obtenerAlertasVencimiento(): Promise<AlertasVencimientoLegales> {
    return await this.parametrosLegalesService.obtenerAlertasVencimiento();
  }
}
