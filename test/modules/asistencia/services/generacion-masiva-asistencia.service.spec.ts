import { ConflictException } from '@nestjs/common';
import {
  CONCURRENCIA_ASISTENCIA_DEFECTO,
  GeneracionMasivaAsistenciaService,
} from '@/modules/asistencia/services/generacion-masiva-asistencia.service';

/** Prueba aislada: Arrange prepara mocks; Act ejecuta; Assert verifica el comportamiento. */
describe('GeneracionMasivaAsistenciaService', () => {
  const actor = {
    id: '019a0000-0002-7000-8000-000000000003',
    ip: '127.0.0.1',
  };
  const prisma = { empleados: { findMany: jest.fn() } },
    generar = { execute: jest.fn() };
  const caso = new GeneracionMasivaAsistenciaService(
    prisma as never,
    generar as never
  );

  // FIRST: cada prueba parte de mocks limpios y configura su propio escenario.
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('Debe informar errores por empleado y continuar el lote', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    prisma.empleados.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
    generar.execute
      .mockResolvedValueOnce({ id: 'i', estado: 'PENDIENTE' })
      .mockRejectedValueOnce(new Error('Sin jornada'));
    // Act: ejecutar una única operación del componente.
    const r = await caso.generar({ periodo: '2026-09', limite: 30 }, actor);
    // Assert: comprobar resultado, efectos y reglas de negocio.
    expect(r.total_procesados).toBe(1);
    expect(r.errores).toBe(1);
    expect(r.detalle[1].error).toBe('Sin jornada');
  });

  it('Debe registrar un conflicto 409 de un colaborador sin tumbar el lote', async () => {
    // Arrange: el segundo colaborador agota los reintentos de la transacción.
    prisma.empleados.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
    generar.execute
      .mockResolvedValueOnce({ id: 'i', estado: 'PENDIENTE' })
      .mockRejectedValueOnce(
        new ConflictException(
          'Conflicto de concurrencia al guardar la operación. Vuelva a intentarlo.'
        )
      );

    // Act: procesar el lote.
    const r = await caso.generar({ periodo: '2026-09', limite: 30 }, actor);

    // Assert: el conflicto queda en el detalle y el resto del lote termina.
    expect(r.total_procesados).toBe(1);
    expect(r.errores).toBe(1);
    expect(r.detalle[1]).toEqual({
      empleado_id: 'b',
      error:
        'Conflicto de concurrencia al guardar la operación. Vuelva a intentarlo.',
    });
  });

  it('Debe propagar el error al solicitar un único empleado', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    prisma.empleados.findMany.mockResolvedValue([{ id: 'a' }]);
    generar.execute.mockRejectedValue(new Error('Sin jornada'));
    // Act: ejecutar una única operación del componente.
    const r = caso.generar(
      { periodo: '2026-09', limite: 30, empleado_id: 'a' },
      actor
    );
    // Assert: comprobar resultado, efectos y reglas de negocio.
    await expect(r).rejects.toThrow('Sin jornada');
  });

  it('Debe acotar a seis las generaciones simultáneas del lote', async () => {
    // Arrange: doce colaboradores y una generación que queda pendiente hasta liberarla.
    const total = 12;
    prisma.empleados.findMany.mockResolvedValue(
      Array.from({ length: total }, (_, indice) => ({ id: `e-${indice}` }))
    );
    let activos = 0;
    let maximo = 0;
    const liberar: Array<() => void> = [];
    generar.execute.mockImplementation(
      () =>
        new Promise((resolver) => {
          activos += 1;
          maximo = Math.max(maximo, activos);
          liberar.push(() => {
            activos -= 1;
            resolver({ id: 'i', estado: 'PENDIENTE' });
          });
        })
    );

    // Act: iniciar el lote y dejar que la selección arranque a los trabajadores.
    const lote = caso.generar({ periodo: '2026-09', limite: total }, actor);
    await new Promise((resolver) => setImmediate(resolver));

    // Assert: solo hay seis en vuelo; al liberar, el tope se mantiene y terminan todos.
    expect(maximo).toBe(CONCURRENCIA_ASISTENCIA_DEFECTO);
    while (liberar.length) {
      liberar.shift()!();
      await new Promise((resolver) => setImmediate(resolver));
    }
    const resultado = await lote;
    expect(resultado.total_procesados).toBe(total);
    expect(maximo).toBe(CONCURRENCIA_ASISTENCIA_DEFECTO);
  });
});
