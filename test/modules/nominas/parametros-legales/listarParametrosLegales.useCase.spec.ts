import { ListarParametrosLegalesUseCase } from '@/modules/nomina/parametros-legales/use-cases/listarParametrosLegales.useCase';
import type { PrismaService } from '@/common/prisma/prisma.service';

describe('ListarParametrosLegalesUseCase', () => {
  const prisma = {
    parametro_legal: { findMany: jest.fn() },
  };
  const caso = new ListarParametrosLegalesUseCase(
    prisma as unknown as PrismaService
  );

  beforeEach(() => jest.clearAllMocks());

  it('Debe listar los parámetros con formato de fecha y valor y filtrar por código', async () => {
    // Arrange: dos vigencias de UIT, una abierta.
    prisma.parametro_legal.findMany.mockResolvedValue([
      {
        id: 'p2',
        codigo: 'UIT',
        nombre: 'Unidad Impositiva Tributaria',
        valor: { toString: () => '5500' },
        vigente_desde: new Date('2026-01-01T00:00:00.000Z'),
        vigente_hasta: null,
        descripcion: 'D.S. 301-2025-EF',
        created_at: new Date('2026-01-02T10:00:00.000Z'),
      },
      {
        id: 'p1',
        codigo: 'UIT',
        nombre: 'Unidad Impositiva Tributaria',
        valor: { toString: () => '5350' },
        vigente_desde: new Date('2025-01-01T00:00:00.000Z'),
        vigente_hasta: new Date('2025-12-31T00:00:00.000Z'),
        descripcion: null,
        created_at: new Date('2025-01-02T10:00:00.000Z'),
      },
    ]);

    // Act
    const resultado = await caso.execute({ codigo: 'UIT' });

    // Assert
    expect(prisma.parametro_legal.findMany).toHaveBeenCalledWith({
      where: { codigo: 'UIT' },
      orderBy: [{ codigo: 'asc' }, { vigente_desde: 'desc' }],
    });
    expect(resultado[0]).toEqual({
      id: 'p2',
      codigo: 'UIT',
      nombre: 'Unidad Impositiva Tributaria',
      valor: '5500',
      vigente_desde: '2026-01-01',
      vigente_hasta: null,
      descripcion: 'D.S. 301-2025-EF',
      created_at: '2026-01-02T10:00:00.000Z',
    });
    expect(resultado[1].vigente_hasta).toBe('2025-12-31');
  });

  it('Debe listar todos los parámetros cuando no se envía código', async () => {
    // Arrange
    prisma.parametro_legal.findMany.mockResolvedValue([]);

    // Act
    const resultado = await caso.execute();

    // Assert
    expect(prisma.parametro_legal.findMany).toHaveBeenCalledWith({
      where: undefined,
      orderBy: [{ codigo: 'asc' }, { vigente_desde: 'desc' }],
    });
    expect(resultado).toEqual([]);
  });
});
