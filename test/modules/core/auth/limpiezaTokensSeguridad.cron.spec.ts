import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { LimpiezaTokensSeguridadCron } from '@/modules/core/auth/cron/limpiezaTokensSeguridad.cron';
import { PrismaService } from '@/common/prisma/prisma.service';

describe('LimpiezaTokensSeguridadCron', () => {
  let cron: LimpiezaTokensSeguridadCron;
  let mockPrisma: { tokens_seguridad: { deleteMany: jest.Mock } };
  const retencionOriginal = process.env.TOKENS_SEGURIDAD_RETENCION_DIAS;

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
    process.env.TOKENS_SEGURIDAD_RETENCION_DIAS = '7';

    mockPrisma = {
      tokens_seguridad: {
        deleteMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LimpiezaTokensSeguridadCron,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    cron = module.get<LimpiezaTokensSeguridadCron>(LimpiezaTokensSeguridadCron);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    if (retencionOriginal === undefined)
      delete process.env.TOKENS_SEGURIDAD_RETENCION_DIAS;
    else process.env.TOKENS_SEGURIDAD_RETENCION_DIAS = retencionOriginal;
  });

  it('Debe eliminar tokens expirados o usados con antigüedad mayor a la configurada', async () => {
    // Arrange
    const corte = new Date('2026-11-22T12:00:00.000Z');

    // Act
    await cron.limpiarTokensObsoletos();

    // Assert
    expect(mockPrisma.tokens_seguridad.deleteMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.tokens_seguridad.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { expira_en: { lt: corte } },
          { usado: true, created_at: { lt: corte } },
        ],
      },
    });
  });

  it('Debe conservar los tokens vigentes y los obsoletos dentro del período de retención', async () => {
    // Arrange
    // La consulta solo alcanza expirados antes del corte o usados creados antes del corte;
    // un token vigente (expira_en futuro y usado=false) no cumple ninguna condición.
    const corte = new Date('2026-11-22T12:00:00.000Z');

    // Act
    await cron.limpiarTokensObsoletos();

    // Assert
    const consulta = mockPrisma.tokens_seguridad.deleteMany.mock
      .calls[0][0] as { where: { OR: Array<Record<string, unknown>> } };
    const [expirados, usados] = consulta.where.OR;

    expect(expirados).toEqual({ expira_en: { lt: corte } });
    expect(usados).toEqual({ usado: true, created_at: { lt: corte } });
    expect(consulta.where.OR).not.toContainEqual({ usado: false });
  });

  it('Debe usar 30 días de retención cuando la variable de entorno no es válida', async () => {
    // Arrange
    process.env.TOKENS_SEGURIDAD_RETENCION_DIAS = '0';
    const cortePorDefecto = new Date('2026-10-30T12:00:00.000Z');

    // Act
    await cron.limpiarTokensObsoletos();

    // Assert
    expect(mockPrisma.tokens_seguridad.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { expira_en: { lt: cortePorDefecto } },
          { usado: true, created_at: { lt: cortePorDefecto } },
        ],
      },
    });
  });

  it('Debe registrar la cantidad eliminada solo cuando hay registros', async () => {
    // Arrange
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    mockPrisma.tokens_seguridad.deleteMany.mockResolvedValue({ count: 4 });

    // Act
    await cron.limpiarTokensObsoletos();

    // Assert
    expect(log).toHaveBeenCalledWith(
      'Limpieza de tokens_seguridad: 4 registros eliminados.'
    );
  });

  it('Debe permanecer silencioso cuando no hay registros por eliminar', async () => {
    // Arrange
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    mockPrisma.tokens_seguridad.deleteMany.mockResolvedValue({ count: 0 });

    // Act
    await cron.limpiarTokensObsoletos();

    // Assert
    expect(log).not.toHaveBeenCalled();
  });
});
