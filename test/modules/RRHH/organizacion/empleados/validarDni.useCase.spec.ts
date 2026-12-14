import { Test } from '@nestjs/testing';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ValidarDniUseCase } from '@/modules/RRHH/organizacion/use-cases/empleado/validarDni.useCase'; // ajusta el nombre/ruta de tu archivo

describe('ValidarDniUseCase', () => {
  let useCase: ValidarDniUseCase;
  let prisma: { empleados: { findUnique: jest.Mock } };

  const dni = '70112233';

  beforeEach(async () => {
    prisma = { empleados: { findUnique: jest.fn() } };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ValidarDniUseCase,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    useCase = moduleRef.get(ValidarDniUseCase);
  });

  afterEach(() => jest.clearAllMocks());

  describe('cuando no existe un empleado con el DNI', () => {
    it('Debe retornar { disponible: true }', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      prisma.empleados.findUnique.mockResolvedValue(null);

      // Act: ejecutar la operación del componente.
      const result = await useCase.execute(dni);

      // Assert: comprobar el resultado y las interacciones.
      expect(result).toEqual({ disponible: true });
    });

    it('Debe garantizar que no incluye la clave empleado en la respuesta', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      prisma.empleados.findUnique.mockResolvedValue(null);

      // Act: ejecutar la operación del componente.
      const result = await useCase.execute(dni);

      // Assert: comprobar el resultado y las interacciones.
      expect(result).not.toHaveProperty('empleado');
    });
  });

  describe('cuando ya existe un empleado con el DNI', () => {
    it('Debe retornar disponible false con los datos del empleado anidados', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const empleado = {
        id: '018f4a7c-1111-7000-aaaa-000000000001',
        activo: true,
        estado_laboral: 'ACTIVO',
      };
      prisma.empleados.findUnique.mockResolvedValue(empleado);

      // Act: ejecutar la operación del componente.
      const result = await useCase.execute(dni);

      // Assert: comprobar el resultado y las interacciones.
      expect(result).toEqual({ disponible: false, empleado });
    });

    it('Debe validar que también marca como no disponible a un empleado inactivo (para poder reactivarlo)', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const empleado = {
        id: '018f4a7c-1111-7000-aaaa-000000000002',
        activo: false,
        estado_laboral: 'CESADO',
      };
      prisma.empleados.findUnique.mockResolvedValue(empleado);

      // Act: ejecutar la operación del componente.
      const result = await useCase.execute(dni);

      // Assert: comprobar el resultado y las interacciones.
      expect(result).toEqual({ disponible: false, empleado });
    });
  });

  describe('consulta a la base de datos', () => {
    it('Debe buscar por nro_documento y selecciona solo id, activo y estado_laboral', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      prisma.empleados.findUnique.mockResolvedValue(null);

      // Act: ejecutar la operación del componente.
      await useCase.execute(dni);

      // Assert: comprobar el resultado y las interacciones.
      expect(prisma.empleados.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.empleados.findUnique).toHaveBeenCalledWith({
        where: { nro_documento: dni },
        select: { id: true, activo: true, estado_laboral: true },
      });
    });

    it('Debe propagar el error si la base de datos falla', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      prisma.empleados.findUnique.mockRejectedValue(new Error('DB caída'));

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(dni)).rejects.toThrow('DB caída');
      // Act: ejecutar la operación del componente.
    });
  });
});
