//src/modules/RRHH/dashboard/decorators/dashboard-swagger.decorator.ts
import { applyDecorators } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiQuery,
  ApiResponse,
  ApiTags,
  type SchemaObject,
} from '@nestjs/swagger';
import {
  ApiErroresOperacion,
  ApiOperacionDocumentada,
  esquemaContrato,
} from '@/common/decorators/api-contrato.decorator';
import { DashboardRrhhResponseSchema } from '@jyp/shared-contracts';

const ROLES_DASHBOARD = ['ADMIN', 'RRHH'];

/**
 * Agrega `semana_inicio` y `semana_fin` al esquema de respuesta mientras el paquete
 * publicado de `@jyp/shared-contracts` no los incluya.
 */
function respuestaDashboardSemana(): SchemaObject {
  const base = esquemaContrato(DashboardRrhhResponseSchema);
  const metadata = (base.properties?.metadata ?? {}) as SchemaObject;

  return {
    ...base,
    properties: {
      ...base.properties,
      metadata: {
        ...metadata,
        properties: {
          ...metadata.properties,
          semana_inicio: {
            type: 'string',
            format: 'date',
            description: 'Lunes de la semana consultada (`YYYY-MM-DD`).',
          },
          semana_fin: {
            type: 'string',
            format: 'date',
            description: 'Domingo de la semana consultada (`YYYY-MM-DD`).',
          },
        },
      },
    },
  };
}

/**
 * Configura la etiqueta Swagger, la autenticación Bearer y los errores comunes para el dashboard de RRHH.
 */
export function ApiSwaggerDashboardController() {
  return applyDecorators(
    ApiTags('RRHH - Dashboard'),
    ApiBearerAuth('JWT-auth'),
    ApiErroresOperacion()
  );
}

/**
 * Documenta `GET /api/v1/rrhh/dashboard`.
 */
export function ApiSwaggerObtenerDashboard() {
  return applyDecorators(
    ApiQuery({
      name: 'periodo',
      required: false,
      description:
        'Período a consultar en formato `YYYY-MM` (en hora de Lima). Si se omite, toma el mes en curso.',
      schema: {
        type: 'string',
        pattern: '^\\d{4}-\\d{2}$',
        example: '2026-11',
      },
    }),
    ApiQuery({
      name: 'fecha_referencia',
      required: false,
      description:
        'Fecha `YYYY-MM-DD` cuya semana (lunes a domingo) se muestra. Si se omite, se usa la semana de la fecha de corte o la semana actual cuando se envía `desplazamiento_semanas`.',
      schema: {
        type: 'string',
        pattern: '^\\d{4}-\\d{2}-\\d{2}$',
        example: '2026-11-18',
      },
    }),
    ApiQuery({
      name: 'desplazamiento_semanas',
      required: false,
      description:
        'Semanas a mover respecto de la semana actual: negativo = anteriores, positivo = siguientes. Ejemplo: `-1` muestra la semana pasada.',
      schema: { type: 'integer', minimum: -520, maximum: 520, example: 0 },
    }),
    ApiOperacionDocumentada({
      summary: 'Obtener dashboard ejecutivo de RRHH',
      description:
        'Devuelve dotación hasta la fecha de corte (activos, altas, ceses, rotación y comparación con el mes anterior en base a `empleados`), asistencia de la semana completa lunes-domingo desde `incidencias_mes` excluyendo descansos y días `NO_EVALUADO`, estado del cierre mensual, cumpleaños del mes, alertas de contratos por vencer en 30 días de empleados activos en `fecha_corte` (solo `VIGENTE` en el mes actual; cualquier estado distinto de `ANULADO` en meses pasados) y solicitudes en trámite (`PENDIENTE` o `EN_REVISION`). `metadata` devuelve `semana_inicio` (lunes) y `semana_fin` (domingo) de la semana consultada. Rechaza períodos futuros con 422.',
      roles: ROLES_DASHBOARD,
      status: 200,
      respuesta: respuestaDashboardSemana(),
    }),
    ApiResponse({
      status: 422,
      description: 'No se puede consultar un mes futuro (`periodo`).',
    })
  );
}
