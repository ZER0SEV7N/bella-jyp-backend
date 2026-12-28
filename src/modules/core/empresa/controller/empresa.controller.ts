import {
  Body,
  Controller,
  Get,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '@/common/decorators/roles.decorator';
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import {
  ApiSwaggerActualizarConfiguracionEmpresa,
  ApiSwaggerEmpresaController,
  ApiSwaggerObtenerConfiguracionEmpresa,
} from '../decorators/empresa-swagger.decorator';
import {
  ActualizarConfiguracionEmpresaSchema,
  type ActualizarConfiguracionEmpresaDto,
} from '../schemas/configuracion-empresa.schema';
import type { ConfiguracionEmpresaRespuesta } from '../helpers/configuracion-empresa.helper';
import { ObtenerConfiguracionEmpresaUseCase } from '../use-cases/obtenerConfiguracionEmpresa.useCase';
import { ActualizarConfiguracionEmpresaUseCase } from '../use-cases/actualizarConfiguracionEmpresa.useCase';

/**
 * Controlador de configuración de la empresa (PLA-M7).
 */
@ApiSwaggerEmpresaController()
@Controller('api/v1/core/empresa')
@UseGuards(JwtAccessGuard, RolesGuard)
export class EmpresaController {
  constructor(
    private readonly obtenerConfiguracion: ObtenerConfiguracionEmpresaUseCase,
    private readonly actualizarConfiguracion: ActualizarConfiguracionEmpresaUseCase
  ) {}

  /**
   * `GET /api/v1/core/empresa/configuracion` - Devuelve la configuración vigente de la empresa.
   * @returns Configuración persistida o respaldo del entorno.
   */
  @Get('configuracion')
  @Roles('ADMIN', 'CONTADOR')
  @ApiSwaggerObtenerConfiguracionEmpresa()
  async obtener(): Promise<ConfiguracionEmpresaRespuesta> {
    return await this.obtenerConfiguracion.execute();
  }

  /**
   * `PUT /api/v1/core/empresa/configuracion` - Guarda la configuración editada por ADMIN.
   * @param dto - Datos de la empresa validados.
   * @returns Configuración guardada.
   */
  @Put('configuracion')
  @Roles('ADMIN')
  @ApiSwaggerActualizarConfiguracionEmpresa()
  async actualizar(
    @Body(new ZodValidationPipe(ActualizarConfiguracionEmpresaSchema))
    dto: ActualizarConfiguracionEmpresaDto
  ): Promise<ConfiguracionEmpresaRespuesta> {
    return await this.actualizarConfiguracion.execute(dto);
  }
}
