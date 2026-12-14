//test/modules/asistencia/use-cases/asistencias/descargarEvidenciaMarcacion.useCase.spec.ts
import { BadRequestException, NotFoundException } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DescargarEvidenciaMarcacionUseCase } from '@/modules/asistencia/use-cases/asistencias/descargarEvidenciaMarcacion.useCase';

jest.mock('node:fs', () => ({
  __esModule: true,
  existsSync: jest.fn(),
}));

/**
 * Pruebas unitarias (ASI-M8) de la descarga de la evidencia de una marcación manual.
 * Cubren autorización por ruta, evidencia inexistente, path traversal y archivo ausente.
 */
describe('DescargarEvidenciaMarcacionUseCase - Pruebas Unitarias', () => {
  const mockPrisma = {
    asistencia_marcacion: { findUnique: jest.fn() },
  };
  const caso = new DescargarEvidenciaMarcacionUseCase(mockPrisma as never);
  const idMarcacion = '018f4a7c-0000-7000-f000-000000000101';
  const nombreArchivo = '1760000000000-evidencia.png';
  const evidenciaUrl = `/archivos/marcaciones/${nombreArchivo}`;

  beforeEach(() => jest.clearAllMocks());

  it('Debe resolver la evidencia almacenada con su tipo de contenido', async () => {
    // Arrange: la marcación tiene una imagen PNG y el archivo existe en disco.
    mockPrisma.asistencia_marcacion.findUnique.mockResolvedValue({
      evidencia_url: evidenciaUrl,
      evidencia_nombre: 'sustento.png',
    });
    (fs.existsSync as jest.Mock).mockReturnValue(true);

    // Act
    const resultado = await caso.execute(idMarcacion);

    // Assert
    expect(mockPrisma.asistencia_marcacion.findUnique).toHaveBeenCalledWith({
      where: { id: idMarcacion },
      select: { evidencia_url: true, evidencia_nombre: true },
    });
    expect(resultado).toEqual({
      rutaArchivo: path.join(
        process.cwd(),
        'archivos',
        'marcaciones',
        nombreArchivo
      ),
      nombreArchivo,
      nombreOriginal: 'sustento.png',
      tipoContenido: 'image/png',
    });
  });

  it('Debe reconocer también PDF y JPG como evidencias válidas', async () => {
    // Arrange
    (fs.existsSync as jest.Mock).mockReturnValue(true);

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    for (const [archivo, tipo] of [
      ['1760000000000-evidencia.pdf', 'application/pdf'],
      ['1760000000000-evidencia.jpg', 'image/jpeg'],
      ['1760000000000-evidencia.webp', 'image/webp'],
    ] as const) {
      mockPrisma.asistencia_marcacion.findUnique.mockResolvedValue({
        evidencia_url: `/archivos/marcaciones/${archivo}`,
        evidencia_nombre: null,
      });

      const resultado = await caso.execute(idMarcacion);
      // Assert: comprobar el resultado y las interacciones.
      expect(resultado.tipoContenido).toBe(tipo);
      expect(resultado.nombreOriginal).toBeNull();
    }
  });

  it('Debe lanzar NotFoundException si la marcación no existe o no tiene evidencia', async () => {
    // Arrange
    mockPrisma.asistencia_marcacion.findUnique.mockResolvedValue(null);

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(caso.execute(idMarcacion)).rejects.toThrow(
      new NotFoundException('La marcación no tiene una evidencia adjunta.')
    );

    mockPrisma.asistencia_marcacion.findUnique.mockResolvedValue({
      evidencia_url: null,
      evidencia_nombre: null,
    });
    await expect(caso.execute(idMarcacion)).rejects.toThrow(NotFoundException);
  });

  it('Debe rechazar rutas con path traversal o extensión no permitida', async () => {
    // Arrange
    const rutasInvalidas = [
      '/archivos/marcaciones/../../etc/passwd.pdf',
      '/archivos/marcaciones/malicioso.exe',
      '/archivos/otra-carpeta/evidencia.png',
    ];

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    for (const url of rutasInvalidas) {
      mockPrisma.asistencia_marcacion.findUnique.mockResolvedValue({
        evidencia_url: url,
        evidencia_nombre: null,
      });

      // Assert: comprobar el resultado y las interacciones.
      await expect(caso.execute(idMarcacion)).rejects.toThrow(
        new BadRequestException('La ruta de la evidencia es inválida.')
      );
    }
    expect(fs.existsSync).not.toHaveBeenCalled();
  });

  it('Debe lanzar BadRequestException si el archivo no existe en disco', async () => {
    // Arrange
    mockPrisma.asistencia_marcacion.findUnique.mockResolvedValue({
      evidencia_url: evidenciaUrl,
      evidencia_nombre: 'sustento.png',
    });
    (fs.existsSync as jest.Mock).mockReturnValue(false);

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(caso.execute(idMarcacion)).rejects.toThrow(
      new BadRequestException('El archivo solicitado no existe.')
    );
  });
});
