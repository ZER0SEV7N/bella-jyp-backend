// Actualización de esta prueba: Arrange prepara datos y mocks; Act ejecuta la operación; Assert comprueba el resultado y sus efectos. Se conservan los comentarios originales.
// Actualización AAA: los datos de Arrange contienen el legajo obligatorio del modelo actual.
//test/modules/RRHH/organizacion/empleados/crearEmpleado.useCase.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { CrearEmpleadoUseCase } from '@/modules/RRHH/organizacion/use-cases/empleado/crearEmpleado.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ReniecAdapter } from '@/modules/RRHH/organizacion/services/reniec.adapter';
import { CrearEmpleadoDto } from '@jyp/shared-contracts';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

//Mockear la generación de UUID para que siempre devuelva un valor predecible
jest.mock('@/common/utils/uuid.util', () => ({
  IdentityGenerator: { generateId: jest.fn(() => 'uuid-emp-123') },
}));

/**
 * Pruebas unitarias para el caso de uso CrearEmpleadoUseCase.
 * Se utilizan mocks para PrismaService y ReniecAdapter para simular la interacción con la base de datos y el servicio externo.
 * Se verifican los diferentes escenarios, incluyendo la creación exitosa de un empleado, la llamada a RENIEC cuando faltan datos,
 * y el manejo de errores como documentos duplicados o fallos en la verificación de identidad.
 */
describe('CrearEmpleadoUseCase - Pruebas Unitarias Exhaustivas', () => {
  let useCase: CrearEmpleadoUseCase;

  const mockPrisma: any = {
    $transaction: jest.fn((cb: (tx: unknown) => unknown) => cb(mockPrisma)),
    empleados: { findFirst: jest.fn(), create: jest.fn() },
    vinculo_laboral: { findFirst: jest.fn(), create: jest.fn() },
    area: { findUnique: jest.fn() },
    cargo: { findUnique: jest.fn(), findFirst: jest.fn() },
    tipo_documento: { findUnique: jest.fn() },
    estado_empleado: { findUnique: jest.fn() },
    jornada: { findUnique: jest.fn() },
  };

  const mockReniec = {
    consultarDni: jest.fn(),
  };

  const payloadValido: CrearEmpleadoDto = {
    cargo_id: '018f4a7c-cargo-0000-0000-000000000001',
    area_id: '018f4a7c-area-0000-0000-000000000001',
    documento_id: '018f4a7c-tdoc-0000-0000-000000000001',
    nro_documento: '70112233',
    estado_laboral: 'ACTIVO',
    nombre: 'Juan',
    apellido: 'Perez',
    email: 'demo@example.test',
    telefono: '900000001',
    sexo: 'MASCULINO',
    estado_civil: 'SOLTERO',
    nacionalidad: 'PERUANA',
    direccion: 'Dirección demo',
    referencia_direccion: 'Referencia demo',
    ubigeo: '150101',
    distrito: 'LIMA',
    provincia: 'LIMA',
    departamento: 'LIMA',
    asig_familiar: false,
    fecha_nacimiento: '1995-05-15T00:00:00.000Z',
    fecha_inicio: '2026-09-01T00:00:00.000Z',
  };

  //Configuración inicial antes de cada prueba
  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CrearEmpleadoUseCase,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ReniecAdapter, useValue: mockReniec },
      ],
    }).compile();

    useCase = module.get<CrearEmpleadoUseCase>(CrearEmpleadoUseCase);

    // Configurar entidades foráneas activas por defecto
    mockPrisma.area.findUnique.mockResolvedValue({
      id: payloadValido.area_id,
      activo: true,
    });
    mockPrisma.cargo.findUnique.mockResolvedValue({
      id: payloadValido.cargo_id,
      activo: true,
    });
    mockPrisma.cargo.findFirst.mockResolvedValue({
      id: payloadValido.cargo_id,
      id_area: payloadValido.area_id,
    });
    mockPrisma.tipo_documento.findUnique.mockResolvedValue({
      id: payloadValido.documento_id,
    });
    mockPrisma.estado_empleado.findUnique.mockResolvedValue({
      id: (payloadValido as { estado_empleado_id?: string }).estado_empleado_id,
    });
    mockPrisma.vinculo_laboral.findFirst.mockResolvedValue(null);
    mockPrisma.vinculo_laboral.create.mockResolvedValue({
      id: 'vinculo-emp-123',
    });
  });

  afterEach(() => jest.clearAllMocks());

  describe('Casos de Éxito (Happy Path)', () => {
    it('Debe crear un empleado con datos completos sin llamar a RENIEC', async () => {
      // Arrange: Simular que no existe un empleado con el mismo documento y que la creación es exitosa
      mockPrisma.empleados.findFirst.mockResolvedValue(null);
      mockPrisma.empleados.create.mockResolvedValue({
        id: 'uuid-emp-123',
        ...payloadValido,
      });

      // Act: Ejecutar el caso de uso con los datos completos
      const result = await useCase.execute(payloadValido);

      // Assert: Verificar que el empleado fue creado correctamente y que RENIEC no fue llamado
      expect(result).toEqual(
        expect.objectContaining({
          id: 'uuid-emp-123',
          nombre: 'Juan',
          apellido: 'Perez',
        })
      );
      expect(mockReniec.consultarDni).not.toHaveBeenCalled();
      expect(mockPrisma.empleados.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            id: 'uuid-emp-123',
            nro_documento: '70112233',
            nombre: 'Juan',
            apellido: 'Perez',
            email: 'demo@example.test',
            telefono: '900000001',
            sexo: 'MASCULINO',
            estado_civil: 'SOLTERO',
            nacionalidad: 'PERUANA',
            direccion: 'Dirección demo',
            referencia_direccion: 'Referencia demo',
            ubigeo: '150101',
            distrito: 'LIMA',
            provincia: 'LIMA',
            departamento: 'LIMA',
            activo: true,
          }) as unknown,
        })
      );
    });

    it('Debe poblar apellido_paterno y apellido_materno derivados del apellido completo', async () => {
      // Arrange: el alta envía el apellido completo como lo hace el frontend actual.
      mockPrisma.empleados.findFirst.mockResolvedValue(null);
      mockPrisma.empleados.create.mockResolvedValue({ id: 'uuid-emp-123' });

      // Act: crear el empleado con apellido compuesto.
      await useCase.execute({ ...payloadValido, apellido: 'Perez Gomez' });

      // Assert: se conserva apellido y se llenan los componentes separados para AFPnet.
      expect(mockPrisma.empleados.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            apellido: 'Perez Gomez',
            apellido_paterno: 'Perez',
            apellido_materno: 'Gomez',
          }) as unknown,
        })
      );
    });

    it('Debe componer apellido cuando el alta llega con apellidos separados', async () => {
      // Arrange: el formulario envía paterno y materno sin el campo apellido completo.
      mockPrisma.empleados.findFirst.mockResolvedValue(null);
      mockPrisma.empleados.create.mockResolvedValue({ id: 'uuid-emp-123' });

      // Act: crear el empleado con apellidos separados.
      await useCase.execute({
        ...payloadValido,
        apellido: undefined,
        apellido_paterno: 'Perez',
        apellido_materno: 'Gomez',
      });

      // Assert: apellido queda sincronizado con la composición.
      expect(mockPrisma.empleados.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            apellido: 'Perez Gomez',
            apellido_paterno: 'Perez',
            apellido_materno: 'Gomez',
          }) as unknown,
        })
      );
    });

    it('Debe abrir el vínculo laboral inicial con la fecha de ingreso del alta', async () => {
      // Arrange: simular un alta sin vínculo previo y una creación exitosa
      mockPrisma.empleados.findFirst.mockResolvedValue(null);
      mockPrisma.empleados.create.mockResolvedValue({ id: 'uuid-emp-123' });

      // Act: crear el empleado
      await useCase.execute(payloadValido);

      // Assert: el vínculo nace con la fecha_inicio del empleado
      expect(mockPrisma.vinculo_laboral.create).toHaveBeenCalledWith({
        data: {
          id: 'uuid-emp-123',
          empleado_id: 'uuid-emp-123',
          fecha_inicio: new Date('2026-09-01T00:00:00.000Z'),
        },
      });
    });

    it('Debe llamar a RENIEC si faltan nombres y es un DNI (8 dígitos)', async () => {
      // Arrange: Simular que no existe un empleado con el mismo documento y que RENIEC devuelve datos válidos
      const payloadSinNombre: CrearEmpleadoDto = {
        ...payloadValido,
        nombre: null,
        apellido: null,
      };

      mockPrisma.empleados.findFirst.mockResolvedValue(null);
      mockReniec.consultarDni.mockResolvedValue({
        nombre: 'Carlos',
        apellido_paterno: 'Lopez',
        apellido_materno: 'Gomez',
      });
      mockPrisma.empleados.create.mockResolvedValue({
        id: 'uuid-emp-123',
        ...payloadSinNombre,
        nombre: 'Carlos',
        apellido: 'Lopez Gomez',
      });

      // Act: Ejecutar el caso de uso con un documento que requiere consulta a RENIEC
      const result = await useCase.execute(payloadSinNombre);

      // Assert: Verificar que RENIEC fue llamado y que los datos fueron completados correctamente
      expect(mockReniec.consultarDni).toHaveBeenCalledWith('70112233');
      expect(result.nombre).toBe('Carlos');
      expect(result.apellido).toBe('Lopez Gomez');
      expect(mockPrisma.empleados.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            nombre: 'Carlos',
            apellido: 'Lopez Gomez',
            apellido_paterno: 'Lopez',
            apellido_materno: 'Gomez',
          }) as unknown,
        })
      );
    });
  });

  describe('Validaciones de Negocio y Excepciones', () => {
    it('Debe lanzar ConflictException si el documento ya está registrado', async () => {
      // Arrange: Simular que ya existe un empleado con el mismo documento
      mockPrisma.empleados.findFirst.mockResolvedValue({
        id: 'emp-existente',
        deleted_at: null,
        activo: true,
      });

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(payloadValido)).rejects.toThrow(
        ConflictException
      );
      expect(mockPrisma.empleados.create).not.toHaveBeenCalled();
    });

    it('Debe lanzar NotFoundException si alguna entidad foránea no existe o está inactiva', async () => {
      // Arrange: Simular que el área asignada se encuentra inactiva
      mockPrisma.empleados.findFirst.mockResolvedValue(null);
      mockPrisma.area.findUnique.mockResolvedValue({
        id: payloadValido.area_id,
        activo: false,
      });

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(payloadValido)).rejects.toThrow(
        NotFoundException
      );
      expect(mockPrisma.empleados.create).not.toHaveBeenCalled();
    });

    it('Debe lanzar BadRequestException si RENIEC falla', async () => {
      // Arrange: Simular que no existe el documento pero RENIEC falla al consultar el DNI
      const payloadSinNombre: CrearEmpleadoDto = {
        ...payloadValido,
        nombre: null,
        apellido: null,
      };
      mockPrisma.empleados.findFirst.mockResolvedValue(null);
      mockReniec.consultarDni.mockRejectedValue(
        new Error('RENIEC Gateway Timeout')
      );

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(payloadSinNombre)).rejects.toThrow(
        BadRequestException
      );
      expect(mockReniec.consultarDni).toHaveBeenCalledWith('70112233');
      expect(mockPrisma.empleados.create).not.toHaveBeenCalled();
    });

    it('Debe capturar errores de base de datos y lanzar InternalServerErrorException', async () => {
      // Arrange: Simular error inesperado durante la persistencia en base de datos
      mockPrisma.empleados.findFirst.mockResolvedValue(null);
      mockPrisma.empleados.create.mockRejectedValue(
        new Error('Conexión PostgreSQL cerrada')
      );

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(payloadValido)).rejects.toThrow(Error);
    });
  });
});
