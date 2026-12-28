import { ExpirarSustentosVencidosUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/expirarSustentosVencidos.useCase';
import type { PrismaService } from '@/common/prisma/prisma.service';

describe('ExpirarSustentosVencidosUseCase - DH-F1', () => {
  const prisma = {
    derechohabiente_documentos: { updateMany: jest.fn() },
  };
  const useCase = new ExpirarSustentosVencidosUseCase(
    prisma as unknown as PrismaService
  );

  beforeEach(() => jest.clearAllMocks());

  it('Debe dar de baja los sustentos vigentes con fecha de vencimiento anterior a la fecha de Lima', async () => {
    // Arrange: 3 sustentos vencidos al 14-12-2026 en Lima (madrugada UTC del 15).
    prisma.derechohabiente_documentos.updateMany.mockResolvedValue({ count: 3 });

    // Act: ejecutar el corte con una fecha de referencia en Lima.
    const cantidad = await useCase.execute(
      new Date('2026-12-15T05:00:00.000Z')
    );

    // Assert: solo marca los vigentes no eliminados con vencimiento estrictamente anterior a hoy.
    expect(cantidad).toBe(3);
    expect(prisma.derechohabiente_documentos.updateMany).toHaveBeenCalledWith({
      where: {
        vigente: true,
        deleted_at: null,
        fecha_vencimiento: {
          not: null,
          lt: new Date('2026-12-15T00:00:00.000Z'),
        },
      },
      data: { vigente: false },
    });
  });

  it('Debe usar la fecha calendario de Lima y no la fecha UTC en el límite del día', async () => {
    // Arrange: 02:00 UTC del 15-12 sigue siendo 21:00 del 14-12 en America/Lima.
    prisma.derechohabiente_documentos.updateMany.mockResolvedValue({ count: 0 });

    // Act
    const cantidad = await useCase.execute(
      new Date('2026-12-15T02:00:00.000Z')
    );

    // Assert: el corte usa el 14-12-2026 de Lima.
    expect(cantidad).toBe(0);
    expect(prisma.derechohabiente_documentos.updateMany).toHaveBeenCalledWith({
      where: {
        vigente: true,
        deleted_at: null,
        fecha_vencimiento: {
          not: null,
          lt: new Date('2026-12-14T00:00:00.000Z'),
        },
      },
      data: { vigente: false },
    });
  });
});
