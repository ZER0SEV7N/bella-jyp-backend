//test/common/prisma/prisma.service.spec.ts
//Pruebas unitarias para el servicio de Prisma
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ClsService } from 'nestjs-cls';

type AuditMiddlewareFn = (params: {
  model: string;
  operation: string;
  args: Record<string, unknown>;
  query: jest.Mock;
}) => Promise<unknown>;

interface MockPrismaExtendsConfig {
  query?: {
    $allModels?: {
      $allOperations?: AuditMiddlewareFn;
    };
  };
}

interface MockedPrismaService {
  onModuleInit: () => Promise<void>;
  onModuleDestroy: () => Promise<void>;
  $connect: jest.Mock;
  $disconnect: jest.Mock;
  audit_log: {
    create: jest.Mock;
  };
  dummy_table: {
    findUnique: jest.Mock;
  };
  derechohabientes: {
    findUnique: jest.Mock;
  };
}

interface AuditLogCallPayload {
  data: {
    valores_despues: {
      id?: string;
      estado_laboral?: string;
      datos?: unknown;
      registros_afectados?: unknown;
    };
  };
}

function obtenerPrimerPayloadAuditoria(
  mockCreate: jest.Mock
): AuditLogCallPayload['data'] {
  const calls = mockCreate.mock.calls as [[AuditLogCallPayload]];
  return calls[0][0].data;
}

//Mock del middleware de auditoría para simular su comportamiento durante las pruebas
let mockAuditMiddleware: AuditMiddlewareFn;

//Mockear los modulos externos de conexion antes de ejecutar las pruebas unitarias
jest.mock('@prisma/client', () => {
  //Cliente transaccional simulado que entrega el mock de $transaction (AUD-F2).
  const txAuditoria = {
    audit_log: { create: jest.fn().mockResolvedValue({}) },
    dummy_table: { findUnique: jest.fn() },
  };
  class MockPrismaClient {
    static __txAuditoria = txAuditoria;
    $connect = jest.fn();
    $disconnect = jest.fn();
    $transaction = jest.fn((callback?: unknown) => {
      if (typeof callback === 'function')
        return (callback as (tx: typeof txAuditoria) => Promise<unknown>)(
          txAuditoria
        );
      return Promise.resolve([]);
    });
    $extends = jest.fn().mockImplementation(function (
      this: Record<string, unknown>,
      config: MockPrismaExtendsConfig
    ) {
      if (config?.query?.$allModels?.$allOperations)
        mockAuditMiddleware = config.query.$allModels.$allOperations;

      // Retornamos un objeto falso que simula tener las tablas para que el middleware no explote
      return Object.assign(this, {
        audit_log: { create: jest.fn() },
        dummy_table: { findUnique: jest.fn() },
      });
    });
  }
  //Modelo de datos mínimo: `empleados` tiene las relaciones `area` y `cargo`.
  const dmmf = {
    datamodel: {
      models: [
        {
          name: 'empleados',
          fields: [
            { name: 'id', kind: 'scalar' },
            { name: 'estado_laboral', kind: 'enum' },
            { name: 'area', kind: 'object' },
            { name: 'cargo', kind: 'object' },
          ],
        },
        {
          name: 'jornada_area',
          fields: [
            { name: 'area_id', kind: 'scalar' },
            { name: 'area', kind: 'object' },
          ],
        },
      ],
    },
  };
  return { PrismaClient: MockPrismaClient, Prisma: { dmmf } };
});

//Mockear 'pg' y '@prisma/adapter-pg' simplemente para que no hagan nada al importarlos
jest.mock('pg', () => ({ Pool: jest.fn() }));
jest.mock('@prisma/adapter-pg', () => ({ PrismaPg: jest.fn() }));

//Describir el bloque de pruebas unitarias para el servicio de Prisma
describe('PrismaService', () => {
  let service: MockedPrismaService;
  let originalEnv: NodeJS.ProcessEnv;

  //Crear un Mock del ClsService para inyectarlo en el PrismaService
  const mockClsService = {
    get: jest.fn(),
    set: jest.fn(),
  };

  beforeEach(async () => {
    originalEnv = process.env;
    process.env = {
      ...originalEnv,
      DATABASE_URL:
        'postgresql://postgres:testpass@localhost:5432/planillas_db_test?schema=public',
      NODE_ENV: 'test',
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrismaService,
        { provide: ClsService, useValue: mockClsService }, //Utiliza el Mock del ClsService en lugar del real
      ],
    }).compile();

    //Obtener la instancia del servicio de Prisma desde el módulo de pruebas
    service = module.get<PrismaService>(
      PrismaService
    ) as unknown as MockedPrismaService;
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    //Restaurar las variables de entorno originales después de cada prueba
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  //==============================================================================
  //PRUEBAS DE CICLO DE VIDA (Arranque y Apagado)
  //==============================================================================
  //Prueba para verificar que el servicio se instancia correctamente
  it('Debe instanciarse correctamente con dependencias simuladas', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Assert: comprobar el resultado y las interacciones.
    expect(service).toBeInstanceOf(PrismaService);
  });

  //Prueba para verificar que el servicio lanza una excepción crítica si no existe DATABASE_URL en el entorno
  it('Debe lanzar una excepcion critica si no existe DATABASE_URL en el entorno', () => {
    // Arrange: Simulamos que DATABASE_URL no está definida
    delete process.env.DATABASE_URL;

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    expect(
      () => new PrismaService(mockClsService as unknown as ClsService)
    ).toThrow(
      'CRITICAL: DATABASE_URL no está definida en el entorno. Verifica tu archivo .env'
    );
  });

  it('Debe inicializar el Pool de PG y conectarse a la DB en onModuleInit', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act
    await service.onModuleInit();

    // Assert: Validamos que llamó a $connect
    expect(service.$connect).toHaveBeenCalledTimes(1);
  });

  it('Debe lanzar un error si falla la conexion inicial onModuleInit', async () => {
    // Arrange
    const mockError = new Error('Database connection failed');
    service.$connect = jest.fn().mockRejectedValue(mockError);

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(service.onModuleInit()).rejects.toThrow(mockError);
  });

  it('Debe desconectarse limpiamente en onModuleDestroy', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act
    await service.onModuleDestroy();

    // Assert: Validamos que llamó a $disconnect
    expect(service.$disconnect).toHaveBeenCalledTimes(1);
  });

  it('Debe configurar los logs en nivel detallado si NODE_ENV es development', () => {
    // Arrange: Forzamos el entorno a development antes de instanciar
    process.env.NODE_ENV = 'development';

    // Act
    const devService = new PrismaService(
      mockClsService as unknown as ClsService
    );

    // Assert: Simplemente validamos que se pudo instanciar correctamente sin errores
    // al pasar por la rama de "development".
    expect(devService).toBeInstanceOf(PrismaService);
  });

  //==============================================================================
  //PRUEBAS DEL MIDDLEWARE DE AUDITORÍA ($extends)
  //==============================================================================
  describe('Middleware de Auditoría (Audit Log)', () => {
    it('Debe ignorar las operaciones de lectura (findMany, findUnique)', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const mockQuery = jest.fn().mockResolvedValue([{ id: 1 }]);

      const result = await mockAuditMiddleware({
        model: 'empleados',
        operation: 'findMany',
        args: {},
        query: mockQuery,
      });

      // Assert: comprobar el resultado y las interacciones.
      expect(result).toEqual([{ id: 1 }]);
      expect(mockQuery).toHaveBeenCalled();
      expect(service.audit_log.create).not.toHaveBeenCalled();
    });

    it('Debe ignorar cambios en las propias tablas de auditoría o tokens', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const mockQuery = jest.fn().mockResolvedValue({ id: 1 });

      await mockAuditMiddleware({
        model: 'audit_log',
        operation: 'create',
        args: {},
        query: mockQuery,
      });

      // Assert: comprobar el resultado y las interacciones.
      expect(service.audit_log.create).not.toHaveBeenCalled();
    });

    it('Debe registrar un INSERT (create) correctamente obteniendo el usuario del CLS', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const mockQuery = jest
        .fn()
        .mockResolvedValue({ id: 'nuevo-registro', nombre: 'Test' });
      mockClsService.get.mockImplementation((key) => {
        if (key === 'CLS_USER_ID') return 'user-123';
        if (key === 'CLS_IP_ADDRESS') return '192.168.1.100';
      });

      await mockAuditMiddleware({
        model: 'area',
        operation: 'create',
        args: { data: { nombre: 'Test' } },
        query: mockQuery,
      });

      // Assert: comprobar el resultado y las interacciones.
      expect(service.audit_log.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            usuario_id: 'user-123',
            accion: 'CREATE',
            tabla_afectada: 'area',
            direccion_ip: '192.168.1.100',
            registro_id: 'nuevo-registro',
            valores_antes: null,
            valores_despues: expect.objectContaining({
              id: 'nuevo-registro',
              nombre: 'Test',
            }) as unknown,
          }) as unknown,
        })
      );
    });

    it('Debe guardar el empleado afectado tomado de empleado_id de la fila', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const mockQuery = jest.fn().mockResolvedValue({
        id: 'contrato-1',
        empleado_id: 'emp-1',
        estado: 'VIGENTE',
      });

      await mockAuditMiddleware({
        model: 'contratos',
        operation: 'create',
        args: { data: { empleado_id: 'emp-1' } },
        query: mockQuery,
      });

      // Assert: comprobar el resultado y las interacciones.
      expect(service.audit_log.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            afectado_tipo: 'empleado',
            afectado_id: 'emp-1',
          }) as unknown,
        })
      );
    });

    it('Debe resolver con una consulta extra el empleado de un documento de derechohabiente', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const mockQuery = jest
        .fn()
        .mockResolvedValue({ id: 'doc-1', derechohabiente_id: 'dh-1' });
      service.derechohabientes = {
        findUnique: jest.fn().mockResolvedValue({ empleado_id: 'emp-9' }),
      };

      await mockAuditMiddleware({
        model: 'derechohabiente_documentos',
        operation: 'create',
        args: { data: { derechohabiente_id: 'dh-1' } },
        query: mockQuery,
      });

      // Assert: comprobar el resultado y las interacciones.
      expect(service.derechohabientes.findUnique).toHaveBeenCalledWith({
        where: { id: 'dh-1' },
        select: { empleado_id: true },
      });
      expect(service.audit_log.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            afectado_tipo: 'empleado',
            afectado_id: 'emp-9',
          }) as unknown,
        })
      );
    });

    it('Debe garantizar que no debería auditar las relaciones de un include, pero sí devolverlas al caso de uso', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const filaConRelaciones = {
        id: 'emp-1',
        estado_laboral: 'LICENCIA',
        area: { id: 'a1', nombre: 'Contabilidad' },
        cargo: { id: 'c1', nombre: 'Contador' },
      };
      const mockQuery = jest.fn().mockResolvedValue(filaConRelaciones);
      service.dummy_table.findUnique.mockResolvedValue({
        id: 'emp-1',
        estado_laboral: 'ACTIVO',
      });

      const resultado = await mockAuditMiddleware({
        model: 'empleados',
        operation: 'update',
        args: {
          where: { id: 'emp-1' },
          data: { estado_laboral: 'LICENCIA' },
          include: { area: true, cargo: true },
        },
        query: mockQuery,
      });

      // Assert: comprobar el resultado y las interacciones.
      expect(resultado).toBe(filaConRelaciones);
      expect(filaConRelaciones.area).toBeDefined();
      const datos = obtenerPrimerPayloadAuditoria(service.audit_log.create);
      expect(datos.valores_despues).toEqual({
        id: 'emp-1',
        estado_laboral: 'LICENCIA',
      });
    });

    it('Debe dejar solo columnas propias en los datos de una operación masiva', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const mockQuery = jest.fn().mockResolvedValue({ count: 2 });

      await mockAuditMiddleware({
        model: 'jornada_area',
        operation: 'createMany',
        args: {
          data: [
            {
              jornada_id: 'j1',
              area_id: 'a1',
              area: { connect: { id: 'a1' } },
            },
            { jornada_id: 'j1', area_id: 'a2' },
          ],
        },
        query: mockQuery,
      });

      const datos = obtenerPrimerPayloadAuditoria(service.audit_log.create);
      // Assert: comprobar el resultado y las interacciones.
      expect(datos.valores_despues.datos).toEqual([
        { jornada_id: 'j1', area_id: 'a1' },
        { jornada_id: 'j1', area_id: 'a2' },
      ]);
      expect(datos.valores_despues.registros_afectados).toBe(2);
    });

    it('Debe intentar capturar el estado previo antes de un UPDATE', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const mockQuery = jest
        .fn()
        .mockResolvedValue({ id: 'reg-1', nombre: 'Nuevo Nombre' });

      // Simulamos que Prisma encuentra el estado previo
      service.dummy_table.findUnique.mockResolvedValue({
        id: 'reg-1',
        nombre: 'Viejo Nombre',
      });

      await mockAuditMiddleware({
        model: 'dummy_table',
        operation: 'update',
        args: { where: { id: 'reg-1' }, data: { nombre: 'Nuevo Nombre' } },
        query: mockQuery,
      });

      // Assert: comprobar el resultado y las interacciones.
      expect(service.dummy_table.findUnique).toHaveBeenCalled();

      // Verificamos que se guardó el "Antes" y el "Después"
      expect(service.audit_log.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            accion: 'UPDATE',
            valores_antes: expect.objectContaining({
              id: 'reg-1',
              nombre: 'Viejo Nombre',
            }) as unknown,
            valores_despues: expect.objectContaining({
              id: 'reg-1',
              nombre: 'Nuevo Nombre',
            }) as unknown,
          }) as unknown,
        })
      );
    });

    it('Debe escribir la auditoría con el cliente tx dentro de una transacción interactiva (AUD-F2)', async () => {
      // Arrange: el mock de $transaction entrega un cliente transaccional con su propio audit_log.
      const txAuditoria = (
        PrismaClient as unknown as {
          __txAuditoria: {
            audit_log: { create: jest.Mock };
            dummy_table: { findUnique: jest.Mock };
          };
        }
      ).__txAuditoria;
      txAuditoria.audit_log.create.mockClear();
      const mockQuery = jest.fn().mockResolvedValue({ id: 'reg-1' });
      let resultado: unknown;

      // Act: ejecutar la extensión dentro del callback de la transacción.
      await (
        service as unknown as {
          $transaction: (
            callback: () => Promise<unknown>
          ) => Promise<unknown>;
        }
      ).$transaction(async () => {
        resultado = await mockAuditMiddleware({
          model: 'dummy_table',
          operation: 'create',
          args: {},
          query: mockQuery,
        });
        return resultado;
      });

      // Assert: el registro se escribe en tx y no en el cliente base.
      expect(resultado).toEqual({ id: 'reg-1' });
      expect(txAuditoria.audit_log.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ tabla_afectada: 'dummy_table' }),
        })
      );
      expect(service.audit_log.create).not.toHaveBeenCalled();
    });

    it('Debe garantizar que no debe interrumpir la operación si la auditoría falla', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const mockQuery = jest.fn().mockResolvedValue({ id: 'exito' });
      // Simulamos que la tabla de auditoría se cayó y da error
      service.audit_log.create.mockRejectedValue(
        new Error('Fallo al guardar log')
      );

      // Act: Ejecutamos el middleware
      const result = await mockAuditMiddleware({
        model: 'area',
        operation: 'create',
        args: {},
        query: mockQuery,
      });

      // Assert: La operación principal (el query real) debió retornar con éxito a pesar del fallo del log
      expect(result).toEqual({ id: 'exito' });
    });
  });
});
