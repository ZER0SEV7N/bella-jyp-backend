import { ParametrosLegalesController } from '@/modules/nomina/parametros-legales/controller/parametros-legales.controller';

describe('ParametrosLegalesController', () => {
  const servicio = { obtenerAlertasVencimiento: jest.fn() };
  const listar = { execute: jest.fn() };
  const crear = { execute: jest.fn() };
  const controller = new ParametrosLegalesController(
    servicio as never,
    listar as never,
    crear as never
  );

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

  it('Debe delegar el listado de parámetros legales con el filtro recibido', async () => {
    // Arrange
    const respuesta = [{ id: 'p1', codigo: 'RMV' }];
    listar.execute.mockResolvedValueOnce(respuesta);

    // Act
    const resultado = await controller.listar({ codigo: 'RMV' });

    // Assert
    expect(listar.execute).toHaveBeenCalledWith({ codigo: 'RMV' });
    expect(resultado).toBe(respuesta);
  });

  it('Debe delegar el alta de parámetro legal al caso de uso', async () => {
    // Arrange
    const dto = {
      codigo: 'UIT',
      nombre: 'Unidad Impositiva Tributaria',
      valor: 5500,
      vigente_desde: '2027-01-01',
      vigente_hasta: null,
      descripcion: null,
    };
    const respuesta = { id: 'p1', codigo: 'UIT' };
    crear.execute.mockResolvedValueOnce(respuesta);

    // Act
    const resultado = await controller.crear(dto);

    // Assert
    expect(crear.execute).toHaveBeenCalledWith(dto);
    expect(resultado).toBe(respuesta);
  });
});
