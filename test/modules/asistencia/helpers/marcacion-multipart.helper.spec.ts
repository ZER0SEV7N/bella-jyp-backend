//test/modules/asistencia/helpers/marcacion-multipart.helper.spec.ts
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { FileStorageUtil } from '@/common/utils/fileStorage.util';
import { leerMarcacionMultipart } from '@/modules/asistencia/helpers/marcacion-multipart.helper';

// * Simula una solicitud Fastify multipart cuya iteración devuelve las partes indicadas.
function solicitudConPartes(partes: unknown[]) {
  return {
    parts: () =>
      (async function* () {
        for (const parte of partes) yield parte;
      })(),
  } as never;
}

const camposValidos = [
  { type: 'field', fieldname: 'nro_documento', value: '09900001' },
  {
    type: 'field',
    fieldname: 'fecha_hora',
    value: '2026-09-01T09:00:00-05:00',
  },
  { type: 'field', fieldname: 'motivo', value: 'Regularización con evidencia' },
  { type: 'field', fieldname: 'tipo_marcacion', value: 'ENTRADA' },
];

const archivoValido = {
  type: 'file',
  fieldname: 'evidencia',
  filename: 'foto-reloj.png',
  mimetype: 'image/png',
  file: { resume: jest.fn() },
};

// * Pruebas unitarias (ASI-M8) de la lectura del formulario multipart de marcación manual.
describe('leerMarcacionMultipart - Pruebas Unitarias', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it('Debe guardar la imagen como evidencia y devolver el DTO validado', async () => {
    // Arrange
    const guardar = jest
      .spyOn(FileStorageUtil, 'guardarArchivoMultipart')
      .mockResolvedValue('/archivos/marcaciones/1760000000000-foto.png');

    // Act
    const resultado = await leerMarcacionMultipart(
      solicitudConPartes([...camposValidos, archivoValido])
    );

    // Assert
    expect(guardar).toHaveBeenCalledWith(
      archivoValido,
      'marcaciones',
      expect.objectContaining({
        tiposPermitidos: expect.objectContaining({
          'image/png': ['.png'],
        }),
      })
    );
    expect(resultado.dto.nro_documento).toBe('09900001');
    expect(resultado.dto.fecha_hora).toBeInstanceOf(Date);
    expect(resultado.evidencia).toEqual({
      url: '/archivos/marcaciones/1760000000000-foto.png',
      nombreOriginal: 'foto-reloj.png',
    });
  });

  it('Debe permitir una marcación sin evidencia', async () => {
    // Arrange
    const guardar = jest.spyOn(FileStorageUtil, 'guardarArchivoMultipart');

    // Act
    const resultado = await leerMarcacionMultipart(
      solicitudConPartes(camposValidos)
    );

    // Assert
    expect(guardar).not.toHaveBeenCalled();
    expect(resultado.evidencia).toBeUndefined();
    expect(resultado.dto.tipo_marcacion).toBe('ENTRADA');
  });

  it('Debe eliminar la evidencia si el contrato de la marcación es inválido', async () => {
    // Arrange: falta el motivo y la evidencia ya se había guardado.
    jest
      .spyOn(FileStorageUtil, 'guardarArchivoMultipart')
      .mockResolvedValue('/archivos/marcaciones/1760000000000-foto.png');
    const eliminar = jest
      .spyOn(FileStorageUtil, 'eliminarArchivo')
      .mockResolvedValue(undefined);

    // Act
    const operacion = leerMarcacionMultipart(
      solicitudConPartes([
        ...camposValidos.filter((parte) => parte.fieldname !== 'motivo'),
        archivoValido,
      ])
    );

    // Assert
    await expect(operacion).rejects.toThrow(BadRequestException);
    expect(eliminar).toHaveBeenCalledWith(
      '/archivos/marcaciones/1760000000000-foto.png'
    );
  });

  it('Debe rechazar un archivo con tipo no permitido y no dejarlo huérfano', async () => {
    // Arrange: FileStorageUtil (con los tipos de evidencia) rechaza el ejecutable.
    jest
      .spyOn(FileStorageUtil, 'guardarArchivoMultipart')
      .mockRejectedValue(
        new BadRequestException(
          'La evidencia debe ser una imagen JPG, PNG, WEBP o un PDF.'
        )
      );
    const eliminar = jest.spyOn(FileStorageUtil, 'eliminarArchivo');

    // Act
    const operacion = leerMarcacionMultipart(
      solicitudConPartes([
        ...camposValidos,
        {
          type: 'file',
          fieldname: 'evidencia',
          filename: 'malicioso.exe',
          mimetype: 'application/x-msdownload',
          file: { resume: jest.fn() },
        },
      ])
    );

    // Assert
    await expect(operacion).rejects.toThrow(
      'La evidencia debe ser una imagen JPG, PNG, WEBP o un PDF.'
    );
    expect(eliminar).not.toHaveBeenCalled();
  });

  it('Debe rechazar un campo desconocido o duplicado', async () => {
    // Arrange
    const conCampoDesconocido = {
      type: 'field',
      fieldname: 'empleado_id',
      value: 'x',
    };

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      leerMarcacionMultipart(
        solicitudConPartes([...camposValidos, conCampoDesconocido])
      )
    ).rejects.toThrow(BadRequestException);

    await expect(
      leerMarcacionMultipart(
        solicitudConPartes([...camposValidos, camposValidos[0]])
      )
    ).rejects.toThrow(BadRequestException);
  });

  it('Debe rechazar dos archivos de evidencia y limpiar el primero', async () => {
    // Arrange
    jest
      .spyOn(FileStorageUtil, 'guardarArchivoMultipart')
      .mockResolvedValue('/archivos/marcaciones/1760000000000-foto.png');
    const eliminar = jest
      .spyOn(FileStorageUtil, 'eliminarArchivo')
      .mockResolvedValue(undefined);

    // Act
    const operacion = leerMarcacionMultipart(
      solicitudConPartes([
        ...camposValidos,
        archivoValido,
        { ...archivoValido, filename: 'otra.png' },
      ])
    );

    // Assert
    await expect(operacion).rejects.toThrow(BadRequestException);
    expect(eliminar).toHaveBeenCalledWith(
      '/archivos/marcaciones/1760000000000-foto.png'
    );
  });

  it('Debe traducir el límite de tamaño de Fastify a PayloadTooLargeException', async () => {
    // Arrange
    const errorLimite = Object.assign(new Error('demasiado grande'), {
      code: 'FST_REQ_FILE_TOO_LARGE',
    });
    const partesQueFalla = {
      parts: () => {
        throw errorLimite;
      },
    } as never;

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(leerMarcacionMultipart(partesQueFalla)).rejects.toThrow(
      PayloadTooLargeException
    );
  });
});
