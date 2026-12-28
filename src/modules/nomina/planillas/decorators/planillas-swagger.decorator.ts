//src/modules/nomina/planillas/decorators/planillas-swagger.decorator.ts
import {
  ApiContratoBody,
  ApiContratoQuery,
  ApiErroresOperacion,
  ApiIdentificador,
  ApiOperacionDocumentada,
  esquemaContrato,
} from '@/common/decorators/api-contrato.decorator';
import {
  CongelarPlanillaSchema,
  CrearNovedadPlanillaSchema,
  DeclaracionPeriodoPlanillasResponseSchema,
  DeclararPeriodoPlanillasSchema,
  DetalleAsistenciaQuerySchema,
  GenerarPlanillasSchema,
  ListarPlanillasSchema,
  MisBoletasSchema,
  PlanillaResumenSchema,
  RegistrarDesembolsoSchema,
  ResolverNovedadPlanillaSchema,
} from '@jyp/shared-contracts';
import { applyDecorators } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiExtension,
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  respuestaConsultaTrabajo,
  respuestaNovedad,
  respuestaPlanilla,
  respuestaPlanillaDetalle,
  respuestaTrabajo,
} from './planillas-respuestas.swagger';
import { ListarNovedadesGlobalesQuerySchema } from '../schemas/listar-novedades-globales.schema';
import { DeclararPlanillaSchema } from '../schemas/declarar-planilla.schema';
import { ListarDesembolsosQuerySchema } from '../schemas/listar-desembolsos.schema';

const operadores = ['ADMIN', 'CONTADOR', 'ASISTENTE'];
const contador = ['CONTADOR'];

/**
 * Decorador de nivel controlador para planillas, novedades y desembolsos.
 */
export function ApiSwaggerPlanillasController() {
  return applyDecorators(
    ApiTags('Modulo Nomina - Planillas'),
    ApiBearerAuth('JWT-auth'),
    ApiErroresOperacion()
  );
}

/**
 * Decorador de nivel controlador para la consulta y descarga de boletas propias.
 */
export function ApiSwaggerBoletasPropiasController() {
  return applyDecorators(
    ApiTags('Modulo Nomina - Boletas Propias'),
    ApiBearerAuth('JWT-auth'),
    ApiErroresOperacion()
  );
}

/**
 * Documenta `POST /api/v1/nomina/planillas/generar`.
 */
export function ApiSwaggerGenerarPlanillas() {
  return applyDecorators(
    ApiContratoBody(GenerarPlanillasSchema),
    ApiOperacionDocumentada({
      summary: 'Solicitar generación de planillas',
      description:
        'Encola el cálculo asíncrono por período, colaborador o área; rechaza períodos futuros (400). `solicitud_id` actúa como clave de idempotencia del actor (409 si se reutiliza con otros filtros) y devuelve `trabajo_id` para seguimiento.',
      roles: operadores,
      status: 202,
      respuesta: respuestaTrabajo,
    })
  );
}

/**
 * Documenta `GET /api/v1/nomina/planillas/trabajos/:id`.
 */
export function ApiSwaggerConsultarTrabajoPlanillas() {
  return applyDecorators(
    ApiIdentificador('id', false),
    ApiOperacionDocumentada({
      summary: 'Consultar progreso del cálculo',
      description:
        'Devuelve el estado en cola, progreso y resultado del trabajo de cálculo masivo. El asistente solo consulta trabajos encolados por él; ADMIN y CONTADOR pueden consultar cualquier trabajo.',
      roles: operadores,
      respuesta: respuestaConsultaTrabajo,
    })
  );
}

/**
 * Documenta `GET /api/v1/nomina/planillas`.
 */
export function ApiSwaggerListarPlanillas() {
  return applyDecorators(
    ApiContratoQuery(ListarPlanillasSchema),
    ApiOperacionDocumentada({
      summary: 'Listar planillas por período',
      description:
        'Devuelve el resumen paginado de planillas activas del período ordenado por apellido y nombre del colaborador, con totales monetarios, versión y fecha de actualización. Filtra por búsqueda en nombre, apellido o documento, estado y empleado.',
      roles: operadores,
      respuesta: {
        type: 'array',
        items: esquemaContrato(PlanillaResumenSchema),
      },
      paginada: true,
    })
  );
}

/**
 * Documenta `POST /api/v1/nomina/planillas/declarar-periodo`.
 */
export function ApiSwaggerDeclararPeriodoPlanillas() {
  return applyDecorators(
    ApiContratoBody(DeclararPeriodoPlanillasSchema),
    ApiOperacionDocumentada({
      summary: 'Declarar planillas congeladas del período',
      description:
        'Declara en una sola transacción auditada todas las planillas CONGELADO del período. Cada planilla se diagnostica con PLA-F11 (VALIDADOR_INACTIVO, SNAPSHOT_FALTANTE o ASISTENCIA_MODIFICADA) y los cambios concurrentes de versión (PLANILLA_VERSION); las fallidas se devuelven con su código sin abortar el lote.',
      roles: ['CONTADOR', 'ADMIN'],
      status: 200,
      respuesta: esquemaContrato(DeclaracionPeriodoPlanillasResponseSchema),
    })
  );
}

/**
 * Documenta `GET /api/v1/nomina/planillas/:id`.
 */
export function ApiSwaggerObtenerPlanilla() {
  return applyDecorators(
    ApiIdentificador(),
    ApiOperacionDocumentada({
      summary: 'Obtener detalle de planilla',
      description:
        'Recupera todos los conceptos calculados, versión, estado, metadatos de validación y el objeto explícito colaborador (nombre_completo, nro_documento, cargo, area, regimen_pension, asignacion_familiar). No expone snapshot_calculo ni fuente_hash crudos.',
      roles: operadores,
      respuesta: respuestaPlanillaDetalle,
    })
  );
}

/**
 * Documenta `POST /api/v1/nomina/planillas/:id/congelar`.
 */
export function ApiSwaggerCongelarPlanilla() {
  return applyDecorators(
    ApiIdentificador(),
    ApiContratoBody(CongelarPlanillaSchema),
    ApiOperacionDocumentada({
      summary: 'Validar y congelar la planilla',
      description:
        'Solo CONTADOR. Verifica versión optimista, vigencia del hash de fuentes, conciliación exacta de importes contra el motor y datos de empresa antes de pasar de ABIERTO a CONGELADO en transacción auditada.',
      roles: contador,
      status: 201,
      respuesta: respuestaPlanilla,
    })
  );
}

/**
 * Documenta `POST /api/v1/nomina/planillas/:id/declarar`.
 */
export function ApiSwaggerDeclararPlanilla() {
  return applyDecorators(
    ApiIdentificador(),
    ApiContratoBody(DeclararPlanillaSchema),
    ApiOperacionDocumentada({
      summary: 'Declarar la planilla',
      description:
        'Solo CONTADOR. Pasa la planilla de CONGELADO a DECLARADO de forma terminal (no admite reapertura). Verifica versión optimista en transacción auditada.',
      roles: contador,
      status: 201,
      respuesta: respuestaPlanilla,
    })
  );
}

/**
 * Documenta `GET /api/v1/nomina/planillas/:id/boleta`.
 */
export function ApiSwaggerDescargarBoleta() {
  return applyDecorators(
    ApiIdentificador(),
    ApiOperation({
      summary: 'Descargar boleta',
      description:
        'Requiere una planilla en estado CONGELADO o DECLARADO con su instantánea completa y devuelve el PDF generado como archivo adjunto.',
    }),
    ApiExtension('x-roles', operadores),
    ApiProduces('application/pdf'),
    ApiResponse({
      status: 200,
      description:
        'Boleta en PDF de una planilla CONGELADO o DECLARADO, generada desde su instantánea.',
      content: {
        'application/pdf': { schema: { type: 'string', format: 'binary' } },
      },
    })
  );
}

/**
 * Documenta `POST /api/v1/nomina/planillas/desembolsos`.
 */
export function ApiSwaggerRegistrarDesembolso() {
  return applyDecorators(
    ApiContratoBody(RegistrarDesembolsoSchema),
    ApiOperacionDocumentada({
      summary: 'Registrar desembolso de adelanto',
      description:
        'Solo CONTADOR. Valida que la solicitud sea de ADELANTO_SUELDO en estado APROBADA con monto positivo y sin desembolso previo; exige fecha de entrega no futura y no anterior a la aprobación, período de descuento igual o posterior al mes de entrega, dentro del tope de 3 meses y del vínculo laboral, y planilla del período abierta o inexistente (PLA-F16). Registra el egreso en transacción auditada.',
      roles: contador,
      status: 201,
      respuesta: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          solicitud_id: { type: 'string', format: 'uuid' },
          empleado_id: { type: 'string', format: 'uuid' },
          monto: { type: 'string' },
          fecha: { type: 'string', format: 'date-time' },
          periodo_descuento: { type: 'string' },
          referencia: { type: 'string' },
          usuario_id: { type: 'string', format: 'uuid' },
          anulado_en: { type: 'string', format: 'date-time', nullable: true },
          anulado_por: { type: 'string', format: 'uuid', nullable: true },
          motivo_anulacion: { type: 'string', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
    })
  );
}

/**
 * Documenta `POST /api/v1/nomina/planillas/desembolsos/:id/anular`.
 */
export function ApiSwaggerAnularDesembolso() {
  return applyDecorators(
    ApiIdentificador(),
    ApiBody({
      schema: {
        type: 'object',
        required: ['motivo'],
        properties: {
          motivo: {
            type: 'string',
            minLength: 5,
            maxLength: 1000,
            example: 'Entrega registrada con período de descuento incorrecto.',
          },
        },
      },
    }),
    ApiOperacionDocumentada({
      summary: 'Anular entrega de adelanto',
      description:
        'Solo CONTADOR. Anula una entrega registrada en `adelanto_desembolso` guardando motivo, responsable y fecha de anulación con auditoría. Solo se permite mientras la planilla del `periodo_descuento` siga `ABIERTO` o aún no exista; si está `CONGELADO` o `DECLARADO` responde 409 ConflictException.',
      roles: contador,
      respuesta: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          solicitud_id: { type: 'string', format: 'uuid' },
          empleado_id: { type: 'string', format: 'uuid' },
          monto: { type: 'string' },
          fecha: { type: 'string', format: 'date-time' },
          periodo_descuento: { type: 'string' },
          referencia: { type: 'string' },
          usuario_id: { type: 'string', format: 'uuid' },
          anulado_en: { type: 'string', format: 'date-time' },
          anulado_por: { type: 'string', format: 'uuid' },
          motivo_anulacion: { type: 'string' },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
    })
  );
}

/**
 * Documenta `GET /api/v1/nomina/planillas/desembolsos`.
 */
export function ApiSwaggerListarAdelantosPendientesDesembolso() {
  return applyDecorators(
    ApiContratoQuery(ListarDesembolsosQuerySchema),
    ApiOperacionDocumentada({
      summary: 'Listar adelantos pendientes y entregas de desembolso',
      description:
        'Devuelve de forma paginada los adelantos de sueldo aprobados filtrados por estado (`POR_PAGAR` por defecto o `ENTREGADO`), período de descuento y búsqueda multi-palabra sin tildes del colaborador. En los entregados incluye fecha de entrega, referencia, mes de descuento, usuario registrador y trazabilidad de anulación PLA-F16.',
      roles: contador,
      paginada: true,
      respuesta: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          codigo: { type: 'string' },
          empleado_id: { type: 'string', format: 'uuid' },
          colaborador: { type: 'string' },
          nro_documento: { type: 'string' },
          monto: { type: 'string', nullable: true },
          fecha_limite: { type: 'string', format: 'date', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
          estado: { type: 'string', enum: ['POR_PAGAR', 'ENTREGADO'] },
          desembolso_id: { type: 'string', format: 'uuid', nullable: true },
          fecha_entrega: { type: 'string', format: 'date-time', nullable: true },
          referencia: { type: 'string', nullable: true },
          periodo_descuento: { type: 'string', nullable: true },
          usuario_id: { type: 'string', format: 'uuid', nullable: true },
          registrado_por: {
            type: 'object',
            nullable: true,
            properties: {
              id: { type: 'string', format: 'uuid', nullable: true },
              email: { type: 'string', nullable: true },
              nombre_completo: { type: 'string' },
            },
          },
          desembolsado_en: { type: 'string', format: 'date-time', nullable: true },
          anulado: { type: 'boolean' },
          anulado_en: { type: 'string', format: 'date-time', nullable: true },
          anulado_por: {
            type: 'object',
            nullable: true,
            properties: {
              id: { type: 'string', format: 'uuid', nullable: true },
              email: { type: 'string', nullable: true },
              nombre_completo: { type: 'string' },
            },
          },
          motivo_anulacion: { type: 'string', nullable: true },
        },
      },
    })
  );
}

/**
 * Documenta `POST /api/v1/nomina/planillas/novedades`.
 */
export function ApiSwaggerCrearNovedadPlanilla() {
  return applyDecorators(
    ApiContratoBody(CrearNovedadPlanillaSchema),
    ApiOperacionDocumentada({
      summary: 'Registrar novedad de planilla',
      description:
        'Registra un bono o descuento con sustento en estado PENDIENTE mediante transacción auditada. Aplica bloqueo por colaborador y limita a cien novedades por colaborador y período.',
      roles: operadores,
      status: 201,
      respuesta: respuestaNovedad,
    })
  );
}

/**
 * Documenta `POST /api/v1/nomina/planillas/novedades/:id/resolver`.
 */
export function ApiSwaggerResolverNovedadPlanilla() {
  return applyDecorators(
    ApiIdentificador(),
    ApiContratoBody(ResolverNovedadPlanillaSchema),
    ApiOperacionDocumentada({
      summary: 'Resolver novedad de planilla',
      description:
        'Solo CONTADOR. Permite aprobar, rechazar o anular una novedad PENDIENTE, o anular una novedad APROBADA, validando la versión optimista en transacción auditada.',
      roles: contador,
      status: 201,
      respuesta: respuestaNovedad,
    })
  );
}

/**
 * Documenta `GET /api/v1/nomina/planillas/novedades/listar`.
 */
export function ApiSwaggerListarNovedadesPlanilla() {
  return applyDecorators(
    ApiContratoQuery(DetalleAsistenciaQuerySchema),
    ApiOperacionDocumentada({
      summary: 'Listar novedades del colaborador',
      description:
        'Sin paginación (ignora `page`/`limit`, los cuales tampoco forman parte de `DetalleAsistenciaQuerySchema`, y limita el resultado con `take: 100` ordenado por `created_at` ascendente). Consulta `novedad_planilla` filtrando por `{ empleado_id, periodo }`; sin `empleado_id` devuelve hasta 100 novedades de todos los colaboradores.',
      roles: operadores,
      respuesta: { type: 'array', items: respuestaNovedad },
    })
  );
}

/**
 * Documenta `GET /api/v1/nomina/planillas/novedades` (listado global PLA-F5).
 */
export function ApiSwaggerListarNovedadesGlobales() {
  return applyDecorators(
    ApiContratoQuery(ListarNovedadesGlobalesQuerySchema),
    ApiOperacionDocumentada({
      summary: 'Listar novedades de todos los colaboradores',
      description:
        'Devuelve las novedades de planilla de forma paginada, ordenadas por apellido y nombre del colaborador, con filtros opcionales de `empleado_id`, `periodo`, `estado`, `tipo` y `search` multi-palabra sin tildes. Cada fila incluye `version`, `referencia_evidencia`, `planilla_estado` del período y `editable` para resolverla desde la lista.',
      roles: operadores,
      paginada: true,
      respuesta: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            empleado_id: { type: 'string', format: 'uuid' },
            colaborador: { type: 'string' },
            periodo: { type: 'string' },
            tipo: { type: 'string' },
            monto: { type: 'string' },
            estado: { type: 'string' },
            motivo: { type: 'string' },
            referencia_evidencia: { type: 'string' },
            version: { type: 'integer' },
            planilla_estado: {
              type: 'string',
              enum: ['ABIERTO', 'EN_REVISION', 'CONGELADO', 'DECLARADO'],
              nullable: true,
            },
            editable: { type: 'boolean' },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
      },
    })
  );
}

/**
 * Documenta `GET /api/v1/nomina/mis-boletas`.
 */
export function ApiSwaggerMisBoletas() {
  return applyDecorators(
    ApiOperacionDocumentada({
      summary: 'Listar boletas propias',
      description:
        'Devuelve hasta 120 boletas en estado CONGELADO o DECLARADO pertenecientes al colaborador autenticado, ordenadas por período descendente.',
      roles: ['EMPLEADO'],
      respuesta: esquemaContrato(MisBoletasSchema),
    })
  );
}

/**
 * Documenta `GET /api/v1/nomina/mis-boletas/:id/pdf`.
 */
export function ApiSwaggerDescargarBoletaPropia() {
  return applyDecorators(
    ApiIdentificador(),
    ApiOperation({
      summary: 'Descargar boleta propia',
      description:
        'Verifica que la planilla pertenezca al colaborador autenticado y esté en estado CONGELADO o DECLARADO con su instantánea, generando y enviando el PDF como archivo adjunto.',
    }),
    ApiExtension('x-roles', ['EMPLEADO']),
    ApiProduces('application/pdf'),
    ApiResponse({
      status: 200,
      description:
        'Boleta en PDF de una planilla CONGELADO o DECLARADO, generada desde su instantánea.',
      content: {
        'application/pdf': { schema: { type: 'string', format: 'binary' } },
      },
    })
  );
}
