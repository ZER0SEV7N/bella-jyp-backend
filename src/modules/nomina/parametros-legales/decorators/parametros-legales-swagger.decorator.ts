//src/modules/nomina/parametros-legales/decorators/parametros-legales-swagger.decorator.ts
import {
  ApiContratoBody,
  ApiContratoQuery,
  ApiErroresOperacion,
  ApiOperacionDocumentada,
} from '@/common/decorators/api-contrato.decorator';
import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  CrearParametroLegalSchema,
  ListarParametrosLegalesQuerySchema,
} from '../schemas/parametros-legales.schema';

const ROLES_ALERTAS = ['ADMIN', 'CONTADOR', 'RRHH'];
const ROLES_GESTION = ['ADMIN', 'CONTADOR'];

const PARAMETRO_LEGAL_PROPIEDADES = {
  id: { type: 'string', format: 'uuid' },
  codigo: { type: 'string' },
  nombre: { type: 'string' },
  valor: { type: 'string' },
  vigente_desde: { type: 'string', format: 'date' },
  vigente_hasta: { type: 'string', format: 'date', nullable: true },
  descripcion: { type: 'string', nullable: true },
  created_at: { type: 'string', format: 'date-time' },
};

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

/**
 * Documenta `GET /api/v1/nomina/parametros-legales`.
 */
export function ApiSwaggerListarParametrosLegales() {
  return applyDecorators(
    ApiContratoQuery(ListarParametrosLegalesQuerySchema),
    ApiOperacionDocumentada({
      summary: 'Listar parámetros legales con su vigencia',
      description:
        'Devuelve los parámetros legales ordenados por código y de la vigencia más reciente a la más antigua. Permite filtrar por `codigo` (ignora mayúsculas). Incluye `vigente_desde`, `vigente_hasta` (nulo si sigue abierto) y `valor` como texto decimal.',
      roles: ROLES_GESTION,
      respuesta: {
        type: 'array',
        items: {
          type: 'object',
          properties: PARAMETRO_LEGAL_PROPIEDADES,
        },
      },
    })
  );
}

/**
 * Documenta `POST /api/v1/nomina/parametros-legales`.
 */
export function ApiSwaggerCrearParametroLegal() {
  return applyDecorators(
    ApiContratoBody(CrearParametroLegalSchema),
    ApiOperacionDocumentada({
      summary: 'Registrar un parámetro legal con vigencia',
      description:
        'Crea un nuevo valor para un código legal (por ejemplo RMV, UIT o ESSALUD_PCT) con `vigente_desde` y `vigente_hasta` opcional; nulo deja la vigencia abierta. Rechaza con 409 una superposición de fechas del mismo código e invalida la caché de lectura al guardar.',
      roles: ROLES_GESTION,
      status: 201,
      respuesta: {
        type: 'object',
        properties: PARAMETRO_LEGAL_PROPIEDADES,
      },
    }),
    ApiResponse({
      status: 409,
      description:
        'Las vigencias del parámetro legal se superponen con otro registro del mismo código.',
    })
  );
}
