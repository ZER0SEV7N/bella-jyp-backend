import { NotificacionesGateway } from '@/common/notificaciones/gateways/notificaciones.gateway';
import { AutenticacionWsService } from '@/common/notificaciones/autenticacion-ws.service';
import { NotificacionesService } from '@/common/notificaciones/notificaciones.service';

// La identificación proviene del handshake validado; ningún payload elige salas privilegiadas.
describe('NotificacionesGateway - autorización', () => {
  it('Debe devolver la identidad establecida por el servidor', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    const gateway = new NotificacionesGateway(
      {} as AutenticacionWsService,
      {} as NotificacionesService
    );
    const socket = {
      data: { usuario: { id: 'usuario', rol: 'ASISTENTE', exp: 9999999999 } },
    };
    // Assert: comprobar el resultado y las interacciones.
    expect(gateway.handleIdentificar(socket as never)).toEqual({
      status: 'suscrito',
      usuario: { id: 'usuario', rol: 'ASISTENTE' },
    });
    // Act: ejecutar la operación del componente.
  });
  it('Debe rechazar un handshake cuyo token no fue autorizado', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    const auth = {
      autenticar: jest.fn().mockRejectedValue(new Error('Token inválido')),
    };
    const gateway = new NotificacionesGateway(
      auth as unknown as AutenticacionWsService,
      {} as NotificacionesService
    );
    let middleware: (socket: unknown, next: (error?: Error) => void) => void;
    gateway.afterInit({
      use: (fn: typeof middleware) => {
        middleware = fn;
      },
    } as never);
    // Act: ejecutar la operación del componente.
    const error = await new Promise<Error | undefined>((resolve) =>
      middleware({}, resolve)
    );
    // Assert: comprobar el resultado y las interacciones.
    expect(error?.message).toContain('No autorizado');
  });

  it('Debe desconectar al usuario revocado antes de transmitir la alerta', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    const auth = { sigueVigente: jest.fn().mockResolvedValue(false) };
    const gateway = new NotificacionesGateway(
      auth as unknown as AutenticacionWsService,
      {} as NotificacionesService
    );
    const cliente = {
      data: { usuario: { id: 'usuario', rol: 'RRHH', exp: 9999999999 } },
      disconnect: jest.fn(),
      emit: jest.fn(),
    };
    gateway.server = {
      in: jest.fn().mockReturnValue({
        fetchSockets: jest.fn().mockResolvedValue([cliente]),
      }),
    } as never;
    // Act: ejecutar la operación del componente.
    await gateway.transmitir({
      rol: 'RRHH',
      notificacion: {
        id: 'alerta',
        timestamp: new Date().toISOString(),
        titulo: 'Aviso',
        mensaje: 'Texto',
        tipo: 'INFO',
        modulo_origen: 'PRUEBA',
        roles_destino: ['RRHH'],
      },
    });
    // Assert: comprobar el resultado y las interacciones.
    expect(cliente.disconnect).toHaveBeenCalledWith(true);
    expect(cliente.emit).not.toHaveBeenCalled();
  });
});
