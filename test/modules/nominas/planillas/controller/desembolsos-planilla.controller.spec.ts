import { DesembolsosPlanillaController } from '@/modules/nomina/planillas/controller/desembolsos-planilla.controller';
import { actorSolicitud } from '@/common/utils/actor-operacion.util';
import 'reflect-metadata';

// Unitarias del controlador. Los pipes y las guardias HTTP se comprueban en integración.
describe('DesembolsosPlanillaController', () => {
  const registrarDesembolso = { execute: jest.fn() };
  const listarAdelantosPendientes = { execute: jest.fn() };
  const anularDesembolso = { execute: jest.fn() };
  const controller = new DesembolsosPlanillaController(
    registrarDesembolso as never,
    listarAdelantosPendientes as never,
    anularDesembolso as never
  );
  const req = {
    user: {
      id: '019a0000-0002-7000-8000-000000000003',
      rol: 'CONTADOR',
    },
    ip: '127.0.0.1',
  };

  beforeEach(() => jest.clearAllMocks());

  it('Debe validar desembolsar: conserva los parámetros y el resultado del caso de uso', async () => {
    // Arrange
    const dto = { empleado_id: 'empleado', periodo: '2026-09', version: 1 };
    const esperado = { id: 'resultado' };
    registrarDesembolso.execute.mockResolvedValue(esperado);

    // Act
    const resultado = await controller.desembolsar(dto as never, req as never);

    // Assert
    expect(registrarDesembolso.execute).toHaveBeenCalledWith(
      dto,
      actorSolicitud(req)
    );
    expect(resultado).toEqual(esperado);
  });

  it('Debe validar desembolsar: propaga el error sin informar éxito', async () => {
    // Arrange
    const dto = { empleado_id: 'empleado', periodo: '2026-09', version: 1 };
    const error = new Error('Operación rechazada');
    registrarDesembolso.execute.mockRejectedValue(error);

    // Act
    const operacion = Promise.resolve().then(() =>
      controller.desembolsar(dto as never, req as never)
    );

    // Assert
    await expect(operacion).rejects.toBe(error);
  });

  it('Debe delegar la anulación con id, motivo y actor de auditoría', async () => {
    // Arrange
    const dto = { motivo: 'Entrega registrada con período incorrecto.' };
    const esperado = { id: 'desembolso-1', motivo_anulacion: dto.motivo };
    anularDesembolso.execute.mockResolvedValue(esperado);

    // Act
    const resultado = await controller.anular(
      'desembolso-1',
      dto,
      req as never
    );

    // Assert
    expect(anularDesembolso.execute).toHaveBeenCalledWith(
      'desembolso-1',
      dto,
      actorSolicitud(req)
    );
    expect(resultado).toEqual(esperado);
  });

  it('Debe delegar el listado de desembolsos con filtros y paginación (PLA-M12)', async () => {
    // Arrange
    const query = {
      estado: 'ENTREGADO',
      periodo_descuento: '2026-12',
      search: 'Ana',
      page: 2,
      limit: 10,
    };
    const esperado = {
      data: [],
      meta: { total: 0, page: 2, limit: 10, totalPages: 0 },
    };
    listarAdelantosPendientes.execute.mockResolvedValue(esperado);

    // Act
    const resultado = await controller.listarPendientes(query as never);

    // Assert
    expect(listarAdelantosPendientes.execute).toHaveBeenCalledWith(query);
    expect(resultado).toBe(esperado);
  });
});
