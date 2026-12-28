import 'reflect-metadata';
import { EmpleadoController } from '@/modules/RRHH/organizacion/controllers/empleado.controller';

describe('EmpleadoController - catálogo de opciones (EMP-M6)', () => {
  const listarOpciones = { execute: jest.fn() };
  const controller = new EmpleadoController(
    null as never,
    null as never,
    null as never,
    null as never,
    listarOpciones as never,
    null as never,
    null as never,
    null as never
  );

  beforeEach(() => jest.clearAllMocks());

  it('Debe delegar el catálogo de opciones al caso de uso con los filtros recibidos', async () => {
    // Arrange: filtros validados y respuesta esperada del caso de uso.
    const query = { search: 'ana', activo: true, limit: 50 };
    const esperado = [
      {
        id: '019a0000-0000-7000-8000-000000000001',
        nombre_completo: 'Ana Pérez',
        nro_documento: '12345678',
      },
    ];
    listarOpciones.execute.mockResolvedValue(esperado);

    // Act: ejecutar el método público del controlador.
    const resultado = await controller.listarOpciones(query as never);

    // Assert: se delega el mismo filtro y se conserva la respuesta.
    expect(listarOpciones.execute).toHaveBeenCalledWith(query);
    expect(resultado).toEqual(esperado);
  });

  it('Debe exponer el catálogo de opciones solo a ADMIN, RRHH, CONTADOR y ASISTENTE', () => {
    // Arrange: metadatos del decorador @Roles sobre el método.
    const roles = Reflect.getMetadata(
      'roles',
      EmpleadoController.prototype.listarOpciones
    );

    // Act y Assert: los cuatro roles de lectura siguen habilitados.
    expect(roles).toEqual(['ADMIN', 'RRHH', 'CONTADOR', 'ASISTENTE']);
  });
});
