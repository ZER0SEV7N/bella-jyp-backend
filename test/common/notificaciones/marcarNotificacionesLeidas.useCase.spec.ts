import type Redis from 'ioredis';
import { BadRequestException } from '@nestjs/common';
import {
  MarcarNotificacionesLeidasUseCase,
  PREFIJO_ULTIMA_LECTURA,
} from '@/common/notificaciones/use-cases/marcarNotificacionesLeidas.useCase';

describe('MarcarNotificacionesLeidasUseCase - COM-M6', () => {
  it('Debe guardar la marca de lectura por usuario y contar las notificaciones del rol hasta la fecha', async () => {
    // Arrange: historial con dos alertas dentro del límite y una posterior.
    const historial = [
      JSON.stringify({ id: 'a3', timestamp: '2026-12-28T12:00:00.000Z' }),
      JSON.stringify({ id: 'a2', timestamp: '2026-12-28T10:00:00.000Z' }),
      JSON.stringify({ id: 'a1', timestamp: '2026-12-27T08:00:00.000Z' }),
    ];
    const redis = {
      set: jest.fn().mockResolvedValue('OK'),
      lrange: jest.fn().mockResolvedValue(historial),
    };
    const useCase = new MarcarNotificacionesLeidasUseCase(
      redis as unknown as Redis
    );

    // Act
    const resultado = await useCase.execute(
      'usuario-1',
      '2026-12-28T10:00:00.000Z',
      'RRHH'
    );

    // Assert
    expect(redis.set).toHaveBeenCalledWith(
      `${PREFIJO_ULTIMA_LECTURA}usuario-1`,
      '2026-12-28T10:00:00.000Z',
      'EX',
      90 * 86_400
    );
    expect(redis.lrange).toHaveBeenCalledWith('alertas:historial:RRHH', 0, 49);
    expect(resultado).toEqual({
      leida_hasta: '2026-12-28T10:00:00.000Z',
      marcadas: 2,
    });
  });

  it('Debe usar la fecha actual cuando no se envía hasta', async () => {
    // Arrange
    jest.useFakeTimers().setSystemTime(new Date('2026-12-28T15:00:00.000Z'));
    const redis = { set: jest.fn().mockResolvedValue('OK'), lrange: jest.fn() };
    const useCase = new MarcarNotificacionesLeidasUseCase(
      redis as unknown as Redis
    );

    // Act
    const resultado = await useCase.execute('usuario-2');

    // Assert
    expect(resultado).toEqual({
      leida_hasta: '2026-12-28T15:00:00.000Z',
      marcadas: 0,
    });
    expect(redis.lrange).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('Debe rechazar una fecha de lectura inválida o un usuario vacío', async () => {
    // Arrange
    const redis = { set: jest.fn(), lrange: jest.fn() };
    const useCase = new MarcarNotificacionesLeidasUseCase(
      redis as unknown as Redis
    );

    // Act y Assert
    await expect(
      useCase.execute('usuario-1', 'no-es-fecha')
    ).rejects.toThrow(BadRequestException);
    await expect(useCase.execute('')).rejects.toThrow(BadRequestException);
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('Debe ignorar entradas corruptas del historial al contar', async () => {
    // Arrange
    const redis = {
      set: jest.fn().mockResolvedValue('OK'),
      lrange: jest
        .fn()
        .mockResolvedValue(['{json-roto', JSON.stringify({ id: 'ok', timestamp: '2026-12-01T00:00:00.000Z' })]),
    };
    const useCase = new MarcarNotificacionesLeidasUseCase(
      redis as unknown as Redis
    );

    // Act
    const resultado = await useCase.execute(
      'usuario-1',
      '2026-12-28T00:00:00.000Z',
      'ADMIN'
    );

    // Assert
    expect(resultado.marcadas).toBe(1);
  });
});
