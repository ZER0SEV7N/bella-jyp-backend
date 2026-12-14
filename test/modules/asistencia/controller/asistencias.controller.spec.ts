import { AsistenciaController } from '@/modules/asistencia/controller/asistencias.controller';
import { actorSolicitud } from '@/common/utils/actor-operacion.util';
import { leerMarcacionMultipart } from '@/modules/asistencia/helpers/marcacion-multipart.helper';
import 'reflect-metadata';

jest.mock('@/modules/asistencia/helpers/marcacion-multipart.helper', () => ({
  leerMarcacionMultipart: jest.fn(),
}));
jest.mock('node:fs', () => ({
  __esModule: true,
  createReadStream: jest.fn(() => 'stream simulado'),
}));

// Unitarias del controlador. Los pipes y las guardias HTTP se comprueban en integración.
describe('AsistenciaController', () => {
  const crearMarcacionManualUseCase = { execute: jest.fn() };
  const listarMarcacionesUseCase = { execute: jest.fn() };
  const descargarEvidenciaMarcacionUseCase = { execute: jest.fn() };
  const controller = new AsistenciaController(
    crearMarcacionManualUseCase as never,
    listarMarcacionesUseCase as never,
    descargarEvidenciaMarcacionUseCase as never
  );
  const actorReq = {
    user: {
      id: '019a0000-0002-7000-8000-000000000003',
      rol: 'CONTADOR',
    },
    ip: '127.0.0.1',
    isMultipart: () => false,
  };
  beforeEach(() => jest.clearAllMocks());

  it('Debe validar generarCierre: valida el JSON y conserva el resultado del caso de uso', async () => {
    // Arrange: preparar dependencias aisladas, sin HTTP ni base de datos.
    const dto = {
      nro_documento: '09900001',
      fecha_hora: '2026-09-01T09:00:00-05:00',
      motivo: 'Regularización con evidencia',
      tipo_marcacion: 'ENTRADA',
    };
    const esperado = { id: 'resultado', evidencia_url: null };
    crearMarcacionManualUseCase.execute.mockResolvedValue(esperado);

    // Act: ejecutar únicamente el método público del controlador.
    const resultado = await controller.generarCierre(
      dto as never,
      actorReq as never
    );

    // Assert: verificar el destino, el actor y la respuesta observables.
    expect(crearMarcacionManualUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        nro_documento: '09900001',
        motivo: 'Regularización con evidencia',
        tipo_marcacion: 'ENTRADA',
        fecha_hora: expect.any(Date),
      }),
      actorSolicitud(actorReq as never)
    );
    expect(resultado).toEqual(esperado);
  });

  it('Debe validar generarCierre: rechaza un cuerpo vacío con formato inválido', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      controller.generarCierre({} as never, actorReq as never)
    ).rejects.toThrow();
    expect(crearMarcacionManualUseCase.execute).not.toHaveBeenCalled();
  });

  it('Debe validar generarCierre: en multipart adjunta la evidencia al caso de uso', async () => {
    // Arrange
    const dto = {
      nro_documento: '09900001',
      fecha_hora: new Date('2026-09-01T14:00:00Z'),
      motivo: 'Regularización con evidencia',
      tipo_marcacion: 'ENTRADA',
    };
    const evidencia = {
      url: '/archivos/marcaciones/1760000000000-foto.png',
      nombreOriginal: 'foto.png',
    };
    jest
      .mocked(leerMarcacionMultipart)
      .mockResolvedValue({ dto, evidencia } as never);
    crearMarcacionManualUseCase.execute.mockResolvedValue({ id: 'nueva' });

    // Act
    const resultado = await controller.generarCierre(
      undefined as never,
      { ...actorReq, isMultipart: () => true } as never
    );

    // Assert
    expect(leerMarcacionMultipart).toHaveBeenCalled();
    expect(crearMarcacionManualUseCase.execute).toHaveBeenCalledWith(
      dto,
      actorSolicitud(actorReq as never),
      evidencia
    );
    expect(resultado).toEqual({ id: 'nueva' });
  });

  it('Debe validar generarCierre: propaga el error sin informar éxito', async () => {
    // Arrange: simular una regla de negocio rechazada por el caso de uso.
    const dto = {
      nro_documento: '09900001',
      fecha_hora: '2026-09-01T09:00:00-05:00',
      motivo: 'Regularización con evidencia',
      tipo_marcacion: 'ENTRADA',
    };
    const error = new Error('Operación rechazada');
    crearMarcacionManualUseCase.execute.mockRejectedValue(error);

    // Act
    const operacion = Promise.resolve().then(() =>
      controller.generarCierre(dto as never, actorReq as never)
    );

    // Assert: conservar el error para que el filtro HTTP lo traduzca.
    await expect(operacion).rejects.toBe(error);
  });

  it('Debe validar listarMarcaciones: conserva los parámetros y el resultado del caso de uso', async () => {
    // Arrange: preparar dependencias aisladas, sin HTTP ni base de datos.
    const query = {
      empleado_id: 'empleado',
      periodo: '2026-09',
      version: 1,
    };
    const esperado = {
      nombre: 'boleta.pdf',
      tipo: 'application/pdf',
      stream: 'stream simulado',
      id: 'resultado',
    };
    listarMarcacionesUseCase.execute.mockResolvedValue(esperado);

    // Act: ejecutar únicamente el método público del controlador.
    const resultado = await controller.listarMarcaciones(query as never);

    // Assert: verificar el destino, el actor y la respuesta observables.
    expect(listarMarcacionesUseCase.execute).toHaveBeenCalledWith(query);
    expect(resultado).toEqual(esperado);
  });

  it('Debe validar listarMarcaciones: propaga el error sin informar éxito', async () => {
    // Arrange: simular una regla de negocio rechazada por el caso de uso.
    const query = {
      empleado_id: 'empleado',
      periodo: '2026-09',
      version: 1,
    };
    const error = new Error('Operación rechazada');
    listarMarcacionesUseCase.execute.mockRejectedValue(error);

    // Act: solicitar la operación.
    const operacion = Promise.resolve().then(() =>
      controller.listarMarcaciones(query as never)
    );

    // Assert: conservar el error para que el filtro HTTP lo traduzca.
    await expect(operacion).rejects.toBe(error);
  });

  it('Debe validar descargarEvidencia: transmite el archivo con su tipo de contenido', async () => {
    // Arrange
    const id = '018f4a7c-0000-7000-f000-000000000101';
    const archivo = {
      rutaArchivo: 'C:/tmp/archivos/marcaciones/evidencia.png',
      nombreArchivo: 'evidencia.png',
      nombreOriginal: 'soporte.png',
      tipoContenido: 'image/png',
    };
    descargarEvidenciaMarcacionUseCase.execute.mockResolvedValue(archivo);
    const res = {
      header: jest.fn().mockReturnThis(),
      type: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
    };

    // Act
    await controller.descargarEvidencia(id, res as never);

    // Assert
    expect(descargarEvidenciaMarcacionUseCase.execute).toHaveBeenCalledWith(id);
    expect(res.header).toHaveBeenCalledWith(
      'Content-Disposition',
      "inline; filename*=UTF-8''evidencia.png"
    );
    expect(res.type).toHaveBeenCalledWith('image/png');
    expect(res.send).toHaveBeenCalledWith('stream simulado');
  });

  it('Debe validar descargarEvidencia: propaga el 404 del caso de uso sin enviar respuesta', async () => {
    // Arrange
    const error = new Error('La marcación no tiene una evidencia adjunta.');
    descargarEvidenciaMarcacionUseCase.execute.mockRejectedValue(error);
    const res = {
      header: jest.fn(),
      type: jest.fn(),
      send: jest.fn(),
    };

    // Act
    const operacion = Promise.resolve().then(() =>
      controller.descargarEvidencia(
        '018f4a7c-0000-7000-f000-000000000101',
        res as never
      )
    );

    // Assert
    await expect(operacion).rejects.toBe(error);
    expect(res.send).not.toHaveBeenCalled();
  });
});
