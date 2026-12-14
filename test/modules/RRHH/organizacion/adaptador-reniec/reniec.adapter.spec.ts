//test/modules/RRHH/organizacion/adaptador-reniec/reniec.adapter.spec.ts
import { ReniecAdapter } from '@/modules/RRHH/organizacion/services/reniec.adapter';
import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
  RequestTimeoutException,
  ServiceUnavailableException,
} from '@nestjs/common';

/**
 * Pruebas unitarias para el ReniecAdapter, que interactúa con la API de RENIEC.
 * Verifican el formateo de nombres, la API key en cabecera (nunca en la URL), la validación del
 * DNI, la traducción del 404 del proveedor y el 503 cuando falta configuración (EMP-F9).
 * Se simula la respuesta de la API de RENIEC utilizando mocks para evitar llamadas reales.
 */
describe('ReniecAdapter - Pruebas Unitarias de Integración Externa', () => {
  let adapter: ReniecAdapter;
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    process.env.RENIEC_API_URL = 'https://api.reniec.gob.pe';
    process.env.RENIEC_API_KEY = 'test_token_2026';

    adapter = new ReniecAdapter();
    (global as any).fetch = jest.fn();
  });

  afterAll(() => (process.env = ORIGINAL_ENV));

  describe('consultarDni() - Formateo Title Case y Petición HTTP', () => {
    it('Debe enviar la API key en la cabecera Authorization y no en la URL', async () => {
      // Arrange: respuesta válida del proveedor.
      const mockDni = '12345678';
      const mockReniecResponse = {
        dni: '12345678',
        nombres: 'ADRIAN MATIAS',
        codVerifica: 2,
        apellidoPaterno: 'DUEÑAS',
        apellidoMaterno: 'HUERTAS',
      };

      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue(mockReniecResponse),
      });

      // Act: consultar el DNI.
      const resultado = await adapter.consultarDni(mockDni);

      // Assert: la URL no lleva token y la credencial viaja en la cabecera.
      const [urlLlamada, opciones] = (global.fetch as jest.Mock).mock.calls[0];
      expect(urlLlamada).toBe('https://api.reniec.gob.pe/dni/12345678');
      expect(urlLlamada).not.toContain('token=');
      expect(opciones.headers).toEqual({
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_token_2026',
      });

      // Verificación de Title Case
      expect(resultado).toEqual({
        nombre: 'Adrian Matias',
        apellido_paterno: 'Dueñas',
        apellido_materno: 'Huertas',
      });
    });

    it('Debe rechazar un DNI no numérico sin llamar a RENIEC', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(adapter.consultarDni('../a?b=c')).rejects.toThrow(
        BadRequestException
      );
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('Debe traducir el 404 del proveedor a NotFoundException', async () => {
      // Arrange: RENIEC no tiene información para el DNI.
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 404,
        json: jest.fn().mockResolvedValue({ message: 'DNI no encontrado' }),
      });

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(adapter.consultarDni('00000000')).rejects.toThrow(
        NotFoundException
      );
    });

    it('Debe lanzar ServiceUnavailableException si falta RENIEC_API_URL', async () => {
      // Arrange: sin URL configurada se construye otro adaptador.
      delete process.env.RENIEC_API_URL;
      const sinConfigurar = new ReniecAdapter();

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(sinConfigurar.consultarDni('12345678')).rejects.toThrow(
        ServiceUnavailableException
      );
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('Debe lanzar BadGatewayException si la API de RENIEC responde con status de error HTTP', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 502 });

      // Assert: comprobar el resultado y las interacciones.
      await expect(adapter.consultarDni('60747019')).rejects.toThrow(
        BadGatewayException
      );
    });

    it('Debe lanzar RequestTimeoutException si la petición se cancela por AbortError (Timeout 5s)', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const abortError = new Error('The operation was aborted');
      abortError.name = 'AbortError';

      (global.fetch as jest.Mock).mockRejectedValue(abortError);

      // Assert: comprobar el resultado y las interacciones.
      await expect(adapter.consultarDni('60747019')).rejects.toThrow(
        new RequestTimeoutException(
          'Timeout: La API de RENIEC tardó demasiado en responder.'
        )
      );
    });
  });
});
