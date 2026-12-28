import {
  ApiContratoBody,
  ApiErroresOperacion,
  ApiOperacionDocumentada,
} from '@/common/decorators/api-contrato.decorator';
import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ActualizarConfiguracionEmpresaSchema } from '../schemas/configuracion-empresa.schema';

const ROLES_LECTURA = ['ADMIN', 'CONTADOR'];
const ROLES_EDICION = ['ADMIN'];

const CONFIGURACION_EMPRESA_PROPIEDADES = {
  razon_social: { type: 'string', nullable: true },
  ruc: { type: 'string', nullable: true },
  direccion: { type: 'string', nullable: true },
  regimen_laboral: {
    type: 'string',
    enum: ['GENERAL', 'PEQUENA_EMPRESA', 'MICROEMPRESA'],
  },
  cuenta_cargo: { type: 'string', nullable: true },
  origen: { type: 'string', enum: ['BASE_DATOS', 'ENTORNO'] },
  actualizado_en: { type: 'string', format: 'date-time', nullable: true },
};

/**
 * Agrupa y autentica los endpoints de configuración de la empresa.
 */
export function ApiSwaggerEmpresaController() {
  return applyDecorators(
    ApiTags('Módulo Core - Empresa'),
    ApiBearerAuth('JWT-auth'),
    ApiErroresOperacion()
  );
}

/**
 * Documenta `GET /api/v1/core/empresa/configuracion`.
 */
export function ApiSwaggerObtenerConfiguracionEmpresa() {
  return applyDecorators(
    ApiOperacionDocumentada({
      summary: 'Obtener configuración de la empresa',
      description:
        'Devuelve la razón social, RUC, dirección, régimen laboral y cuenta de cargo bancaria de la empresa. Si ADMIN aún no guardó la configuración, devuelve el respaldo de las variables `EMPRESA_*` con `origen: ENTORNO`.',
      roles: ROLES_LECTURA,
      respuesta: {
        type: 'object',
        properties: CONFIGURACION_EMPRESA_PROPIEDADES,
      },
    })
  );
}

/**
 * Documenta `PUT /api/v1/core/empresa/configuracion`.
 */
export function ApiSwaggerActualizarConfiguracionEmpresa() {
  return applyDecorators(
    ApiContratoBody(ActualizarConfiguracionEmpresaSchema),
    ApiOperacionDocumentada({
      summary: 'Actualizar configuración de la empresa',
      description:
        'Crea o reemplaza la configuración única de la empresa (solo ADMIN): razón social, RUC de 11 dígitos, dirección, régimen laboral (`GENERAL`, `PEQUENA_EMPRESA` o `MICROEMPRESA`) y cuenta de cargo bancaria opcional de 13 dígitos. La planilla y las exportaciones BCP usan estos datos sin editar `.env` ni el seed.',
      roles: ROLES_EDICION,
      respuesta: {
        type: 'object',
        properties: CONFIGURACION_EMPRESA_PROPIEDADES,
      },
    })
  );
}
