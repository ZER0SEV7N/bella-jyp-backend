import { Test } from '@nestjs/testing';
import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ObtenerDatosReniecUseCase } from '@/modules/RRHH/organizacion/use-cases/empleado/obtenerDatosReniec.useCase';
import { ReniecAdapter } from '@/modules/RRHH/organizacion/services/reniec.adapter';

describe('ObtenerDatosReniecUseCase', () => {
  let useCase: ObtenerDatosReniecUseCase;
  let reniecAdapter: { consultarDni: jest.Mock };

  const dniValido = '70112233';

  beforeEach(async () => {
    reniecAdapter = { consultarDni: jest.fn() };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ObtenerDatosReniecUseCase,
        { provide: ReniecAdapter, useValue: reniecAdapter },
      ],
    }).compile();

    useCase = moduleRef.get(ObtenerDatosReniecUseCase);
  });

  afterEach(() => jest.clearAllMocks());

  describe('cuando el DNI es válido', () => {
    it('Debe retornar nombre y apellidos obtenidos de RENIEC', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      reniecAdapter.consultarDni.mockResolvedValue({
        nombre: 'Carlos Alberto',
        apellido_paterno: 'Mendoza',
        apellido_materno: 'Pérez',
      });

      // Act: ejecutar la operación del componente.
      const result = await useCase.execute(dniValido);

      // Assert: comprobar el resultado y las interacciones.
      expect(result).toEqual({
        nombre: 'Carlos Alberto',
        apellido_paterno: 'Mendoza',
        apellido_materno: 'Pérez',
      });
    });

    it('Debe consultar al adaptador exactamente una vez y con el DNI recibido', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      reniecAdapter.consultarDni.mockResolvedValue({
        nombre: 'Ana',
        apellido_paterno: 'Quispe',
        apellido_materno: 'Rojas',
      });

      // Act: ejecutar la operación del componente.
      await useCase.execute(dniValido);

      // Assert: comprobar el resultado y las interacciones.
      expect(reniecAdapter.consultarDni).toHaveBeenCalledTimes(1);
      expect(reniecAdapter.consultarDni).toHaveBeenCalledWith(dniValido);
    });

    it('Debe exponer únicamente los tres campos esperados', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      reniecAdapter.consultarDni.mockResolvedValue({
        nombre: 'Ana',
        apellido_paterno: 'Quispe',
        apellido_materno: 'Rojas',
        campo_extra: 'no debe salir',
      });

      // Act: ejecutar la operación del componente.
      const result = await useCase.execute(dniValido);

      // Assert: comprobar el resultado y las interacciones.
      expect(Object.keys(result).sort()).toEqual([
        'apellido_materno',
        'apellido_paterno',
        'nombre',
      ]);
    });
  });

  describe('cuando el DNI es inválido', () => {
    it.each([
      ['muy corto (7 dígitos)', '1234567'],
      ['muy largo (9 dígitos)', '123456789'],
      ['con letras', 'abcdefgh'],
      ['mezcla de letras y números', '1234567a'],
      ['con espacios', ' 7011223'],
      ['vacío', ''],
    ])(
      'Debe lanzar BadRequestException si es %s',
      async (_descripcion, dni) => {
        // Arrange: preparar el escenario y los datos de la prueba.
        // Assert: comprobar el resultado y las interacciones.
        await expect(useCase.execute(dni)).rejects.toThrow(BadRequestException);
      }
    );

    it('Debe garantizar que no consulta a RENIEC', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('123')).rejects.toThrow(BadRequestException);

      expect(reniecAdapter.consultarDni).not.toHaveBeenCalled();
      // Act: ejecutar la operación del componente.
    });
  });

  describe('cuando RENIEC falla', () => {
    it('Debe propagar NotFoundException si el DNI no existe', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      reniecAdapter.consultarDni.mockRejectedValue(
        new NotFoundException('No se encontró el DNI en RENIEC.')
      );

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(dniValido)).rejects.toThrow(
        NotFoundException
      );
      // Act: ejecutar la operación del componente.
    });

    it('Debe propagar BadGatewayException si el servicio no está disponible', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      reniecAdapter.consultarDni.mockRejectedValue(
        new BadGatewayException('Servicio de RENIEC no disponible.')
      );

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(dniValido)).rejects.toThrow(
        BadGatewayException
      );
      // Act: ejecutar la operación del componente.
    });
  });
});
