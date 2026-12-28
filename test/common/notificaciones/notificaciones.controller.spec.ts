import { NotificacionesController } from '@/common/notificaciones/notificaciones.controller';
import { NotificacionesService } from '@/common/notificaciones/notificaciones.service';

describe('NotificacionesController - Historial del usuario', () => {
  it('Debe utilizar el rol y el usuario autenticado y devolver el historial del servicio', async () => {
    // Arrange: el cuerpo contiene un rol que el cliente intenta imponer.
    const servicio = {
      listar: jest.fn().mockResolvedValue([{ id: 'alerta-demo' }]),
      marcarLeidas: jest.fn(),
    };
    const controller = new NotificacionesController(
      servicio as unknown as NotificacionesService
    );
    const req = {
      user: { rol: 'RRHH', id: 'usuario-1' },
      query: { rol: 'ADMIN' },
    } as unknown as Parameters<NotificacionesController['listar']>[0];
    // Act: consultar las alertas.
    const resultado = await controller.listar(req);
    // Assert: el controlador conserva la autorización procedente del guard y calcula `leida` por usuario (COM-M6).
    expect(servicio.listar).toHaveBeenCalledWith('RRHH', 'usuario-1');
    expect(resultado).toEqual([{ id: 'alerta-demo' }]);
  });

  it('Debe marcar notificaciones leídas hasta la fecha enviada para el usuario autenticado (COM-M6)', async () => {
    // Arrange
    const servicio = {
      listar: jest.fn(),
      marcarLeidas: jest
        .fn()
        .mockResolvedValue({ leida_hasta: '2026-12-28T10:00:00.000Z', marcadas: 2 }),
    };
    const controller = new NotificacionesController(
      servicio as unknown as NotificacionesService
    );
    const req = {
      user: { rol: 'CONTADOR', id: 'usuario-2' },
    } as unknown as Parameters<NotificacionesController['marcarLeidas']>[0];

    // Act
    const resultado = await controller.marcarLeidas(req, {
      hasta: '2026-12-28T10:00:00.000Z',
    });

    // Assert
    expect(servicio.marcarLeidas).toHaveBeenCalledWith(
      'usuario-2',
      '2026-12-28T10:00:00.000Z',
      'CONTADOR'
    );
    expect(resultado).toEqual({
      leida_hasta: '2026-12-28T10:00:00.000Z',
      marcadas: 2,
    });
  });
});
