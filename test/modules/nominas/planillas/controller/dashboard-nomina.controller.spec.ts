import 'reflect-metadata';
import { DashboardNominaController } from '@/modules/nomina/planillas/controller/dashboard-nomina.controller';

describe('DashboardNominaController (PLA-M10)', () => {
  const obtenerDashboard = { execute: jest.fn() };
  const controller = new DashboardNominaController(
    obtenerDashboard as never
  );

  beforeEach(() => jest.clearAllMocks());

  it('Debe delegar el resumen del dashboard al caso de uso con el período recibido', async () => {
    // Arrange: período validado y respuesta simulada.
    const query = { periodo: '2026-09' };
    const esperado = { periodo: '2026-09', declaradas: 0 } as never;
    obtenerDashboard.execute.mockResolvedValue(esperado);

    // Act: ejecutar el método público del controlador.
    const resultado = await controller.obtenerDashboard(query);

    // Assert: se delega el mismo filtro y se conserva la respuesta.
    expect(obtenerDashboard.execute).toHaveBeenCalledWith(query);
    expect(resultado).toBe(esperado);
  });

  it('Debe exponer el dashboard de nómina solo a ADMIN y CONTADOR', () => {
    // Arrange: metadatos @Roles del método.
    const roles = Reflect.getMetadata(
      'roles',
      DashboardNominaController.prototype.obtenerDashboard
    );

    // Act y Assert
    expect(roles).toEqual(['ADMIN', 'CONTADOR']);
  });
});
