import { EmpresaController } from '@/modules/core/empresa/controller/empresa.controller';

describe('EmpresaController (PLA-M7)', () => {
  const obtenerConfiguracion = { execute: jest.fn() };
  const actualizarConfiguracion = { execute: jest.fn() };
  const controller = new EmpresaController(
    obtenerConfiguracion as never,
    actualizarConfiguracion as never
  );

  beforeEach(() => jest.clearAllMocks());

  it('Debe delegar la consulta de configuración de la empresa', async () => {
    // Arrange
    const respuesta = { razon_social: 'J&P SAC', origen: 'ENTORNO' };
    obtenerConfiguracion.execute.mockResolvedValueOnce(respuesta);

    // Act
    const resultado = await controller.obtener();

    // Assert
    expect(obtenerConfiguracion.execute).toHaveBeenCalledTimes(1);
    expect(resultado).toBe(respuesta);
  });

  it('Debe delegar la actualización de configuración de la empresa', async () => {
    // Arrange
    const dto = {
      razon_social: 'J&P SAC',
      ruc: '20545122520',
      direccion: 'Lima',
      regimen_laboral: 'GENERAL' as const,
      cuenta_cargo: null,
    };
    const respuesta = { ...dto, origen: 'BASE_DATOS' };
    actualizarConfiguracion.execute.mockResolvedValueOnce(respuesta);

    // Act
    const resultado = await controller.actualizar(dto);

    // Assert
    expect(actualizarConfiguracion.execute).toHaveBeenCalledWith(dto);
    expect(resultado).toBe(respuesta);
  });
});
