//test/modules/payroll/afp/afp.controller.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AfpController } from '@/modules/nomina/afp/controller/afp.controller';
import { AgregarComisionUseCase } from '@/modules/nomina/afp/use-cases/comision/agregarComision.useCase';
import { ListarComisionesUseCase } from '@/modules/nomina/afp/use-cases/comision/listarComision.useCase';
import { AgregarTipoAfpUseCase } from '@/modules/nomina/afp/use-cases/tipo-afp/agregarTipoAfp.useCase';
import { ListarTiposAfpUseCase } from '@/modules/nomina/afp/use-cases/tipo-afp/listarTipoAfp.useCase';
import type {
  CrearTipoAfpDto,
  CrearComisionDto,
  ListarTiposAfpQueryDto,
  ListarComisionesQueryDto,
} from '@jyp/shared-contracts';

/**
 * Pruebas unitarias exhaustivas para el AfpController, que cubren todos los endpoints HTTP relacionados con aportaciones, comisiones y tipos de AFP.
 * Estas pruebas verifican tanto los casos felices como las excepciones y errores de negocio,
 * asegurando que el controlador maneje correctamente las solicitudes y delegue a los casos de uso correspondientes.
 * Se utilizan mocks para todos los casos de uso inyectados en el controlador,
 * permitiendo simular diferentes escenarios sin depender de la implementación real.
 */
describe('AfpController - Pruebas Unitarias Exhaustivas de Endpoints HTTP', () => {
  let controller: AfpController;

  const mockAgregarComisionUseCase = { execute: jest.fn() };
  const mockListarComisionesUseCase = { listar: jest.fn() };
  const mockAgregarTipoAfpUseCase = { execute: jest.fn() };
  const mockListarTiposAfpUseCase = { listar: jest.fn() };

  const mockAfpId = '018f4a7c-5555-7000-e000-000000000001';
  const mockRegimenId = '018f4a7c-4444-7000-d000-000000000002';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AfpController],
      providers: [
        {
          provide: AgregarComisionUseCase,
          useValue: mockAgregarComisionUseCase,
        },
        {
          provide: ListarComisionesUseCase,
          useValue: mockListarComisionesUseCase,
        },
        { provide: AgregarTipoAfpUseCase, useValue: mockAgregarTipoAfpUseCase },
        { provide: ListarTiposAfpUseCase, useValue: mockListarTiposAfpUseCase },
      ],
    }).compile();

    controller = module.get<AfpController>(AfpController);
  });

  afterEach(() => jest.clearAllMocks());

  describe('Comisiones HTTP Endpoints', () => {
    describe('POST /api/afp/comisiones - agregarComision()', () => {
      const payload: CrearComisionDto = {
        tipo_afp_id: mockAfpId,
        nueva_comision: {
          periodo_inicio: '2026-08-01',
          aporte_obligatorio: 10.0,
          comision_sobre_ra: 1.55,
          prima_seguro: 1.84,
          comision_mixta: 0.78,
        },
      };

      it('Debe crear una nueva comisión de AFP exitosamente', async () => {
        // Arrange: preparar el escenario y los datos de la prueba.
        const mockCreatedComision = {
          id: 'comision-uuid-1',
          afp_id: mockAfpId,
          ...payload.nueva_comision,
        };

        mockAgregarComisionUseCase.execute.mockResolvedValueOnce(
          mockCreatedComision
        );

        // Act: ejecutar la operación del componente.
        const result = await controller.agregarComision(payload);

        // Assert: comprobar el resultado y las interacciones.
        expect(mockAgregarComisionUseCase.execute).toHaveBeenCalledWith(
          payload
        );
        expect(result).toEqual(mockCreatedComision);
      });

      it('Debe propagar NotFoundException si el tipo de AFP no existe', async () => {
        // Arrange: preparar el escenario y los datos de la prueba.
        mockAgregarComisionUseCase.execute.mockRejectedValueOnce(
          new NotFoundException('La AFP seleccionada no existe.')
        );

        // Assert: comprobar el resultado y las interacciones.
        await expect(controller.agregarComision(payload)).rejects.toThrow(
          NotFoundException
        );
        // Act: ejecutar la operación del componente.
      });
    });

    describe('GET /api/afp/comisiones - listarComision()', () => {
      it('Debe listar las comisiones paginadas con filtros vigentes', async () => {
        // Arrange: preparar el escenario y los datos de la prueba.
        const query: ListarComisionesQueryDto = {
          page: 1,
          limit: 10,
          afp_id: mockAfpId,
          solo_vigentes: true,
        };

        const mockResponse = {
          data: [
            {
              id: 'comision-1',
              afp_id: mockAfpId,
              periodo_inicio: new Date('2026-08-01'),
              periodo_final: null,
            },
          ],
          meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
        };

        mockListarComisionesUseCase.listar.mockResolvedValueOnce(mockResponse);

        // Act: ejecutar la operación del componente.
        const result = await controller.listarComision(query);

        // Assert: comprobar el resultado y las interacciones.
        expect(mockListarComisionesUseCase.listar).toHaveBeenCalledWith(query);
        expect(result).toEqual(mockResponse);
      });
    });
  });

  describe('Tipos de AFP HTTP Endpoints', () => {
    describe('POST /api/afp/tipos - asignarTipoAfp()', () => {
      const payload: CrearTipoAfpDto = {
        id_regimen: mockRegimenId,
        nombre: 'AFP HABITAT',
      };

      it('Debe registrar un nuevo tipo de AFP', async () => {
        // Arrange: preparar el escenario y los datos de la prueba.
        const mockCreatedAfp = {
          id: mockAfpId,
          ...payload,
        };

        mockAgregarTipoAfpUseCase.execute.mockResolvedValueOnce(mockCreatedAfp);

        // Act: ejecutar la operación del componente.
        const result = await controller.asignarTipoAfp(payload);

        // Assert: comprobar el resultado y las interacciones.
        expect(mockAgregarTipoAfpUseCase.execute).toHaveBeenCalledWith(payload);
        expect(result).toEqual(mockCreatedAfp);
      });

      it('Debe propagar BadRequestException si el régimen es inválido o no es SPP/AFP', async () => {
        // Arrange: preparar el escenario y los datos de la prueba.
        mockAgregarTipoAfpUseCase.execute.mockRejectedValueOnce(
          new BadRequestException(
            'El régimen seleccionado no corresponde a un sistema AFP.'
          )
        );

        // Assert: comprobar el resultado y las interacciones.
        await expect(controller.asignarTipoAfp(payload)).rejects.toThrow(
          BadRequestException
        );
        // Act: ejecutar la operación del componente.
      });

      it('Debe propagar BadRequestException si el nombre de la AFP ya existe', async () => {
        // Arrange: preparar el escenario y los datos de la prueba.
        mockAgregarTipoAfpUseCase.execute.mockRejectedValueOnce(
          new BadRequestException(
            `Ya existe una AFP registrada con el nombre '${payload.nombre}'.`
          )
        );

        // Assert: comprobar el resultado y las interacciones.
        await expect(controller.asignarTipoAfp(payload)).rejects.toThrow(
          BadRequestException
        );
        // Act: ejecutar la operación del componente.
      });
    });

    describe('GET /api/afp/tipos - listarAfp()', () => {
      it('Debe listar los tipos de AFP paginados', async () => {
        // Arrange: preparar el escenario y los datos de la prueba.
        const query: ListarTiposAfpQueryDto = { page: 1, limit: 10 };
        const mockResponse = {
          data: [
            {
              id: mockAfpId,
              nombre: 'AFP INTEGRA',
              regimen_pension: { nombre: 'SPP (AFP)' },
            },
          ],
          meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
        };

        mockListarTiposAfpUseCase.listar.mockResolvedValueOnce(mockResponse);

        // Act: ejecutar la operación del componente.
        const result = await controller.listarAfp(query);

        // Assert: comprobar el resultado y las interacciones.
        expect(mockListarTiposAfpUseCase.listar).toHaveBeenCalledWith(query);
        expect(result).toEqual(mockResponse);
      });
    });
  });
});
