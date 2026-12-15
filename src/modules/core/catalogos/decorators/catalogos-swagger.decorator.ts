//src/modules/core/catalogos/decorators/catalogos-swagger.decorator.ts
import {
  ApiErroresOperacion,
  ApiOperacionDocumentada,
  esquemaContrato,
} from '@/common/decorators/api-contrato.decorator';
import { TipoDocumentoCatalogoSchema } from '@jyp/shared-contracts';
import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { SchemaObject } from '@nestjs/swagger';

/**
 * Decorador de nivel controlador para el submódulo de Catálogos.
 */
export function ApiSwaggerCatalogosController() {
  return applyDecorators(
    ApiTags('Modulo Core - submodulo de Catalogos'),
    ApiBearerAuth('JWT-auth'),
    ApiErroresOperacion()
  );
}

/** Esquema de una lista simple de catálogo (arreglo de objetos). */
const esquemaLista = (properties: Record<string, SchemaObject>): SchemaObject => ({
  type: 'array',
  items: { type: 'object', properties },
});

/**
 * Documenta `GET /api/v1/core/catalogos/tipos-documento`.
 */
export function ApiSwaggerListarTiposDocumento() {
  return applyDecorators(
    ApiQuery({
      name: 'incluir_inactivos',
      required: false,
      description:
        'Si es `true`, incluye también los tipos de documento desactivados.',
      schema: { type: 'boolean' },
    }),
    ApiOperacionDocumentada({
      summary: 'Listar tipos de documento de identidad',
      description:
        'Devuelve el catálogo dinámico de tipos de documento con su código, nombre legible, longitudes esperadas y estado. Por defecto solo incluye los activos.',
      roles: ['ADMIN', 'CONTADOR', 'RRHH', 'ASISTENTE'],
      respuesta: {
        type: 'array',
        items: esquemaContrato(TipoDocumentoCatalogoSchema),
      },
    })
  );
}

/**
 * Documenta `GET /api/v1/core/catalogos/regimenes-pensionarios`.
 */
export function ApiSwaggerListarRegimenesPension() {
  return applyDecorators(
    ApiOperacionDocumentada({
      summary: 'Listar regímenes pensionarios',
      description:
        'Devuelve los regímenes de pensión (ONP, SPP/AFP) con su `id` y la bandera explícita `es_afp` para los datos financieros.',
      roles: ['ADMIN', 'CONTADOR', 'RRHH', 'ASISTENTE'],
      respuesta: esquemaLista({
        id: { type: 'string', format: 'uuid' },
        nombre: { type: 'string' },
        es_afp: { type: 'boolean' },
      }),
    })
  );
}

/**
 * Documenta `GET /api/v1/core/catalogos/modalidades-contrato`.
 */
export function ApiSwaggerListarModalidadesContrato() {
  return applyDecorators(
    ApiOperacionDocumentada({
      summary: 'Listar modalidades de contrato',
      description:
        'Devuelve las modalidades legales de contrato a plazo fijo (D.S. 003-97-TR) con su código y descripción.',
      roles: ['ADMIN', 'CONTADOR', 'RRHH', 'ASISTENTE'],
      respuesta: esquemaLista({
        codigo: { type: 'string' },
        descripcion: { type: 'string' },
      }),
    })
  );
}
