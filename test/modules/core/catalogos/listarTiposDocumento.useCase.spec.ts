//test/modules/core/catalogos/listarTiposDocumento.useCase.spec.ts
import { ListarTiposDocumentoUseCase } from '@/modules/core/catalogos/use-cases/listarTiposDocumento.useCase';

/**
 * Pruebas unitarias del catálogo dinámico de tipos de documento (CAT-M3).
 */
describe('ListarTiposDocumentoUseCase - Pruebas Unitarias', () => {
  const prisma = {
    tipo_documento: { findMany: jest.fn() },
  };
  const useCase = new ListarTiposDocumentoUseCase(prisma as never);

  beforeEach(() => jest.clearAllMocks());

  it('Debe listar solo los tipos activos y mapear el código al contrato', async () => {
    // Arrange
    prisma.tipo_documento.findMany.mockResolvedValue([
      {
        id: 'doc-1',
        tipo_documento: 'DNI',
        nombre: 'Documento Nacional de Identidad',
        longitud_min: 8,
        longitud_max: 8,
        activo: true,
      },
    ]);

    // Act
    const resultado = await useCase.execute();

    // Assert
    expect(prisma.tipo_documento.findMany).toHaveBeenCalledWith({
      where: { activo: true },
      orderBy: { tipo_documento: 'asc' },
      select: {
        id: true,
        tipo_documento: true,
        nombre: true,
        longitud_min: true,
        longitud_max: true,
        activo: true,
      },
    });
    expect(resultado).toEqual([
      {
        id: 'doc-1',
        codigo: 'DNI',
        nombre: 'Documento Nacional de Identidad',
        longitud_min: 8,
        longitud_max: 8,
        activo: true,
      },
    ]);
  });

  it('Debe incluir los tipos inactivos cuando se solicita explícitamente', async () => {
    // Arrange
    prisma.tipo_documento.findMany.mockResolvedValue([
      {
        id: 'doc-2',
        tipo_documento: 'PTP',
        nombre: 'Permiso Temporal de Permanencia',
        longitud_min: 9,
        longitud_max: 12,
        activo: false,
      },
    ]);

    // Act
    const resultado = await useCase.execute(true);

    // Assert
    expect(prisma.tipo_documento.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {} })
    );
    expect(resultado[0]).toMatchObject({
      codigo: 'PTP',
      activo: false,
    });
  });

  it('Debe usar el código como nombre y dejar longitudes nulas si faltan datos', async () => {
    // Arrange
    prisma.tipo_documento.findMany.mockResolvedValue([
      {
        id: 'doc-3',
        tipo_documento: 'OTRO',
        nombre: null,
        longitud_min: null,
        longitud_max: null,
        activo: true,
      },
    ]);

    // Act
    const resultado = await useCase.execute();

    // Assert
    expect(resultado[0]).toEqual({
      id: 'doc-3',
      codigo: 'OTRO',
      nombre: 'OTRO',
      longitud_min: null,
      longitud_max: null,
      activo: true,
    });
  });
});
