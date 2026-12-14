//test/modules/RRHH/organizacion/empleados/validacionesEmpleado.spec.ts
import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { encontrarIdentidad } from '@/modules/RRHH/organizacion/use-cases/empleado/helper/validacionesEmpleado';

/**
 * Pruebas de `encontrarIdentidad`: valida el formato del DNI antes de llamar a RENIEC y conserva
 * los errores HTTP del adaptador (404 del proveedor y 503 por configuración) en lugar de
 * convertirlos en un 400 genérico (EMP-F9).
 */
describe('encontrarIdentidad - Validación de DNI antes de RENIEC', () => {
  const adapter = { consultarDni: jest.fn() };

  // FIRST: cada prueba parte de mocks limpios.
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('Debe consultar RENIEC con un DNI de 8 dígitos cuando faltan nombre y apellido', async () => {
    // Arrange: el proveedor devuelve los nombres del ciudadano.
    adapter.consultarDni.mockResolvedValue({
      nombre: 'Ana',
      apellido_paterno: 'Quispe',
      apellido_materno: 'Rojas',
    });

    // Act: resolver la identidad de un DNI válido.
    const resultado = await encontrarIdentidad(adapter as never, '70112233');

    // Assert: se consulta una sola vez y se combinan los apellidos.
    expect(adapter.consultarDni).toHaveBeenCalledWith('70112233');
    expect(resultado).toEqual({ nombre: 'Ana', apellido: 'Quispe Rojas' });
  });

  it('Debe ignorar un documento de 8 caracteres que no sea numérico y no llamar a RENIEC', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: un documento como `../a?b=c` tiene 8 caracteres pero no es un DNI.
    const resultado = await encontrarIdentidad(adapter as never, '../a?b=c');

    // Assert: no llega al proveedor y se respeta lo enviado (sin datos).
    expect(adapter.consultarDni).not.toHaveBeenCalled();
    expect(resultado).toEqual({ nombre: null, apellido: null });
  });

  it('Debe propagar el 404 del adaptador en lugar de convertirlo en 400', async () => {
    // Arrange: el DNI no existe en RENIEC.
    adapter.consultarDni.mockRejectedValue(
      new NotFoundException(
        'RENIEC no tiene información para el DNI consultado.'
      )
    );

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      encontrarIdentidad(adapter as never, '00000000')
    ).rejects.toThrow(NotFoundException);
  });

  it('Debe propagar el 503 del adaptador cuando falta RENIEC_API_URL', async () => {
    // Arrange: la configuración del proveedor está incompleta.
    adapter.consultarDni.mockRejectedValue(
      new ServiceUnavailableException('Falta RENIEC_API_URL.')
    );

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      encontrarIdentidad(adapter as never, '70112233')
    ).rejects.toThrow(ServiceUnavailableException);
  });
});
