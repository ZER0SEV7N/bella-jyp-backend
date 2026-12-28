//src/modules/nomina/parametros-legales/parametros-legales.module.ts
import { Module } from '@nestjs/common';
import { ParametrosLegalesController } from './controller/parametros-legales.controller';
import { ParametrosLegalesService } from '../services/parametros-legales.service';
import { ListarParametrosLegalesUseCase } from './use-cases/listarParametrosLegales.useCase';
import { CrearParametroLegalUseCase } from './use-cases/crearParametroLegal.useCase';

/**
 * Módulo de parámetros legales, su gestión con vigencia (PLA-M7) y alertas preventivas.
 */
@Module({
  controllers: [ParametrosLegalesController],
  providers: [
    ParametrosLegalesService,
    ListarParametrosLegalesUseCase,
    CrearParametroLegalUseCase,
  ],
  exports: [ParametrosLegalesService],
})
export class ParametrosLegalesModule {}
