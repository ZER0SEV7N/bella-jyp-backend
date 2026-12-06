//test/modules/RRHH/common/vinculo-laboral.helper.spec.ts
import type { Prisma } from '@prisma/client';
import { registrarVinculoLaboralInicial } from '@/modules/RRHH/common/vinculo-laboral.helper';
import { IdentityGenerator } from '@/common/utils/uuid.util';

jest.mock('@/common/utils/uuid.util', () => ({
  IdentityGenerator: { generateId: jest.fn(() => 'vinculo-generado') },
}));

/**
 * Pruebas unitarias del helper que abre el vínculo laboral inicial (EMP-M4).
 */
describe('registrarVinculoLaboralInicial - Pruebas Unitarias', () => {
  const tx = {
    vinculo_laboral: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
  } as unknown as Prisma.TransactionClient;

  const empleadoId = '018f4a7c-emp0-7000-f000-000000000001';
  const fechaInicio = new Date('2026-01-15T00:00:00.000Z');

  beforeEach(() => jest.clearAllMocks());

  it('Debe crear el vínculo laboral cuando el empleado no tiene ninguno', async () => {
    // Arrange
    (tx.vinculo_laboral.findFirst as jest.Mock).mockResolvedValue(null);
    (tx.vinculo_laboral.create as jest.Mock).mockResolvedValue({
      id: 'vinculo-generado',
    });

    // Act
    const creado = await registrarVinculoLaboralInicial(
      tx,
      empleadoId,
      fechaInicio
    );

    // Assert
    expect(creado).toBe(true);
    expect(tx.vinculo_laboral.findFirst).toHaveBeenCalledWith({
      where: { empleado_id: empleadoId },
      select: { id: true },
    });
    expect(tx.vinculo_laboral.create).toHaveBeenCalledWith({
      data: {
        id: 'vinculo-generado',
        empleado_id: empleadoId,
        fecha_inicio: fechaInicio,
      },
    });
  });

  it('Debe ser idempotente y no crear un segundo vínculo si el empleado ya tiene uno', async () => {
    // Arrange
    (tx.vinculo_laboral.findFirst as jest.Mock).mockResolvedValue({
      id: 'vinculo-existente',
    });

    // Act
    const creado = await registrarVinculoLaboralInicial(
      tx,
      empleadoId,
      fechaInicio
    );

    // Assert
    expect(creado).toBe(false);
    expect(tx.vinculo_laboral.create).not.toHaveBeenCalled();
  });

  it('Debe delegar la generación del identificador del vínculo a IdentityGenerator', async () => {
    // Arrange
    (tx.vinculo_laboral.findFirst as jest.Mock).mockResolvedValue(null);
    (tx.vinculo_laboral.create as jest.Mock).mockResolvedValue({});

    // Act
    await registrarVinculoLaboralInicial(tx, empleadoId, fechaInicio);

    // Assert
    expect(IdentityGenerator.generateId).toHaveBeenCalledTimes(1);
  });
});
