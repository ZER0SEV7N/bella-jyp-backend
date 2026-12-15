import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '@/common/prisma/prisma.service';
import {
  validarPrevisionYBancos,
  type DatosPrevisionBancos,
} from '@/modules/RRHH/common/validar-prevision-bancos.helper';

describe('validarPrevisionYBancos - bandera es_afp (CAT-M2)', () => {
  const prisma = {
    regimen_pension: { findUnique: jest.fn() },
    tipo_afp: { findUnique: jest.fn() },
    bancos: { findUnique: jest.fn() },
  };

  const dtoSinDatosAfp: DatosPrevisionBancos = {
    id_regimen: 'regimen-1',
    id_tipo_afp: null,
    cuspp: null,
    tipo_comision: null,
    id_banco_sueldo: null,
    id_banco_cts: null,
  };

  beforeEach(() => jest.clearAllMocks());

  it('Debe exigir datos AFP cuando es_afp es true aunque el nombre no contenga AFP', async () => {
    // Arrange: el nombre parece ONP, pero la bandera explícita es AFP.
    prisma.regimen_pension.findUnique.mockResolvedValue({
      id: 'regimen-1',
      nombre: 'ONP',
      es_afp: true,
    });

    // Act y Assert
    await expect(
      validarPrevisionYBancos(
        prisma as unknown as PrismaService,
        dtoSinDatosAfp,
        null
      )
    ).rejects.toThrow(BadRequestException);
  });

  it('Debe permitir régimen sin datos AFP cuando es_afp es false aunque el nombre diga SPP/AFP', async () => {
    // Arrange: el nombre engaña, pero la bandera explícita es false (SNP/ONP).
    prisma.regimen_pension.findUnique.mockResolvedValue({
      id: 'regimen-1',
      nombre: 'SPP (AFP)',
      es_afp: false,
    });

    // Act y Assert
    await expect(
      validarPrevisionYBancos(
        prisma as unknown as PrismaService,
        dtoSinDatosAfp,
        null
      )
    ).resolves.toBeUndefined();
    expect(prisma.tipo_afp.findUnique).not.toHaveBeenCalled();
  });

  it('Debe validar AFP completa cuando es_afp es true y los cuatro datos están presentes', async () => {
    // Arrange
    prisma.regimen_pension.findUnique.mockResolvedValue({
      id: 'regimen-1',
      nombre: 'Régimen privado',
      es_afp: true,
    });
    prisma.tipo_afp.findUnique.mockResolvedValue({
      id: 'afp-1',
      id_regimen: 'regimen-1',
    });

    // Act y Assert
    await expect(
      validarPrevisionYBancos(
        prisma as unknown as PrismaService,
        {
          ...dtoSinDatosAfp,
          id_tipo_afp: 'afp-1',
          cuspp: '123456ABCDEF',
          tipo_comision: 'FLUJO',
        },
        new Date('2020-01-01')
      )
    ).resolves.toBeUndefined();
  });
});
