//src/common/prisma/prisma.service.ts
import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import 'dotenv/config';
import { ClsService } from 'nestjs-cls';
import { CLS_USER_ID, CLS_IP_ADDRESS } from '../cls/cls.constants';
import { IdentityGenerator } from '../utils/uuid.util';
import { crearSnapshotAuditoria } from '../utils/audit-snaphot.util';
import {
  quitarCamposRelacion,
  quitarCamposRelacionDatos,
} from '../utils/campos-relacion.util';
import {
  resolverAfectadoAuditoria,
  type AfectadoAuditoria,
} from '@/modules/core/audit/helpers/resolver-afectado-auditoria.helper';
import {
  ejecutarEnTransaccionAuditoria,
  obtenerClienteTransaccionAuditoria,
} from './contexto-transaccion-auditoria.util';

/**
 * Tablas excluidas de la extensión de auditoría para evitar recursión o ruido técnico.
 */
const TABLAS_EXCLUIDAS_AUDITORIA = new Set([
  'audit_log',
  'carga_masiva_jobs',
  'anotacion_tareas',
  'tokens_seguridad',
  'integracion_trabajo',
]);

/**
 * Tablas cuya auditoría se realiza de forma atómica mediante triggers SQL dentro de `transaccionAuditada`.
 *
 */
const TABLAS_AUDITORIA_SQL_ATOMICA = new Set([
  'asistencia_marcacion',
  'asistencia_decision',
  'asistencia_jornada',
  'asistencia_calendario',
  'incidencias_mes',
  'historial_planillas',
  'adelanto_desembolso',
  'novedad_planilla',
  'solicitud',
]);

/**
 * Operaciones individuales y masivas auditadas por la extensión de Prisma (AUD-F3).
 */
const OPERACIONES_DML_INDIVIDUALES = new Set([
  'create',
  'update',
  'delete',
  'upsert',
]);
const OPERACIONES_DML_MASIVAS = new Set([
  'createMany',
  'updateMany',
  'deleteMany',
]);

/**
 * Servicio de Prisma que extiende el cliente de Prisma para incluir auditoría y manejo de ciclo de vida del módulo.
 * Este servicio se encarga de:
 * - Inicializar la conexión a la base de datos usando un Pool nativo de PostgreSQL.
 * - Inyectar información de auditoría (usuario, IP, valores antes y después) en cada operación DML (Create, Update, Delete, Upsert).
 * - Manejar el ciclo de vida del módulo para conectar y desconectar de la base de datos de manera segura.
 * - Registrar eventos y errores relacionados con la base de datos usando un logger.
 * - Utilizar ClsService para obtener información del contexto de la solicitud (usuario e IP) para auditoría.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  //Logger para registrar eventos y errores relacionados con la base de datos
  private readonly logger = new Logger(PrismaService.name);

  //Inyectar el servicio de ClsService para manejar el contexto de la solicitud
  constructor(private readonly cls: ClsService) {
    const connectionString = process.env.DATABASE_URL;

    //Defensa Perimetral (Fail-Fast)
    if (!connectionString)
      throw new Error(
        'CRITICAL: DATABASE_URL no está definida en el entorno. Verifica tu archivo .env'
      );

    //Instanciar el Pool nativo de conexiones de PostgreSQL.
    //El tamaño es configurable (DB_POOL_MAX) para no agotar el pool durante el cálculo masivo en paralelo.
    const poolMax = Number(process.env.DB_POOL_MAX) || 20;
    const pool = new Pool({ connectionString, max: poolMax });

    //Acoplar el Pool al Driver Adapter de Prisma
    const adapter = new PrismaPg(pool);

    //Inicializar el motor nativo con el adaptador inyectado
    super({
      adapter,
      log:
        process.env.NODE_ENV === 'development'
          ? ['query', 'error', 'warn']
          : ['error'],
    });

    //Middleware para inyectar información de auditoría en cada operación de Prisma
    const clsService = this.cls; //Referencia al servicio de ClsService para uso dentro del middleware
    const localLogger = this.logger; //Referencia al logger para uso dentro del middleware
    interface PrismaModelDelegate {
      findUnique: (args: {
        where: unknown;
        select?: Record<string, boolean>;
      }) => Promise<Record<string, unknown> | null>;
    }
    interface AuditLogPayload {
      id: string;
      usuario_id: string | null;
      accion: string;
      tabla_afectada: string;
      registro_id: string;
      valores_antes: unknown;
      valores_despues: unknown;
      direccion_ip: string;
      afectado_tipo: string | null;
      afectado_id: string | null;
    }
    const getModelClient = (model: string): PrismaModelDelegate => {
      const cliente =
        obtenerClienteTransaccionAuditoria() ??
        (this as unknown as Prisma.TransactionClient);
      return (cliente as unknown as Record<string, PrismaModelDelegate>)[model];
    };
    const createAuditLog = (data: AuditLogPayload): Promise<unknown> => {
      //AUD-F2: dentro de una transacción interactiva la auditoría usa el mismo cliente `tx`.
      const clienteTransaccional = obtenerClienteTransaccionAuditoria();
      if (clienteTransaccional)
        return clienteTransaccional.audit_log.create({ data: data as never });
      return (
        this as unknown as {
          audit_log: {
            create: (args: { data: AuditLogPayload }) => Promise<unknown>;
          };
        }
      ).audit_log.create({ data });
    };
    const buscarEmpleadoDeDerechohabiente = async (
      derechohabienteId: string
    ): Promise<string | null> => {
      const derechohabiente = await getModelClient(
        'derechohabientes'
      ).findUnique({
        where: { id: derechohabienteId },
        select: { empleado_id: true },
      });
      return typeof derechohabiente?.empleado_id === 'string'
        ? derechohabiente.empleado_id
        : null;
    };
    const obtenerValoresAntes = async (
      model: string,
      operation: string,
      argsRecord: Record<string, unknown> | null
    ): Promise<Record<string, unknown> | null> => {
      if (operation !== 'update' && operation !== 'delete') return null;
      try {
        return await getModelClient(model).findUnique({
          where: argsRecord?.where,
        });
      } catch (error) {
        localLogger.warn(
          `Auditoría: No se pudo obtener el estado previo de ${model}`,
          error
        );
        return null;
      }
    };
    const obtenerValoresDespues = (
      operation: string,
      resultado: unknown,
      argsRecord: Record<string, unknown> | null
    ): {
      valoresDespues: unknown;
      valoresDespuesMasivos: Record<string, unknown> | null;
    } => {
      if (
        operation === 'create' ||
        operation === 'update' ||
        operation === 'upsert'
      ) {
        return { valoresDespues: resultado, valoresDespuesMasivos: null };
      }
      if (!OPERACIONES_DML_MASIVAS.has(operation)) {
        return { valoresDespues: null, valoresDespuesMasivos: null };
      }

      const registrosAfectados =
        typeof resultado === 'object' &&
        resultado !== null &&
        'count' in resultado
          ? ((resultado as { count?: unknown }).count ?? null)
          : null;
      const valoresDespuesMasivos = {
        operacion_masiva: operation,
        filtro: argsRecord?.where ?? null,
        datos: argsRecord?.data ?? null,
        registros_afectados: registrosAfectados,
      };
      return { valoresDespues: valoresDespuesMasivos, valoresDespuesMasivos };
    };
    const obtenerAfectado = async (
      model: string,
      registroId: string,
      valoresAntes: Record<string, unknown> | null,
      valoresDespues: unknown
    ): Promise<AfectadoAuditoria | null> => {
      try {
        return await resolverAfectadoAuditoria(
          model,
          registroId,
          valoresAntes,
          valoresDespues,
          buscarEmpleadoDeDerechohabiente
        );
      } catch (error) {
        localLogger.warn(
          `Auditoría: No se pudo determinar el afectado de ${model}`,
          error
        );
        return null;
      }
    };
    const registrarAuditoria = async (
      data: Omit<AuditLogPayload, 'valores_antes' | 'valores_despues'>,
      valoresAntes: Record<string, unknown> | null,
      valoresDespues: unknown,
      valoresDespuesMasivos: Record<string, unknown> | null
    ): Promise<void> => {
      const snapshotAntes = valoresAntes
        ? crearSnapshotAuditoria(
            quitarCamposRelacion(data.tabla_afectada, valoresAntes)
          )
        : null;
      let snapshotDespues: unknown = null;
      if (valoresDespues) {
        const valoresLimpios = valoresDespuesMasivos
          ? quitarCamposRelacionMasiva(
              data.tabla_afectada,
              valoresDespuesMasivos
            )
          : quitarCamposRelacion(data.tabla_afectada, valoresDespues);
        snapshotDespues = crearSnapshotAuditoria(valoresLimpios);
      }

      try {
        await createAuditLog({
          ...data,
          valores_antes: snapshotAntes,
          valores_despues: snapshotDespues,
        });
      } catch (error) {
        localLogger.error(
          `Auditoría: No se pudo registrar la operación ${data.accion} en ${data.tabla_afectada}`,
          error
        );
      }
    };

    const extendedClient = this.$extends({
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            //Omitir tablas de auditoría para evitar recursión infinita
            if (
              !model ||
              TABLAS_EXCLUIDAS_AUDITORIA.has(model) ||
              TABLAS_AUDITORIA_SQL_ATOMICA.has(model)
            ) {
              return query(args);
            }

            const esIndividual = OPERACIONES_DML_INDIVIDUALES.has(operation);
            const esMasiva = OPERACIONES_DML_MASIVAS.has(operation);
            if (!esIndividual && !esMasiva) {
              return query(args);
            }

            const argsRecord =
              typeof args === 'object' && args !== null
                ? (args as Record<string, unknown>)
                : null;
            const valoresAntes = await obtenerValoresAntes(
              model,
              operation,
              argsRecord
            );

            //Ejecutar la consulta original de Prisma
            const resultado: unknown = await query(args);

            const { valoresDespues, valoresDespuesMasivos } =
              obtenerValoresDespues(operation, resultado, argsRecord);

            //Extraer información de auditoría del contexto de la solicitud usando ClsService
            let userId: string | null =
              clsService.get<string | undefined>(CLS_USER_ID) || 'system';
            if (!userId || userId === 'system') userId = null;
            const ipAddress =
              clsService.get<string | undefined>(CLS_IP_ADDRESS) || '127.0.0.1';
            const registroId =
              getId(resultado) ||
              getWhereId(args) ||
              IdentityGenerator.generateId();

            //El afectado es informativo: si no se puede resolver, la auditoría se guarda igual.
            const afectado = await obtenerAfectado(
              model,
              registroId,
              valoresAntes,
              valoresDespues
            );

            //Registrar la operación en la tabla de auditoría
            await registrarAuditoria(
              {
                id: IdentityGenerator.generateId(),
                usuario_id: userId,
                accion: operation.toUpperCase(),
                tabla_afectada: model,
                registro_id: registroId,
                direccion_ip: ipAddress,
                afectado_tipo: afectado?.tipo ?? null,
                afectado_id: afectado?.id ?? null,
              },
              valoresAntes,
              valoresDespues,
              valoresDespuesMasivos
            );

            return resultado;
          },
        },
      },
    });

    //AUD-F2: expone el cliente `tx` a la extensión de auditoría durante cada transacción interactiva.
    const ejecutarTransaccion = extendedClient.$transaction?.bind(extendedClient);
    if (typeof ejecutarTransaccion === 'function') {
      const transaccionConAuditoria = (
        arg: unknown,
        options?: unknown
      ): Promise<unknown> => {
        if (typeof arg !== 'function')
          return ejecutarTransaccion(arg as never, options as never) as Promise<unknown>;
        return ejecutarTransaccion(
          (tx: Prisma.TransactionClient) =>
            ejecutarEnTransaccionAuditoria(tx, () =>
              (arg as (cliente: Prisma.TransactionClient) => Promise<unknown>)(tx)
            ),
          options as never
        ) as Promise<unknown>;
      };
      Object.assign(extendedClient, {
        $transaction: transaccionConAuditoria,
      });
    }

    //Inyectar los métodos de ciclo de vida de NestJS en el cliente extendido para que se ejecuten correctamente
    Object.assign(extendedClient, {
      onModuleInit: () => this.conectarBaseDatos(),
      onModuleDestroy: () => this.desconectarBaseDatos(),
    });

    //Retornar el cliente extendido con auditoría y ciclo de vida integrado
    // Prisma requiere retornar el cliente extendido para conservar los interceptores.
    return extendedClient as unknown as this; // NOSONAR
  }

  //Implementación del ciclo de vida de NestJS para inicializar la conexión a la base de datos
  async onModuleInit() {
    await this.conectarBaseDatos();
  }

  //Cerrar la conexión de forma segura al destruir el módulo
  async onModuleDestroy() {
    await this.desconectarBaseDatos();
  }

  private async conectarBaseDatos(): Promise<void> {
    try {
      await this.$connect();
      this.logger.log(
        'Conexión ACID establecida vía Driver Adapter nativo (pg).'
      );
    } catch (error) {
      this.logger.error(
        'Fallo crítico al inicializar la base de datos.',
        error
      );
      throw error;
    }
  }

  private async desconectarBaseDatos(): Promise<void> {
    await this.$disconnect();
    this.logger.log(
      'Conexiones de base de datos drenadas de forma segura (Graceful Shutdown).'
    );
  }
}

/**
 * Quita las relaciones anidadas (`connect`, `create`...) de los `datos` de una operación masiva
 * antes de guardarla en la auditoría, para que solo queden columnas propias del modelo.
 * @param modelo - Nombre del modelo de Prisma.
 * @param valores - Descripción de la operación masiva (`operacion_masiva`, `filtro`, `datos`...).
 * @returns La descripción con `datos` solo con columnas propias.
 */
function quitarCamposRelacionMasiva(
  modelo: string,
  valores: Record<string, unknown>
): Record<string, unknown> {
  return {
    ...valores,
    datos: quitarCamposRelacionDatos(modelo, valores.datos),
  };
}

/**
 * Función para obtener el ID de un registro a partir de un objeto que puede contener un campo 'id'.
 * Si el objeto no tiene un campo 'id' o si el valor de 'id' no es una cadena, retorna undefined.
 * @param value - El objeto del cual se desea obtener el ID.
 * @returns - El ID del registro si está presente y es una cadena, o undefined si no se puede determinar.
 */
function getId(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('id' in value)) {
    return undefined;
  }

  const id = value.id;
  return typeof id === 'string' ? id : undefined;
}

/**
 * Función para obtener el ID de un registro a partir de los argumentos de una operación de Prisma.
 * Si los argumentos no contienen un objeto 'where' o si el 'where' no tiene un campo 'id', retorna undefined.
 * @param args - Los argumentos de la operación de Prisma, que pueden incluir un objeto 'where' con el ID del registro.
 * @returns - El ID del registro si está presente, o undefined si no se puede determinar.
 */
function getWhereId(args: unknown): string | undefined {
  if (typeof args !== 'object' || args === null || !('where' in args)) {
    return undefined;
  }

  return getId(args.where);
}
