//src/modules/payroll/planillas/planillas.module.ts
import { PayrollPoolService } from '@/workers/calculo-masivo/payroll-pool.service';
import {
  COLA_PAYROLL,
  PayrollProcessor,
} from '@/workers/calculo-masivo/payroll.processor';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { DesembolsosPlanillaController } from './controller/desembolsos-planilla.controller';
import { BoletasPropiasController } from './controller/boletas-propias.controller';
import { NovedadesPlanillaController } from './controller/novedades-planilla.controller';
import { PlanillasController } from './controller/planillas.controller';
import { DashboardNominaController } from './controller/dashboard-nomina.controller';
import { ColaPayrollService } from './services/cola-payroll.service';
import { ProcesamientoMasivoPlanillasService } from './services/procesamiento-masivo-planilla.service';
import { CongelarPlanillaUseCase } from './use-case/planillas/congelarPlanilla.useCase';
import { DeclararPlanillaUseCase } from './use-case/planillas/declararPlanilla.useCase';
import { DeclararPeriodoPlanillasUseCase } from './use-case/planillas/declararPeriodoPlanillas.useCase';
import { ObtenerDashboardNominaUseCase } from './use-case/planillas/obtenerDashboardNomina.useCase';
import { ConsultarTrabajoPlanillasUseCase } from './use-case/planillas/consultarJobPlanillas.useCase';
import { CrearNovedadPlanillaUseCase } from './use-case/novedades/crearNovedadPlanilla.useCase';
import { DescargarBoletaUseCase } from './use-case/descargarBoleta.useCase';
import { GenerarPlanillaUseCase } from './use-case/planillas/generarPlanilla.useCase';
import { ListarNovedadesPlanillaUseCase } from './use-case/novedades/listarNovedadesPlanilla.useCase';
import { ListarPlanillasUseCase } from './use-case/planillas/listarPlanilla.useCase';
import { ObtenerPlanillaUseCase } from './use-case/planillas/obtenerPlanilla.useCase';
import { RegistrarDesembolsoUseCase } from './use-case/desembolso/registrarDesembolso.useCase';
import { ListarAdelantosPendientesDesembolsoUseCase } from './use-case/desembolso/listarAdelantosPendientesDesembolso.useCase';
import { AnularDesembolsoUseCase } from './use-case/desembolso/anularDesembolso.useCase';
import { ResolverNovedadPlanillaUseCase } from './use-case/novedades/resolverNovedadPlanilla.useCase';
import { ListarNovedadesGlobalesUseCase } from './use-case/novedades/listarNovedadesGlobales.useCase';
import { SolicitarGeneracionPlanillasUseCase } from './use-case/solicitarGeneracionPlanilla.useCase';
import { BoletasPropiasUseCase } from './use-case/boletasPropias.useCase';

/**
 * Módulo de Planillas
 * Este módulo encapsula toda la funcionalidad relacionada con la gestión de planillas, incluyendo controladores, servicios y casos de uso.
 * Su objetivo es proporcionar una estructura organizada y modular para manejar las operaciones de planillas dentro del sistema.
 */
@Module({
  imports: [BullModule.registerQueue({ name: COLA_PAYROLL })],
  controllers: [
    PlanillasController,
    DashboardNominaController,
    NovedadesPlanillaController,
    DesembolsosPlanillaController,
    BoletasPropiasController,
  ],
  providers: [
    ProcesamientoMasivoPlanillasService,
    DescargarBoletaUseCase,
    BoletasPropiasUseCase,
    ObtenerPlanillaUseCase,
    RegistrarDesembolsoUseCase,
    ListarAdelantosPendientesDesembolsoUseCase,
    AnularDesembolsoUseCase,
    GenerarPlanillaUseCase,
    ResolverNovedadPlanillaUseCase,
    ListarNovedadesGlobalesUseCase,
    SolicitarGeneracionPlanillasUseCase,
    CongelarPlanillaUseCase,
    DeclararPlanillaUseCase,
    DeclararPeriodoPlanillasUseCase,
    ObtenerDashboardNominaUseCase,
    CrearNovedadPlanillaUseCase,
    ListarPlanillasUseCase,
    ListarNovedadesPlanillaUseCase,
    ConsultarTrabajoPlanillasUseCase,
    ColaPayrollService,
    PayrollPoolService,
    PayrollProcessor,
  ],
})
export class PlanillasModule {}
