//test/modules/RRHH/organizacion/Bulk-Empleado/catalogos-carga-masiva.helper.spec.ts
import { prepararCatalogosCargaMasiva } from '@/modules/RRHH/organizacion/use-cases/carga-masiva/helpers/catalogos-carga-masiva.helper';
import type { PrismaService } from '@/common/prisma/prisma.service';
import type { CargaMasivaFilaDTO } from '@jyp/shared-contracts';

jest.mock('@/common/utils/uuid.util', () => ({
  IdentityGenerator: { generateId: jest.fn().mockReturnValue('mock-uuid') },
}));

/**
 * Pruebas unitarias de la resolución de catálogos de la carga masiva.
 * Verifican que se resuelvan en una sola pasada solo los catálogos existentes, sin crearlos
 * automáticamente y con coincidencia exacta para AFP y bancos (CMA-F2/F3).
 */
describe('prepararCatalogosCargaMasiva', () => {
  const fila = (
    partial: Partial<CargaMasivaFilaDTO> = {}
  ): CargaMasivaFilaDTO =>
    ({
      tipo_documento: 'DNI',
      area: 'Sistemas',
      cargo: 'Desarrollador',
      jornada: 'Turno Mañana',
      regimen_pension: 'ONP',
      banco_sueldo: 'BCP',
      banco_cts: null,
      tipo_afp: null,
      ...partial,
    }) as CargaMasivaFilaDTO;

  const prismaMock = {
    tipo_documento: { findFirst: jest.fn() },
    area: { findFirst: jest.fn(), create: jest.fn() },
    cargo: { findFirst: jest.fn(), create: jest.fn() },
    jornada: { findFirst: jest.fn() },
    regimen_pension: { findFirst: jest.fn() },
    tipo_afp: { findFirst: jest.fn() },
    bancos: { findFirst: jest.fn() },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.tipo_documento.findFirst.mockResolvedValue({
      id: 'doc-1',
      tipo_documento: 'DNI',
    });
    prismaMock.area.findFirst.mockResolvedValue({
      id: 'area-1',
      nombre: 'Sistemas',
    });
    prismaMock.cargo.findFirst.mockResolvedValue({
      id: 'cargo-1',
      nombre: 'Desarrollador',
    });
    prismaMock.jornada.findFirst.mockResolvedValue({ id: 'jornada-1' });
    prismaMock.regimen_pension.findFirst.mockResolvedValue({
      id: 'regimen-1',
      nombre: 'ONP',
    });
    prismaMock.bancos.findFirst.mockResolvedValue({
      id: 'banco-1',
      nombre: 'BCP',
    });
  });

  it('Debe resolver los catálogos existentes en mapas indexados por nombre en minúsculas', async () => {
    // Arrange
    const registros = [fila(), fila({ area: 'Sistemas' })];

    // Act
    const contexto = await prepararCatalogosCargaMasiva(
      prismaMock as unknown as PrismaService,
      registros
    );

    // Assert: cada catálogo queda disponible por su clave normalizada.
    expect(contexto.tipoDocumento.get('dni')).toEqual({
      id: 'doc-1',
      tipo_documento: 'DNI',
    });
    expect(contexto.area.get('sistemas')).toEqual({
      id: 'area-1',
      nombre: 'Sistemas',
    });
    expect(contexto.cargo.get('area-1::desarrollador')).toEqual({
      id: 'cargo-1',
      nombre: 'Desarrollador',
    });
    expect(contexto.jornada.get('turno mañana')).toEqual({ id: 'jornada-1' });
    expect(contexto.banco.get('bcp')).toEqual({ id: 'banco-1', nombre: 'BCP' });
    expect(prismaMock.bancos.findFirst).toHaveBeenCalledWith({
      where: { nombre: { equals: 'BCP', mode: 'insensitive' } },
    });
  });

  it('Debe rechazar áreas y cargos inexistentes sin crearlos automáticamente (CMA-F2)', async () => {
    // Arrange: área y cargo no existen en los catálogos.
    prismaMock.area.findFirst.mockResolvedValue(null);
    prismaMock.cargo.findFirst.mockResolvedValue(null);
    const registros = [fila({ area: 'Logística', cargo: 'Almacenero' })];

    // Act
    const contexto = await prepararCatalogosCargaMasiva(
      prismaMock as unknown as PrismaService,
      registros
    );

    // Assert: no se crean catálogos y la fila queda sin resolver para rechazarla.
    expect(prismaMock.area.create).not.toHaveBeenCalled();
    expect(prismaMock.cargo.create).not.toHaveBeenCalled();
    expect(contexto.area.get('logística')).toBeUndefined();
    expect(contexto.cargo.size).toBe(0);
  });

  it('Debe buscar AFP y bancos por nombre exacto o alias, sin contains (CMA-F3)', async () => {
    // Arrange: fila AFP con banco por código BCP.
    prismaMock.tipo_afp.findFirst.mockResolvedValue({
      id: 'afp-1',
      nombre: 'INTEGRA',
    });
    prismaMock.bancos.findFirst.mockImplementation(async ({ where }) =>
      where.nombre.equals === 'BANCO DE CREDITO DEL PERU (BCP)'
        ? { id: 'banco-1', nombre: 'BANCO DE CREDITO DEL PERU (BCP)' }
        : null
    );
    const registros = [
      fila({
        regimen_pension: 'AFP',
        tipo_afp: 'INTEGRA',
        banco_sueldo: 'BCP',
      }),
    ];

    // Act
    const contexto = await prepararCatalogosCargaMasiva(
      prismaMock as unknown as PrismaService,
      registros
    );

    // Assert: AFP usa equals y el banco se resuelve por su nombre oficial.
    expect(prismaMock.tipo_afp.findFirst).toHaveBeenCalledWith({
      where: { nombre: { equals: 'INTEGRA', mode: 'insensitive' } },
    });
    expect(prismaMock.bancos.findFirst).toHaveBeenCalledWith({
      where: {
        nombre: {
          equals: 'BANCO DE CREDITO DEL PERU (BCP)',
          mode: 'insensitive',
        },
      },
    });
    expect(contexto.tipoAfp.get('integra')).toEqual({
      id: 'afp-1',
      nombre: 'INTEGRA',
    });
    expect(contexto.banco.get('bcp')).toEqual({
      id: 'banco-1',
      nombre: 'BANCO DE CREDITO DEL PERU (BCP)',
    });
  });

  it('Debe resolver el régimen AFP/SPP y el ONP por separado', async () => {
    // Arrange
    prismaMock.regimen_pension.findFirst
      .mockResolvedValueOnce({ id: 'reg-onp', nombre: 'ONP', es_afp: false })
      .mockResolvedValueOnce({ id: 'reg-spp', nombre: 'SPP', es_afp: true });

    // Act
    const contexto = await prepararCatalogosCargaMasiva(
      prismaMock as unknown as PrismaService,
      [fila({ regimen_pension: 'ONP' })]
    );

    // Assert: la consulta usa la bandera explícita es_afp y no el texto del nombre.
    expect(contexto.regimenOnp).toEqual({
      id: 'reg-onp',
      nombre: 'ONP',
      es_afp: false,
    });
    expect(contexto.regimenAfp).toEqual({
      id: 'reg-spp',
      nombre: 'SPP',
      es_afp: true,
    });
    expect(prismaMock.regimen_pension.findFirst).toHaveBeenNthCalledWith(1, {
      where: { es_afp: false },
    });
    expect(prismaMock.regimen_pension.findFirst).toHaveBeenNthCalledWith(2, {
      where: { es_afp: true },
    });
  });
});
