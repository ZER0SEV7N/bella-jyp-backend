import { Test, TestingModule } from '@nestjs/testing';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';
import { AuditController } from '@/modules/core/audit/controller/audit.controller';
import { ObtenerLogsUseCase } from '@/modules/core/audit/use-cases/obtenerLogs.useCase';
import { ObtenerHistorialUseCase } from '@/modules/core/audit/use-cases/obtenerHistorial.useCase';
import { ListarActividadUseCase } from '@/modules/core/audit/use-cases/listarActividad.useCase';
import { ObtenerActividadPorIdUseCase } from '@/modules/core/audit/use-cases/obtenerActividadPorId.useCase';
import { ListarLineaTiempoAfectadoUseCase } from '@/modules/core/audit/use-cases/listarLineaTiempoAfectado.useCase';
import { ObtenerAuditQueryDto } from '@jyp/shared-contracts';
import type { FastifyRequest } from 'fastify';

describe('AuditController - Capa HTTP y Mapeo de Parámetros', () => {
  let controller: AuditController;

  const mockObtenerLogsUseCase = { execute: jest.fn() };
  const mockObtenerHistorialUseCase = { obtenerHistorialRegistro: jest.fn() };
  const mockListarActividadUseCase = { execute: jest.fn() };
  const mockObtenerActividadPorIdUseCase = { execute: jest.fn() };
  const mockListarLineaTiempoAfectadoUseCase = { execute: jest.fn() };
  const mockRequest = {
    user: { id: 'rrhh-uuid-1', rol: 'RRHH' },
  } as unknown as FastifyRequest & { user: { id: string; rol: string } };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuditController],
      providers: [
        { provide: ObtenerLogsUseCase, useValue: mockObtenerLogsUseCase },
        {
          provide: ObtenerHistorialUseCase,
          useValue: mockObtenerHistorialUseCase,
        },
        {
          provide: ListarActividadUseCase,
          useValue: mockListarActividadUseCase,
        },
        {
          provide: ObtenerActividadPorIdUseCase,
          useValue: mockObtenerActividadPorIdUseCase,
        },
        {
          provide: ListarLineaTiempoAfectadoUseCase,
          useValue: mockListarLineaTiempoAfectadoUseCase,
        },
      ],
    }).compile();

    controller = module.get<AuditController>(AuditController);

    jest.clearAllMocks();
  });

  describe('GET /api/audit/logs - obtenerLogs', () => {
    it('Debe delegar la consulta de logs al UseCase pasando los queryParams y el usuario autenticado', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const queryParams: ObtenerAuditQueryDto = {
        page: 2,
        limit: 25,
        tabla_afectada: 'contratos',
        accion: 'UPDATE',
      };

      const mockRequest = {
        user: { id: 'admin-uuid-1', rol: 'ADMIN' },
      } as unknown as FastifyRequest & { user: { id: string; rol: string } };

      const mockResponse = {
        data: [{ id: 'log-1' }],
        meta: { total: 1, page: 2, limit: 25, totalPages: 1 },
      };

      mockObtenerLogsUseCase.execute.mockResolvedValue(mockResponse);

      const result = await controller.obtenerLogs(queryParams, mockRequest);

      // Assert: comprobar el resultado y las interacciones.
      expect(mockObtenerLogsUseCase.execute).toHaveBeenCalledWith(
        queryParams,
        mockRequest.user
      );
      expect(result).toEqual(mockResponse);
    });
  });

  describe('Superficie HTTP de auditoría', () => {
    it('Debe mantener la auditoría como solo lectura y no exponer POST /logs', () => {
      // Arrange: métodos públicos registrados en el controlador.
      const prototipo = AuditController.prototype as unknown as Record<
        string,
        object
      >;
      const metodos = Object.getOwnPropertyNames(prototipo).filter(
        (nombre) => nombre !== 'constructor'
      );

      // Act: buscar métodos anotados como POST.
      const rutasPost = metodos.filter(
        (nombre) =>
          Reflect.getMetadata(METHOD_METADATA, prototipo[nombre]) ===
          RequestMethod.POST
      );

      // Assert: la escritura de auditoría no se expone por HTTP (AUD-F6).
      expect(rutasPost).toEqual([]);
      expect(prototipo.registrarAuditoria).toBeUndefined();
    });
  });

  describe('Vista asistida de actividad', () => {
    it('Debe validar que GET /actividad debe delegar la consulta validada y el usuario autenticado', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const query = { page: 1, limit: 50, afectado_tipo: 'empleado' as const };
      const respuesta = {
        data: [],
        meta: { total: 0, page: 1, limit: 50, totalPages: 0 },
      };
      mockListarActividadUseCase.execute.mockResolvedValue(respuesta);

      const result = await controller.listarActividad(query, mockRequest);

      // Assert: comprobar el resultado y las interacciones.
      expect(mockListarActividadUseCase.execute).toHaveBeenCalledWith(
        query,
        mockRequest.user
      );
      expect(result).toEqual(respuesta);
    });

    it('Debe validar que GET /actividad/:id debe pasar solo el id validado al caso de uso', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const id = '018f4a3c-7b2a-7123-8901-0123456789ae';
      mockObtenerActividadPorIdUseCase.execute.mockResolvedValue({
        id,
        cambios: [],
      });

      const result = await controller.obtenerActividadPorId(
        { id },
        mockRequest
      );

      // Assert: comprobar el resultado y las interacciones.
      expect(mockObtenerActividadPorIdUseCase.execute).toHaveBeenCalledWith(
        id,
        mockRequest.user
      );
      expect(result).toEqual({ id, cambios: [] });
    });

    it('Debe validar que GET /afectados/:tipo/:id debe delegar parámetros, consulta y usuario', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const params = {
        tipo: 'empleado' as const,
        id: '018f4a3c-7b2a-7123-8901-0123456789ae',
      };
      const query = { page: 1, limit: 20 };
      mockListarLineaTiempoAfectadoUseCase.execute.mockResolvedValue({
        data: [],
      });

      await controller.listarLineaTiempoAfectado(params, query, mockRequest);

      // Assert: comprobar el resultado y las interacciones.
      expect(mockListarLineaTiempoAfectadoUseCase.execute).toHaveBeenCalledWith(
        params,
        query,
        mockRequest.user
      );
    });
  });
});
