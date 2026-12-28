import { CrearMarcacionManualUseCase } from '@/modules/asistencia/use-cases/asistencias/crearMarcacionManual.useCase';
import { FileStorageUtil } from '@/common/utils/fileStorage.util';
jest.mock('@/common/utils/transaccion-auditada.util', () => ({
  transaccionAuditada: jest.fn((_p, _a, fn) => fn(_p)),
  bloquearEmpleado: jest.fn(),
}));
jest.mock('@/modules/asistencia/helpers/periodo-editable.helper', () => ({
  validarPeriodoEditable: jest.fn(),
}));
import {
  obtenerColaborador,
  validarExistencia,
} from '@/modules/asistencia/helpers/procesarAsistenciaWeb.helper';
jest.mock('@/modules/asistencia/helpers/procesarAsistenciaWeb.helper');
// Prueba aislada: Arrange prepara mocks; Act ejecuta; Assert verifica el comportamiento.
describe('CrearMarcacionManualUseCase', () => {
  const actor = {
    id: '019a0000-0002-7000-8000-000000000003',
    ip: '127.0.0.1',
  };
  const prisma = {
    asistencia_marcacion: { create: jest.fn() },
    incidencias_mes: { updateMany: jest.fn() },
  };
  const caso = new CrearMarcacionManualUseCase(prisma as never);
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.incidencias_mes.updateMany.mockResolvedValue({ count: 1 });
  });
  afterEach(() => jest.restoreAllMocks());
  it('Debe rechazar una marcación duplicada sin insertar', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    jest.mocked(obtenerColaborador).mockResolvedValue({ id: 'e' } as never);
    jest.mocked(validarExistencia).mockResolvedValue({
      id: 'existente',
    } as never);
    // Act: ejecutar una única operación del componente.
    const r = caso.execute(
      {
        nro_documento: '09900001',
        fecha_hora: new Date('2026-09-01T14:00:00Z'),
        tipo_marcacion: 'ENTRADA',
        motivo: 'Prueba documentada',
      },
      actor
    );
    // Assert: comprobar resultado, efectos y reglas de negocio.
    await expect(r).rejects.toThrow();
    expect(prisma.asistencia_marcacion.create).not.toHaveBeenCalled();
  });
  it('Debe registrar el responsable de la marcación manual', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    jest.mocked(obtenerColaborador).mockResolvedValue({ id: 'e' } as never);
    jest.mocked(validarExistencia).mockResolvedValue(null);
    prisma.asistencia_marcacion.create.mockResolvedValue({ id: 'nueva' });
    // Act: ejecutar una única operación del componente.
    await caso.execute(
      {
        nro_documento: '09900001',
        fecha_hora: new Date('2026-09-01T14:00:00Z'),
        tipo_marcacion: 'ENTRADA',
        motivo: 'Regularización de prueba',
      },
      actor
    );
    // Assert: comprobar resultado, efectos y reglas de negocio.
    expect(prisma.asistencia_marcacion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        empleado_id: 'e',
        metodo: 'MANUAL',
        usuario_id: actor.id,
      }),
    });
    expect(prisma.incidencias_mes.updateMany).toHaveBeenCalledWith({
      where: {
        empleado_id: 'e',
        periodo: '2026-09',
        estado: 'PENDIENTE',
        vigente: true,
      },
      data: { vigente: false, version: { increment: 1 } },
    });
  });

  it('Debe guardar la referencia y el nombre original de la evidencia adjunta', async () => {
    // Arrange: el controlador ya almacenó la imagen en archivos/marcaciones.
    jest.mocked(obtenerColaborador).mockResolvedValue({ id: 'e' } as never);
    jest.mocked(validarExistencia).mockResolvedValue(null);
    prisma.asistencia_marcacion.create.mockResolvedValue({ id: 'nueva' });
    const evidencia = {
      url: '/archivos/marcaciones/1760000000000-evidencia.png',
      nombreOriginal: 'foto-reloj.png',
    };
    const eliminar = jest
      .spyOn(FileStorageUtil, 'eliminarArchivo')
      .mockResolvedValue(undefined);

    // Act
    await caso.execute(
      {
        nro_documento: '09900001',
        fecha_hora: new Date('2026-09-01T14:00:00Z'),
        tipo_marcacion: 'ENTRADA',
        motivo: 'Regularización con evidencia',
      },
      actor,
      evidencia
    );

    // Assert
    expect(prisma.asistencia_marcacion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        evidencia_url: evidencia.url,
        evidencia_nombre: 'foto-reloj.png',
      }),
    });
    expect(eliminar).not.toHaveBeenCalled();
  });

  it('Debe eliminar la evidencia si la marcación no supera la validación previa', async () => {
    // Arrange: una fecha futura se rechaza antes de abrir la transacción.
    jest.mocked(obtenerColaborador).mockResolvedValue({ id: 'e' } as never);
    const eliminar = jest
      .spyOn(FileStorageUtil, 'eliminarArchivo')
      .mockResolvedValue(undefined);

    // Act
    const operacion = caso.execute(
      {
        nro_documento: '09900001',
        fecha_hora: new Date(Date.now() + 24 * 60 * 60 * 1000),
        tipo_marcacion: 'ENTRADA',
        motivo: 'Regularización con evidencia',
      },
      actor,
      {
        url: '/archivos/marcaciones/1760000000000-evidencia.png',
        nombreOriginal: 'foto.png',
      }
    );

    // Assert
    await expect(operacion).rejects.toThrow(
      'No se pueden registrar marcaciones futuras.'
    );
    expect(eliminar).toHaveBeenCalledWith(
      '/archivos/marcaciones/1760000000000-evidencia.png'
    );
  });

  it('Debe eliminar la evidencia si falla la escritura en la base de datos', async () => {
    // Arrange: la transacción falla después de guardar el archivo en disco.
    jest.mocked(obtenerColaborador).mockResolvedValue({ id: 'e' } as never);
    jest.mocked(validarExistencia).mockResolvedValue(null);
    prisma.asistencia_marcacion.create.mockRejectedValue(
      new Error('Fallo de base de datos')
    );
    const eliminar = jest
      .spyOn(FileStorageUtil, 'eliminarArchivo')
      .mockResolvedValue(undefined);

    // Act
    const operacion = caso.execute(
      {
        nro_documento: '09900001',
        fecha_hora: new Date('2026-09-01T14:00:00Z'),
        tipo_marcacion: 'ENTRADA',
        motivo: 'Regularización con evidencia',
      },
      actor,
      {
        url: '/archivos/marcaciones/1760000000000-evidencia.pdf',
        nombreOriginal: 'parte.pdf',
      }
    );

    // Assert
    await expect(operacion).rejects.toThrow('Fallo de base de datos');
    expect(eliminar).toHaveBeenCalledWith(
      '/archivos/marcaciones/1760000000000-evidencia.pdf'
    );
  });

  it('Debe eliminar la evidencia si la marcación está duplicada', async () => {
    // Arrange: la validación de duplicidad corta la transacción.
    jest.mocked(obtenerColaborador).mockResolvedValue({ id: 'e' } as never);
    jest
      .mocked(validarExistencia)
      .mockResolvedValue({ id: 'existente' } as never);
    const eliminar = jest
      .spyOn(FileStorageUtil, 'eliminarArchivo')
      .mockResolvedValue(undefined);

    // Act
    const operacion = caso.execute(
      {
        nro_documento: '09900001',
        fecha_hora: new Date('2026-09-01T14:00:00Z'),
        tipo_marcacion: 'ENTRADA',
        motivo: 'Regularización con evidencia',
      },
      actor,
      {
        url: '/archivos/marcaciones/1760000000000-evidencia.jpg',
        nombreOriginal: 'foto.jpg',
      }
    );

    // Assert
    await expect(operacion).rejects.toThrow();
    expect(eliminar).toHaveBeenCalledWith(
      '/archivos/marcaciones/1760000000000-evidencia.jpg'
    );
  });
});
