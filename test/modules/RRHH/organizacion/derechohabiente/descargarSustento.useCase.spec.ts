//test/modules/RRHH/organizacion/derechohabiente/descargarSustento.useCase.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { PrismaService } from '@/common/prisma/prisma.service';
import { DescargarSustentoDerechohabienteUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/descargarSustento.useCase';

jest.mock('node:fs', () => ({
  __esModule: true,
  existsSync: jest.fn(),
}));

/**
 * Pruebas unitarias para la descarga de sustentos de derechohabientes.
 * Cubren el control de acceso por rol, la validación de rutas y la existencia del archivo.
 */
describe('DescargarSustentoDerechohabienteUseCase - Pruebas Unitarias', () => {
  let useCase: DescargarSustentoDerechohabienteUseCase;

  const mockPrisma = {
    derechohabiente_documentos: { findFirst: jest.fn() },
  };

  const idSustento = '018f4a7c-dh00-7000-f000-000000000101';
  const nombreArchivo = '1785200000000-partida.pdf';
  const archivoUrl = `/archivos/derechohabientes/${nombreArchivo}`;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DescargarSustentoDerechohabienteUseCase,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    useCase = module.get<DescargarSustentoDerechohabienteUseCase>(
      DescargarSustentoDerechohabienteUseCase
    );

    jest.clearAllMocks();
  });

  it('Debe resolver el archivo del sustento para un usuario ADMIN sin filtrar por empleado', async () => {
    // Arrange
    mockPrisma.derechohabiente_documentos.findFirst.mockResolvedValue({
      archivo_url: archivoUrl,
    });
    (fs.existsSync as jest.Mock).mockReturnValue(true);

    // Act
    const resultado = await useCase.execute(idSustento, { rol: 'ADMIN' });

    // Assert
    expect(
      mockPrisma.derechohabiente_documentos.findFirst
    ).toHaveBeenCalledWith({
      where: {
        id: idSustento,
        deleted_at: null,
        derechohabiente: { is: { deleted_at: null } },
      },
      select: { archivo_url: true },
    });
    expect(resultado).toEqual({
      rutaArchivo: path.join(
        process.cwd(),
        'archivos',
        'derechohabientes',
        nombreArchivo
      ),
      nombreArchivo,
      tipoContenido: 'application/pdf',
    });
  });

  it('Debe limitar la consulta al empleado del usuario cuando el rol es EMPLEADO', async () => {
    // Arrange
    const empleadoId = '018f4a7c-emp0-7000-f000-000000000202';
    mockPrisma.derechohabiente_documentos.findFirst.mockResolvedValue({
      archivo_url: archivoUrl,
    });
    (fs.existsSync as jest.Mock).mockReturnValue(true);

    // Act
    await useCase.execute(idSustento, {
      rol: 'EMPLEADO',
      empleado_id: empleadoId,
    });

    // Assert
    expect(
      mockPrisma.derechohabiente_documentos.findFirst
    ).toHaveBeenCalledWith({
      where: {
        id: idSustento,
        deleted_at: null,
        derechohabiente: {
          is: { deleted_at: null, empleado_id: empleadoId },
        },
      },
      select: { archivo_url: true },
    });
  });

  it('Debe lanzar ForbiddenException si un EMPLEADO no tiene colaborador asociado', async () => {
    // Arrange
    const usuario = { rol: 'EMPLEADO' };

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(useCase.execute(idSustento, usuario)).rejects.toThrow(
      new ForbiddenException('El usuario no tiene un colaborador asociado.')
    );
    expect(
      mockPrisma.derechohabiente_documentos.findFirst
    ).not.toHaveBeenCalled();
  });

  it('Debe lanzar NotFoundException si el sustento no existe, fue eliminado o no pertenece al colaborador', async () => {
    // Arrange
    mockPrisma.derechohabiente_documentos.findFirst.mockResolvedValue(null);

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      useCase.execute(idSustento, {
        rol: 'EMPLEADO',
        empleado_id: '018f4a7c-emp0-7000-f000-000000000202',
      })
    ).rejects.toThrow(
      new NotFoundException(
        'El sustento no existe o no pertenece al colaborador.'
      )
    );
  });

  it('Debe rechazar una ruta almacenada con path traversal', async () => {
    // Arrange
    mockPrisma.derechohabiente_documentos.findFirst.mockResolvedValue({
      archivo_url: '/archivos/derechohabientes/../../etc/passwd.pdf',
    });

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(useCase.execute(idSustento, { rol: 'RRHH' })).rejects.toThrow(
      new BadRequestException('La ruta del sustento es inválida.')
    );
    expect(fs.existsSync).not.toHaveBeenCalled();
  });

  it('Debe rechazar una ruta almacenada con una extensión no permitida', async () => {
    // Arrange
    mockPrisma.derechohabiente_documentos.findFirst.mockResolvedValue({
      archivo_url: '/archivos/derechohabientes/malicioso.exe',
    });

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      useCase.execute(idSustento, { rol: 'CONTADOR' })
    ).rejects.toThrow(
      new BadRequestException('La ruta del sustento es inválida.')
    );
  });

  it('Debe lanzar BadRequestException si el archivo no existe en disco', async () => {
    // Arrange
    mockPrisma.derechohabiente_documentos.findFirst.mockResolvedValue({
      archivo_url: archivoUrl,
    });
    (fs.existsSync as jest.Mock).mockReturnValue(false);

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(useCase.execute(idSustento, { rol: 'ADMIN' })).rejects.toThrow(
      new BadRequestException('El archivo solicitado no existe.')
    );
  });
});
