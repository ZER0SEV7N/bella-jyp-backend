import { ObtenerConfiguracionEmpresaUseCase } from '@/modules/core/empresa/use-cases/obtenerConfiguracionEmpresa.useCase';
import { ActualizarConfiguracionEmpresaUseCase } from '@/modules/core/empresa/use-cases/actualizarConfiguracionEmpresa.useCase';
import {
  ID_CONFIGURACION_EMPRESA,
  configuracionEmpresaDesdeEntorno,
  obtenerConfiguracionEmpresa,
} from '@/modules/core/empresa/helpers/configuracion-empresa.helper';
import type { PrismaService } from '@/common/prisma/prisma.service';

describe('Configuración de empresa - helper y casos de uso (PLA-M7)', () => {
  const entornoAnterior = { ...process.env };

  beforeEach(() => {
    process.env = { ...entornoAnterior };
    delete process.env.EMPRESA_NOMBRE;
    delete process.env.EMPRESA_RUC;
    delete process.env.EMPRESA_DIRECCION;
    delete process.env.EMPRESA_REGIMEN_LABORAL;
    delete process.env.EMPRESA_CUENTA_CARGO;
  });

  afterAll(() => {
    process.env = entornoAnterior;
  });

  it('Debe usar las variables de entorno como respaldo si no hay fila persistida', async () => {
    // Arrange
    process.env.EMPRESA_NOMBRE = 'J&P SAC';
    process.env.EMPRESA_RUC = '20545122520';
    process.env.EMPRESA_DIRECCION = 'Lima';
    process.env.EMPRESA_REGIMEN_LABORAL = 'MICROEMPRESA';
    process.env.EMPRESA_CUENTA_CARGO = '1910000000099';
    const prisma = {
      configuracion_empresa: { findUnique: jest.fn().mockResolvedValue(null) },
    };

    // Act
    const resultado = await obtenerConfiguracionEmpresa(prisma);

    // Assert
    expect(prisma.configuracion_empresa.findUnique).toHaveBeenCalledWith({
      where: { id: ID_CONFIGURACION_EMPRESA },
    });
    expect(resultado).toMatchObject({
      razon_social: 'J&P SAC',
      ruc: '20545122520',
      direccion: 'Lima',
      regimen_laboral: 'MICROEMPRESA',
      cuenta_cargo: '1910000000099',
      origen: 'ENTORNO',
      actualizado_en: null,
    });
  });

  it('Debe devolver el respaldo del entorno sin fallar si el modelo no existe', async () => {
    // Arrange: cliente aislado sin el modelo nuevo.
    process.env.EMPRESA_REGIMEN_LABORAL = 'INVALIDO';
    process.env.EMPRESA_NOMBRE = '   ';

    // Act
    const resultado = await obtenerConfiguracionEmpresa({});

    // Assert
    expect(resultado).toMatchObject({
      razon_social: null,
      regimen_laboral: 'GENERAL',
      origen: 'ENTORNO',
    });
    expect(configuracionEmpresaDesdeEntorno().cuenta_cargo).toBeNull();
  });

  it('Debe priorizar la configuración persistida sobre las variables de entorno', async () => {
    // Arrange
    process.env.EMPRESA_NOMBRE = 'ENTORNO SAC';
    const actualizado = new Date('2026-12-28T15:00:00.000Z');
    const prisma = {
      configuracion_empresa: {
        findUnique: jest.fn().mockResolvedValue({
          id: ID_CONFIGURACION_EMPRESA,
          razon_social: 'J&P PERIFERICOS SAC',
          ruc: '20545122520',
          direccion: 'Jr. Emilio Fernández 160',
          regimen_laboral: 'PEQUENA_EMPRESA',
          cuenta_cargo: null,
          updated_at: actualizado,
        }),
      },
    };

    // Act
    const resultado = await new ObtenerConfiguracionEmpresaUseCase(
      prisma as unknown as PrismaService
    ).execute();

    // Assert
    expect(resultado).toEqual({
      razon_social: 'J&P PERIFERICOS SAC',
      ruc: '20545122520',
      direccion: 'Jr. Emilio Fernández 160',
      regimen_laboral: 'PEQUENA_EMPRESA',
      cuenta_cargo: null,
      origen: 'BASE_DATOS',
      actualizado_en: actualizado.toISOString(),
    });
  });

  it('Debe crear o actualizar la configuración única al guardar como ADMIN', async () => {
    // Arrange
    const actualizado = new Date('2026-12-28T16:00:00.000Z');
    const prisma = {
      configuracion_empresa: {
        upsert: jest.fn().mockResolvedValue({
          id: ID_CONFIGURACION_EMPRESA,
          razon_social: 'J&P SAC',
          ruc: '20545122520',
          direccion: 'Lima',
          regimen_laboral: 'GENERAL',
          cuenta_cargo: '1910000000099',
          updated_at: actualizado,
        }),
      },
    };
    const dto = {
      razon_social: 'J&P SAC',
      ruc: '20545122520',
      direccion: 'Lima',
      regimen_laboral: 'GENERAL' as const,
      cuenta_cargo: '1910000000099',
    };

    // Act
    const resultado = await new ActualizarConfiguracionEmpresaUseCase(
      prisma as unknown as PrismaService
    ).execute(dto);

    // Assert
    expect(prisma.configuracion_empresa.upsert).toHaveBeenCalledWith({
      where: { id: ID_CONFIGURACION_EMPRESA },
      create: { id: ID_CONFIGURACION_EMPRESA, ...dto },
      update: dto,
    });
    expect(resultado).toMatchObject({
      razon_social: 'J&P SAC',
      origen: 'BASE_DATOS',
      actualizado_en: actualizado.toISOString(),
    });
  });
});
