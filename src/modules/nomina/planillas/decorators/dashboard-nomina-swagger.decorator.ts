//src/modules/nomina/planillas/decorators/dashboard-nomina-swagger.decorator.ts
import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ApiErroresOperacion,
  ApiOperacionDocumentada,
  esquemaContrato,
} from '@/common/decorators/api-contrato.decorator';
import { DashboardNominaResponseSchema } from '@jyp/shared-contracts';

const ROLES_DASHBOARD_NOMINA = ['ADMIN', 'CONTADOR'];

/**
 * Configura la etiqueta Swagger, autenticación Bearer y errores comunes del dashboard de nómina.
 */
export function ApiSwaggerDashboardNominaController() {
  return applyDecorators(
    ApiTags('Módulo Nómina - Dashboard'),
    ApiBearerAuth('JWT-auth'),
    ApiErroresOperacion()
  );
}

/**
 * Documenta `GET /api/v1/nomina/dashboard`.
 */
export function ApiSwaggerObtenerDashboardNomina() {
  return applyDecorators(
    ApiQuery({
      name: 'periodo',
      required: false,
      description:
        'Período a consultar en formato `YYYY-MM` (hora de Lima). Si se omite, toma el mes actual.',
      schema: {
        type: 'string',
        pattern: '^\\d{4}-(0[1-9]|1[0-2])$',
        example: '2026-11',
      },
    }),
    ApiOperacionDocumentada({
      summary: 'Obtener dashboard de nómina del contador',
      description:
        'Devuelve el conteo de planillas por estado (ABIERTO, EN_REVISION, CONGELADO y DECLARADO), el neto a pagar y el costo total del empleador (total de ingresos más aportes del empleador: EsSalud, crédito EPS, SCTR salud/pensión y Vida Ley) comparados contra el período anterior. Incluye novedades pendientes (cantidad y monto), adelantos por pagar (cantidad y monto), cierres de asistencia sin aprobar, colaboradores con asistencia aprobada sin planilla y las últimas exportaciones del período. Rechaza períodos futuros con 422.',
      roles: ROLES_DASHBOARD_NOMINA,
      status: 200,
      respuesta: esquemaContrato(DashboardNominaResponseSchema),
    }),
    ApiResponse({
      status: 422,
      description: 'No se puede consultar un mes futuro (`periodo`).',
    })
  );
}
