import { Module } from '@nestjs/common';
import { EmpresaController } from './controller/empresa.controller';
import { ObtenerConfiguracionEmpresaUseCase } from './use-cases/obtenerConfiguracionEmpresa.useCase';
import { ActualizarConfiguracionEmpresaUseCase } from './use-cases/actualizarConfiguracionEmpresa.useCase';

/**
 * Módulo de configuración de la empresa editable por ADMIN (PLA-M7).
 */
@Module({
  controllers: [EmpresaController],
  providers: [
    ObtenerConfiguracionEmpresaUseCase,
    ActualizarConfiguracionEmpresaUseCase,
  ],
  exports: [
    ObtenerConfiguracionEmpresaUseCase,
    ActualizarConfiguracionEmpresaUseCase,
  ],
})
export class EmpresaModule {}
