//test/modules/RRHH/contrato/crearContrato.useCase.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import {
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { CrearContratoUseCase } from '@/modules/RRHH/contrato/use-cases/crearContrato.useCase';
import { CrearContratoDto } from '@jyp/shared-contracts';
import { IdentityGenerator } from '@/common/utils/uuid.util';

/**
 * Pruebas unitarias para el caso de uso CrearContratoUseCase
 * Contiene pruebas exhaustivas para verificar el comportamiento del caso de uso de creación de contratos en el módulo de RRHH.
 * Se encarga de probar la lógica de negocio para crear un contrato en la base de datos utilizando Prisma.
 * Incluye pruebas para verificar la existencia del empleado, la validez del estado del contrato, la correcta creación y el manejo de errores.
 * En caso de error, lanza una excepción interna del servidor con un mensaje descriptivo.
 */
describe('CrearContratoUseCase - Pruebas Unitarias Exhaustivas', () => {
  let useCase: CrearContratoUseCase;
  let prismaService: PrismaService;

  const mockEmpleadoId = '018f4a3c-7b2a-7123-8901-0123456789ab';
  const mockEstadoId = '018f4a3c-7b2a-7123-8901-0123456789ac';

  //DTO de prueba para crear un contrato
  const dtoCrear: CrearContratoDto = {
    empleado_id: mockEmpleadoId,
    tipo_modalidad: 'PLAZO_FIJO',
    fecha_inicio: '2026-09-01',
    fecha_fin: '2027-02-28',
    observacion: 'Contrato laboral inicial',
  };

  //Mock del servicio Prisma para simular la interacción con la base de datos
  const mockPrismaService: any = {
    $transaction: jest.fn((cb: (tx: unknown) => unknown) =>
      cb(mockPrismaService)
    ),
    empleados: { findUnique: jest.fn() },
    estado_contrato: { findUnique: jest.fn() },
    contratos: { findFirst: jest.fn(), create: jest.fn() },
  };

  //Configuración del módulo de pruebas antes de cada prueba
  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CrearContratoUseCase,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    useCase = module.get<CrearContratoUseCase>(CrearContratoUseCase);
    prismaService = module.get<PrismaService>(PrismaService);
    mockPrismaService.$transaction.mockImplementation((cb: any) =>
      cb(mockPrismaService)
    );
    mockPrismaService.contratos.findFirst.mockResolvedValue(null);
  });

  afterEach(() => jest.clearAllMocks());

  describe('execute()', () => {
    it('Debe registrar un contrato correctamente asignando un UUIDv7', async () => {
      // Arrange: Configuración de los mocks para simular la existencia del empleado y el estado del contrato
      mockPrismaService.empleados.findUnique.mockResolvedValue({
        id: mockEmpleadoId,
        activo: true,
        deleted_at: null,
      });
      mockPrismaService.estado_contrato.findUnique.mockResolvedValue({
        id: mockEstadoId,
        nombre: 'ACTIVO',
      });

      //Simular la creación del contrato y generar un UUIDv7 para el contrato
      const uuidGenerado = IdentityGenerator.generateId();
      mockPrismaService.contratos.create.mockImplementation(({ data }) =>
        Promise.resolve({ ...data, id: uuidGenerado })
      );

      // Act: Ejecutar el caso de uso para crear un contrato
      const result = await useCase.execute(
        dtoCrear,
        'https://s3.jyp.com/temp.pdf'
      );

      // Assert: Verificar que los métodos de Prisma se llamaron con los parámetros correctos y que el resultado contiene un ID
      expect(prismaService.empleados.findUnique).toHaveBeenCalledWith({
        where: { id: mockEmpleadoId, deleted_at: null },
        select: { id: true, activo: true, deleted_at: true },
      });
      // El estado se guarda como enum; no se consulta la tabla de catálogo retirada.
      expect(
        mockPrismaService.estado_contrato.findUnique
      ).not.toHaveBeenCalled();
      expect(prismaService.contratos.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            empleado_id: mockEmpleadoId,
            estado: 'VIGENTE',
            url: 'https://s3.jyp.com/temp.pdf',
          }),
        })
      );
      expect(result).toHaveProperty('id');
    });

    it('Debe lanzar NotFoundException si el empleado especificado no existe en la BD', async () => {
      // Arrange: Configuración del mock para simular que el empleado no existe
      mockPrismaService.empleados.findUnique.mockResolvedValue(null);

      // Act: Ejecutar el caso de uso para crear un contrato
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(dtoCrear)).rejects.toThrow(
        NotFoundException
      );
      await expect(useCase.execute(dtoCrear)).rejects.toMatchObject({
        response: expect.objectContaining({
          detail: 'No se encontró un empleado activo con el ID proporcionado.',
        }),
      });
    });

    it('Debe utilizar el enum VIGENTE sin depender del catálogo retirado', async () => {
      // Arrange: Configuración del mock para simular que el empleado existe pero el estado del contrato no
      mockPrismaService.empleados.findUnique.mockResolvedValue({
        id: mockEmpleadoId,
        activo: true,
        deleted_at: null,
      });
      mockPrismaService.estado_contrato.findUnique.mockResolvedValue(null);

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      // Actualización: el estado ya no es una llave foránea; se verifica el valor que se guarda.
      mockPrismaService.contratos.create.mockImplementation(({ data }) =>
        Promise.resolve(data)
      );
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(dtoCrear)).resolves.toMatchObject({
        estado: 'VIGENTE',
      });
    });

    it('Debe validar que CON-F1: Debe lanzar ConflictException si el colaborador ya tiene un contrato VIGENTE', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      mockPrismaService.empleados.findUnique.mockResolvedValue({
        id: mockEmpleadoId,
        activo: true,
        deleted_at: null,
      });
      mockPrismaService.contratos.findFirst.mockResolvedValue({
        id: 'contrato-vigente-1',
      });

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(dtoCrear)).rejects.toThrow(
        ConflictException
      );
      expect(mockPrismaService.contratos.create).not.toHaveBeenCalled();
    });

    it('Debe rechazar una modalidad fuera del catálogo antes de consultar la BD', async () => {
      // Arrange
      const dtoInvalido = {
        ...dtoCrear,
        tipo_modalidad: 'INDETERMINADO',
      } as CrearContratoDto;

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(dtoInvalido)).rejects.toThrow(
        BadRequestException
      );
      expect(mockPrismaService.empleados.findUnique).not.toHaveBeenCalled();
      expect(mockPrismaService.contratos.create).not.toHaveBeenCalled();
    });

    it('Debe rechazar la creación si falta la modalidad', async () => {
      // Arrange
      const dtoSinModalidad = {
        ...dtoCrear,
        tipo_modalidad: undefined,
      } as unknown as CrearContratoDto;

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(dtoSinModalidad)).rejects.toThrow(
        BadRequestException
      );
      expect(mockPrismaService.empleados.findUnique).not.toHaveBeenCalled();
    });

    it('Debe permitir un contrato INDEFINIDO sin fecha de fin', async () => {
      // Arrange
      mockPrismaService.empleados.findUnique.mockResolvedValue({
        id: mockEmpleadoId,
        activo: true,
        deleted_at: null,
      });
      mockPrismaService.contratos.create.mockImplementation(({ data }) =>
        Promise.resolve(data)
      );
      const dtoIndefinido = {
        ...dtoCrear,
        tipo_modalidad: 'INDEFINIDO',
        fecha_fin: null,
      } as unknown as CrearContratoDto;

      // Act
      const result = await useCase.execute(dtoIndefinido);

      // Assert
      expect(result.tipo_modalidad).toBe('INDEFINIDO');
      expect(result.fecha_fin).toBeNull();
    });

    it('Debe rechazar un INDEFINIDO con fecha de fin', async () => {
      // Arrange
      const dtoIndefinidoConFin = {
        ...dtoCrear,
        tipo_modalidad: 'INDEFINIDO',
      } as CrearContratoDto;

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(dtoIndefinidoConFin)).rejects.toThrow(
        BadRequestException
      );
      expect(mockPrismaService.contratos.create).not.toHaveBeenCalled();
    });

    it('Debe rechazar una modalidad a plazo sin fecha de fin', async () => {
      // Arrange
      const dtoSinFin = { ...dtoCrear, fecha_fin: null } as CrearContratoDto;

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(dtoSinFin)).rejects.toThrow(
        BadRequestException
      );
      expect(mockPrismaService.contratos.create).not.toHaveBeenCalled();
    });
  });
});
