//test/modules/RRHH/datoFinanciero/helper/validacionesDatoFinanciero.helper.spec.ts
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/common/prisma/prisma.service';
import { validarSueldoCargo } from '@/modules/RRHH/datoFinanciero/use-case/helper/validacionesDatoFinanciero.helper';

// * Pruebas unitarias para validarSueldoCargo en validacionesDatoFinanciero.helper.ts.
describe('validarSueldoCargo - Pruebas Unitarias de Rango Salarial', () => {
  const mockPrisma = {
    cargo: {
      findFirst: jest.fn(),
    },
  };

  const idCargo = 'cargo-uuid-1';

  afterEach(() => jest.clearAllMocks());

  describe('Casos de Éxito (Happy Path)', () => {
    it('Debe permitir un sueldo igual al mínimo del cargo', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      mockPrisma.cargo.findFirst.mockResolvedValue({
        sueldo_minimo: new Prisma.Decimal(1130),
        sueldo_maximo: new Prisma.Decimal(3000),
      });

      // Assert: comprobar el resultado y las interacciones.
      await expect(
        validarSueldoCargo(
          mockPrisma as unknown as PrismaService,
          idCargo,
          1130
        )
      ).resolves.toBeUndefined();
      // Act: ejecutar la operación del componente.
    });

    it('Debe permitir un sueldo igual al máximo del cargo', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      mockPrisma.cargo.findFirst.mockResolvedValue({
        sueldo_minimo: new Prisma.Decimal(1130),
        sueldo_maximo: new Prisma.Decimal(3000),
      });

      // Assert: comprobar el resultado y las interacciones.
      await expect(
        validarSueldoCargo(
          mockPrisma as unknown as PrismaService,
          idCargo,
          3000
        )
      ).resolves.toBeUndefined();
      // Act: ejecutar la operación del componente.
    });

    it('Debe permitir cualquier sueldo sobre el mínimo cuando no hay máximo definido', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      mockPrisma.cargo.findFirst.mockResolvedValue({
        sueldo_minimo: new Prisma.Decimal(1130),
        sueldo_maximo: null,
      });

      // Assert: comprobar el resultado y las interacciones.
      await expect(
        validarSueldoCargo(
          mockPrisma as unknown as PrismaService,
          idCargo,
          25000
        )
      ).resolves.toBeUndefined();
      // Act: ejecutar la operación del componente.
    });
  });

  describe('Validaciones de Negocio y Excepciones', () => {
    it('Debe rechazar con BadRequestException cuando el sueldo está por debajo del mínimo', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      mockPrisma.cargo.findFirst.mockResolvedValue({
        sueldo_minimo: new Prisma.Decimal(1130),
        sueldo_maximo: new Prisma.Decimal(3000),
      });

      // Assert: comprobar el resultado y las interacciones.
      await expect(
        validarSueldoCargo(
          mockPrisma as unknown as PrismaService,
          idCargo,
          1000
        )
      ).rejects.toThrow(BadRequestException);
      // Act: ejecutar la operación del componente.
    });

    it('Debe rechazar con BadRequestException cuando el sueldo está por encima del máximo', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      mockPrisma.cargo.findFirst.mockResolvedValue({
        sueldo_minimo: new Prisma.Decimal(1130),
        sueldo_maximo: new Prisma.Decimal(3000),
      });

      // Assert: comprobar el resultado y las interacciones.
      await expect(
        validarSueldoCargo(
          mockPrisma as unknown as PrismaService,
          idCargo,
          3500
        )
      ).rejects.toThrow(BadRequestException);
      // Act: ejecutar la operación del componente.
    });

    it('Debe indicar el mínimo cuando el sueldo está por debajo y no hay máximo', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      mockPrisma.cargo.findFirst.mockResolvedValue({
        sueldo_minimo: new Prisma.Decimal(1130),
        sueldo_maximo: null,
      });

      let capturado: unknown;
      try {
        // Act: ejecutar la operación del componente.
        await validarSueldoCargo(
          mockPrisma as unknown as PrismaService,
          idCargo,
          900
        );
      } catch (error) {
        capturado = error;
      }

      // Assert: comprobar el resultado y las interacciones.
      expect(capturado).toBeInstanceOf(BadRequestException);
      expect((capturado as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({
          detail: 'El sueldo debe ser al menos S/ 1130 para este cargo.',
          campo: 'sueldo_basico',
        })
      );
    });

    it('Debe lanzar BadRequestException si el sueldo no es mayor a 0', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Assert: comprobar el resultado y las interacciones.
      await expect(
        validarSueldoCargo(mockPrisma as unknown as PrismaService, idCargo, 0)
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.cargo.findFirst).not.toHaveBeenCalled();
      // Act: ejecutar la operación del componente.
    });

    it('Debe lanzar NotFoundException si el cargo no existe o está inactivo', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      mockPrisma.cargo.findFirst.mockResolvedValue(null);

      // Assert: comprobar el resultado y las interacciones.
      await expect(
        validarSueldoCargo(
          mockPrisma as unknown as PrismaService,
          idCargo,
          2000
        )
      ).rejects.toThrow(NotFoundException);
      // Act: ejecutar la operación del componente.
    });
  });
});
