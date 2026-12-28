import { ConflictException, Logger } from '@nestjs/common';
import { CrearParametroLegalUseCase } from '@/modules/nomina/parametros-legales/use-cases/crearParametroLegal.useCase';
import type { PrismaService } from '@/common/prisma/prisma.service';
import type { ParametrosLegalesService } from '@/modules/nomina/services/parametros-legales.service';

describe('CrearParametroLegalUseCase', () => {
  const prisma = {
    parametro_legal: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
  };
  const parametrosLegales = { invalidarCache: jest.fn() };
  const caso = new CrearParametroLegalUseCase(
    prisma as unknown as PrismaService,
    parametrosLegales as unknown as ParametrosLegalesService
  );
  const dto = {
    codigo: 'UIT',
    nombre: 'Unidad Impositiva Tributaria',
    valor: 5500,
    vigente_desde: '2027-01-01',
    vigente_hasta: null,
    descripcion: 'D.S. 301-2025-EF',
  };
  const filaCreada = {
    id: 'param-1',
    codigo: 'UIT',
    nombre: 'Unidad Impositiva Tributaria',
    valor: { toString: () => '5500' },
    vigente_desde: new Date('2027-01-01T00:00:00.000Z'),
    vigente_hasta: null,
    descripcion: 'D.S. 301-2025-EF',
    created_at: new Date('2026-12-28T10:00:00.000Z'),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.parametro_legal.findFirst.mockResolvedValue(null);
    prisma.parametro_legal.create.mockResolvedValue(filaCreada);
    parametrosLegales.invalidarCache.mockResolvedValue(undefined);
  });

  it('Debe crear el parámetro, persistir la vigencia e invalidar la caché del código', async () => {
    // Arrange y Act
    const resultado = await caso.execute(dto);

    // Assert
    expect(prisma.parametro_legal.findFirst).toHaveBeenCalledWith({
      where: {
        codigo: 'UIT',
        vigente_desde: {
          lte: new Date('9999-12-31T00:00:00.000Z'),
        },
        OR: [{ vigente_hasta: null }, { vigente_hasta: { gte: new Date('2027-01-01T00:00:00.000Z') } }],
      },
      select: { id: true },
    });
    expect(prisma.parametro_legal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        codigo: 'UIT',
        nombre: 'Unidad Impositiva Tributaria',
        valor: '5500.0000',
        vigente_desde: new Date('2027-01-01T00:00:00.000Z'),
        vigente_hasta: null,
        descripcion: 'D.S. 301-2025-EF',
      }),
    });
    expect(parametrosLegales.invalidarCache).toHaveBeenCalledWith('UIT');
    expect(resultado).toEqual({
      id: 'param-1',
      codigo: 'UIT',
      nombre: 'Unidad Impositiva Tributaria',
      valor: '5500',
      vigente_desde: '2027-01-01',
      vigente_hasta: null,
      descripcion: 'D.S. 301-2025-EF',
      created_at: '2026-12-28T10:00:00.000Z',
    });
  });

  it('Debe rechazar con 409 una vigencia superpuesta sin crear ni invalidar caché', async () => {
    // Arrange
    prisma.parametro_legal.findFirst.mockResolvedValue({
      id: 'existente',
    });

    // Act y Assert
    await expect(caso.execute(dto)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.parametro_legal.create).not.toHaveBeenCalled();
    expect(parametrosLegales.invalidarCache).not.toHaveBeenCalled();
  });

  it('Debe conservar el alta aunque Redis falle al invalidar la caché', async () => {
    // Arrange: Redis rechaza la invalidación tras crear la fila.
    const advertencia = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    parametrosLegales.invalidarCache.mockRejectedValue(new Error('sin Redis'));

    // Act
    const resultado = await caso.execute(dto);

    // Assert
    expect(resultado.id).toBe('param-1');
    expect(advertencia).toHaveBeenCalledWith(
      expect.stringContaining('No se pudo invalidar la caché del parámetro UIT')
    );
    advertencia.mockRestore();
  });
});
