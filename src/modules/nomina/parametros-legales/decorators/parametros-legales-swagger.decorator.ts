//src/modules/nomina/parametros-legales/decorators/parametros-legales-swagger.decorator.ts
import {
  ApiErroresOperacion,
  ApiOperacionDocumentada,
} from '@/common/decorators/api-contrato.decorator';
import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

const ROLES_ALERTAS = ['ADMIN', 'CONTADOR', 'RRHH'];

/**
 * Decorador de nivel controlador para agrupar las operaciones de parámetros legales.
 */
export function ApiSwaggerParametrosLegalesController() {
  return applyDecorators(
    ApiTags('Módulo Nomina - Parámetros Legales'),
    ApiBearerAuth('JWT-auth'),
    ApiErroresOperacion()
  );
}

/**
 * Documenta `GET /api/v1/nomina/parametros-legales/alertas-vencimiento`.
 */
export function ApiSwaggerAlertasVencimiento() {
  return applyDecorators(
    ApiOperacionDocumentada({
      summary: 'Listar alertas de vencimiento de parámetros legales y comisiones AFP',
      description:
        'Devuelve los parámetros legales y comisiones AFP cuya vigencia vence en menos de 30 días desde la fecha actual de Lima. La bandera `tiene_alertas` permite mostrar el aviso preventivo antes de que la planilla del nuevo ejercicio quede sin valores publicados.',
      roles: ROLES_ALERTAS,
      respuesta: {
        type: 'object',
        properties: {
          fecha_referencia: { type: 'string', format: 'date' },
          dias_umbral: { type: 'integer' },
          tiene_alertas: { type: 'boolean' },
          alertas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                tipo: {
                  type: 'string',
                  enum: ['PARAMETRO_LEGAL', 'COMISION_AFP'],
                },
                codigo: { type: 'string' },
                nombre: { type: 'string' },
                vigente_hasta: { type: 'string', format: 'date' },
                dias_restantes: { type: 'integer' },
              },
            },
          },
        },
      },
    })
  );
}
