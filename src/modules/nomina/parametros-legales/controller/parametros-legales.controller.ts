//src/modules/nomina/parametros-legales/controller/parametros-legales.controller.ts
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '@/common/decorators/roles.decorator';
import { JwtAccessGuard } from '@/common/guards/jwt-access.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import {
  ParametrosLegalesService,
  type AlertasVencimientoLegales,
} from '../../services/parametros-legales.service';
import {
  ApiSwaggerAlertasVencimiento,
  ApiSwaggerCrearParametroLegal,
  ApiSwaggerListarParametrosLegales,
  ApiSwaggerParametrosLegalesController,
} from '../decorators/parametros-legales-swagger.decorator';
import {
  CrearParametroLegalSchema,
  ListarParametrosLegalesQuerySchema,
  type CrearParametroLegalDto,
  type ListarParametrosLegalesQueryDto,
} from '../schemas/parametros-legales.schema';
import type { ParametroLegalRespuesta } from '../helpers/parametro-legal.helper';
import { ListarParametrosLegalesUseCase } from '../use-cases/listarParametrosLegales.useCase';
import { CrearParametroLegalUseCase } from '../use-cases/crearParametroLegal.useCase';

/**
 * Controlador de consulta y gestión de parámetros legales con vigencia (PLA-M7).
 */
@ApiSwaggerParametrosLegalesController()
@Controller('api/v1/nomina/parametros-legales')
@UseGuards(JwtAccessGuard, RolesGuard)
export class ParametrosLegalesController {
  constructor(
    private readonly parametrosLegalesService: ParametrosLegalesService,
    private readonly listarParametrosLegales: ListarParametrosLegalesUseCase,
    private readonly crearParametroLegal: CrearParametroLegalUseCase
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

  /**
   * `GET /api/v1/nomina/parametros-legales` - Lista los parámetros legales por código y vigencia.
   * @param query - Filtro opcional por código de parámetro.
   * @returns Parámetros legales con sus vigencias.
   */
  @Get()
  @Roles('ADMIN', 'CONTADOR')
  @ApiSwaggerListarParametrosLegales()
  async listar(
    @Query(new ZodValidationPipe(ListarParametrosLegalesQuerySchema))
    query: ListarParametrosLegalesQueryDto
  ): Promise<ParametroLegalRespuesta[]> {
    return await this.listarParametrosLegales.execute(query);
  }

  /**
   * `POST /api/v1/nomina/parametros-legales` - Registra una nueva vigencia de parámetro legal.
   * @param dto - Código, valor, vigencia y descripción validados.
   * @returns El parámetro legal creado.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles('ADMIN', 'CONTADOR')
  @ApiSwaggerCrearParametroLegal()
  async crear(
    @Body(new ZodValidationPipe(CrearParametroLegalSchema))
    dto: CrearParametroLegalDto
  ): Promise<ParametroLegalRespuesta> {
    return await this.crearParametroLegal.execute(dto);
  }
}
