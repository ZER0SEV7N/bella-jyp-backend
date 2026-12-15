import { ParametrosLegalesController } from '@/modules/nomina/parametros-legales/controller/parametros-legales.controller';

describe('ParametrosLegalesController', () => {
  const servicio = { obtenerAlertasVencimiento: jest.fn() };
  const controller = new ParametrosLegalesController(servicio as never);

  beforeEach(() => jest.clearAllMocks());

  it('Debe devolver las alertas de vencimiento del servicio de parámetros legales', async () => {
    // Arrange: el servicio devuelve una alerta preventiva activa.
    const respuesta = {
      fecha_referencia: '2026-12-15',
      dias_umbral: 30,
      tiene_alertas: true,
      alertas: [
        {
          tipo: 'PARAMETRO_LEGAL',
          codigo: 'UIT',
          nombre: 'Unidad Impositiva Tributaria',
          vigente_hasta: '2026-12-31',
          dias_restantes: 16,
        },
      ],
    };
    servicio.obtenerAlertasVencimiento.mockResolvedValueOnce(respuesta);

    // Act: consultar el endpoint de alertas.
    const resultado = await controller.obtenerAlertasVencimiento();

    // Assert: delega al servicio y retorna la bandera y el detalle.
    expect(servicio.obtenerAlertasVencimiento).toHaveBeenCalledTimes(1);
    expect(resultado).toBe(respuesta);
  });
});
