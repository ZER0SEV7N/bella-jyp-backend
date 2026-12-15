//src/modules/nomina/parametros-legales/parametros-legales.module.ts
import { Module } from '@nestjs/common';
import { ParametrosLegalesController } from './controller/parametros-legales.controller';
import { ParametrosLegalesService } from '../services/parametros-legales.service';

/**
 * Módulo de parámetros legales y alertas preventivas de vigencia.
 */
@Module({
  controllers: [ParametrosLegalesController],
  providers: [ParametrosLegalesService],
  exports: [ParametrosLegalesService],
})
export class ParametrosLegalesModule {}
