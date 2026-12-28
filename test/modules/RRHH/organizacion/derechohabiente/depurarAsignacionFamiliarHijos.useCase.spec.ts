import { DepurarAsignacionFamiliarHijosUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/depurarAsignacionFamiliarHijos.useCase';
import type { PrismaService } from '@/common/prisma/prisma.service';

describe('DepurarAsignacionFamiliarHijosUseCase - DH-F4', () => {
  const tx = {
    derechohabientes: { findMany: jest.fn() },
    empleados: { findUnique: jest.fn(), update: jest.fn() },
  };
  const prisma = {
    empleados: { findMany: jest.fn() },
    $transaction: jest.fn((cb: (cliente: typeof tx) => unknown) => cb(tx)),
  };
  const caso = new DepurarAsignacionFamiliarHijosUseCase(
    prisma as unknown as PrismaService
  );

  beforeEach(() => {
    jest.clearAllMocks();
    tx.empleados.findUnique.mockResolvedValue({ asig_familiar: true });
  });

  it('Debe retirar la asignación solo a titulares que ya no tienen hijo calificado', async () => {
    // Arrange: e1 ya no califica; e2 conserva un hijo menor de 18.
    prisma.empleados.findMany.mockResolvedValue([{ id: 'e1' }, { id: 'e2' }]);
    tx.derechohabientes.findMany.mockImplementation(
      async ({ where }: { where: { empleado_id: string } }) =>
        where.empleado_id === 'e1'
          ? [
              {
                vinculo: 'HIJO_MENOR',
                fecha_nacimiento: new Date('2008-01-01T00:00:00.000Z'),
                activo: true,
                deleted_at: null,
                documentos: [],
              },
            ]
          : [
              {
                vinculo: 'HIJO_MENOR',
                fecha_nacimiento: new Date('2015-01-01T00:00:00.000Z'),
                activo: true,
                deleted_at: null,
                documentos: [],
              },
            ]
    );

    // Act: evaluar con la fecha calendario de Lima.
    const bajas = await caso.execute(new Date('2026-12-28T05:00:00.000Z'));

    // Assert: solo se actualiza e1 a false y la búsqueda apunta a hijos que cumplen 18.
    expect(bajas).toBe(1);
    expect(prisma.empleados.findMany).toHaveBeenCalledWith({
      where: {
        asig_familiar: true,
        deleted_at: null,
        derechohabientes: {
          some: {
            activo: true,
            deleted_at: null,
            vinculo: 'HIJO_MENOR',
            fecha_nacimiento: {
              lte: new Date('2008-12-28T00:00:00.000Z'),
            },
          },
        },
      },
      select: { id: true },
    });
    expect(tx.empleados.update).toHaveBeenCalledTimes(1);
    expect(tx.empleados.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { asig_familiar: false },
    });
  });

  it('Debe conservar la asignación si el hijo de 18 tiene sustento vigente', async () => {
    // Arrange
    prisma.empleados.findMany.mockResolvedValue([{ id: 'e1' }]);
    tx.derechohabientes.findMany.mockResolvedValue([
      {
        vinculo: 'HIJO_MENOR',
        fecha_nacimiento: new Date('2008-01-01T00:00:00.000Z'),
        activo: true,
        deleted_at: null,
        documentos: [
          {
            tipo_documento: 'CONSTANCIA_ESTUDIOS',
            vigente: true,
            deleted_at: null,
            fecha_vencimiento: null,
          },
        ],
      },
    ]);

    // Act
    const bajas = await caso.execute(new Date('2026-12-28T05:00:00.000Z'));

    // Assert
    expect(bajas).toBe(0);
    expect(tx.empleados.update).not.toHaveBeenCalled();
  });
});
