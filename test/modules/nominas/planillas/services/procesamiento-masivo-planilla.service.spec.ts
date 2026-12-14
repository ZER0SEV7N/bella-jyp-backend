import { ProcesamientoMasivoPlanillasService } from '@/modules/nomina/planillas/services/procesamiento-masivo-planilla.service';
import {
  acumularResultadosLote,
  type ResumenLotePlanilla,
} from '@/modules/nomina/planillas/services/procesamiento-lote-planilla.base';
import { crearResumenObservaciones } from '@/modules/nomina/planillas/helpers/observaciones-planilla.helper';
import { cargarComunesPlanilla } from '@/modules/nomina/planillas/helpers/comunes-planilla.helper';
import { ConflictException } from '@nestjs/common';

jest.mock('@/modules/nomina/planillas/helpers/comunes-planilla.helper', () => ({
  cargarComunesPlanilla: jest.fn(),
}));

const comunesDelLote = {
  parametros: [],
  valores: {},
  comisiones: [],
  descansos: [],
} as never;

/**
 * Pruebas unitarias del orquestador de cálculo masivo (Mejora 1 / RNF-01).
 * Verifica que se procese en paralelo, que las reglas de negocio se informen por colaborador,
 * que los fallos técnicos se relancen para reintento y que las planillas validadas no se recalculen (PLA-F6).
 */
describe('ProcesamientoMasivoPlanillasService', () => {
  const actor = {
    id: '019a0000-0002-7000-8000-000000000003',
    ip: '127.0.0.1',
  };

  const prisma = {
    empleados: { count: jest.fn(), findMany: jest.fn() },
    historial_planillas: { findMany: jest.fn() },
  };
  const generar = { execute: jest.fn() };
  const caso = new ProcesamientoMasivoPlanillasService(
    prisma as never,
    generar as never
  );

  const crearJob = (periodo = '2026-09') => ({
    id: 'job',
    data: { dto: { periodo }, actor },
    updateProgress: jest.fn(),
  });

  // FIRST: cada prueba parte de mocks limpios y configura su propio escenario.
  beforeEach(() => {
    jest.clearAllMocks();
    // Por defecto no hay planilla previa para ningún colaborador.
    prisma.historial_planillas.findMany.mockResolvedValue([]);
    jest.mocked(cargarComunesPlanilla).mockResolvedValue(comunesDelLote);
  });

  it('Debe informar una falla de negocio y continuar con el grupo', async () => {
    // Arrange: dos colaboradores; el primero se calcula y el segundo falla por regla de negocio.
    prisma.empleados.count.mockResolvedValue(2);
    prisma.empleados.findMany
      .mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }])
      .mockResolvedValue([]);
    generar.execute.mockResolvedValueOnce({ id: 'p' }).mockRejectedValueOnce(
      new ConflictException({
        codigo: 'ASISTENCIA_NO_APROBADA',
        detail: 'Sin incidencia aprobada',
      })
    );
    const job = crearJob();

    // Act
    const resultado = await caso.procesar(job as never);

    // Assert: el lote termina PARCIAL y la observación lleva código y resumen (PLA-M13).
    expect(resultado.estado).toBe('PARCIAL');
    expect(resultado.fallidos).toBe(1);
    expect(resultado.errores).toEqual([
      {
        empleado_id: 'b',
        codigo: 'ASISTENCIA_NO_APROBADA',
        detalle: 'Sin incidencia aprobada',
      },
    ]);
    expect(resultado.total_observaciones).toBe(1);
    expect(resultado.resumen_por_codigo).toEqual({
      ASISTENCIA_NO_APROBADA: 1,
    });
    expect(generar.execute).toHaveBeenCalledTimes(2);
    expect(job.updateProgress).toHaveBeenCalled();
  });

  it('Debe aislar el ConflictException de reintentos agotados sin fallar el trabajo', async () => {
    // Arrange: un colaborador agota los reintentos de `transaccionAuditada` (409) y otro termina bien.
    prisma.empleados.count.mockResolvedValue(2);
    prisma.empleados.findMany
      .mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }])
      .mockResolvedValue([]);
    generar.execute.mockImplementation(async (empleadoId: string) => {
      if (empleadoId === 'a')
        throw new ConflictException(
          'Conflicto de concurrencia al guardar la operación.'
        );
      return { id: 'planilla' };
    });
    const job = crearJob();

    // Act: procesar el lote completo.
    const resultado = await caso.procesar(job as never);

    // Assert: el job termina PARCIAL, no se relanza el conflicto y el otro colaborador se guarda.
    expect(resultado.estado).toBe('PARCIAL');
    expect(resultado.correctos).toBe(1);
    expect(resultado.fallidos).toBe(1);
    expect(resultado.errores[0].empleado_id).toBe('a');
    expect(job.updateProgress).toHaveBeenCalledWith(
      expect.objectContaining({ correctos: 1, fallidos: 1 })
    );
  });

  it('Debe cargar una sola vez los datos comunes y pasarlos a cada colaborador', async () => {
    // Arrange: dos colaboradores del mismo período.
    prisma.empleados.count.mockResolvedValue(2);
    prisma.empleados.findMany
      .mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }])
      .mockResolvedValue([]);
    generar.execute.mockResolvedValue({ id: 'planilla' });
    const job = crearJob('2026-10');

    // Act: procesar el lote.
    await caso.procesar(job as never);

    // Assert: parámetros, comisiones y calendario se leen una vez por lote, no por persona.
    expect(cargarComunesPlanilla).toHaveBeenCalledTimes(1);
    expect(cargarComunesPlanilla).toHaveBeenCalledWith(prisma, '2026-10');
    expect(generar.execute).toHaveBeenCalledWith(
      'a',
      '2026-10',
      actor,
      'job',
      comunesDelLote
    );
    expect(generar.execute).toHaveBeenCalledWith(
      'b',
      '2026-10',
      actor,
      'job',
      comunesDelLote
    );
  });

  it('Debe relanzar los errores técnicos para que BullMQ reintente el trabajo', async () => {
    // Arrange: un colaborador cuyo cálculo falla por un error de infraestructura.
    prisma.empleados.count.mockResolvedValue(1);
    prisma.empleados.findMany.mockResolvedValue([{ id: 'a' }]);
    generar.execute.mockRejectedValue(new Error('Hilo interrumpido'));

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(caso.procesar(crearJob() as never)).rejects.toThrow(
      'Hilo interrumpido'
    );
  });

  it.each(['CONGELADO', 'DECLARADO'])(
    'Debe omitir una planilla %s sin recalcularla ni marcarla como falla (PLA-F6)',
    async (estado) => {
      // Arrange: la planilla ya fue validada en un trabajo anterior.
      prisma.empleados.count.mockResolvedValue(1);
      prisma.empleados.findMany
        .mockResolvedValueOnce([{ id: 'a' }])
        .mockResolvedValue([]);
      prisma.historial_planillas.findMany.mockResolvedValue([
        { empleado_id: 'a', estado, snapshot_calculo: null },
      ]);

      // Act
      const resultado = await caso.procesar(crearJob() as never);

      // Assert: no se recalcula, el lote termina COMPLETADO y el contador lo refleja.
      expect(generar.execute).not.toHaveBeenCalled();
      expect(resultado.estado).toBe('COMPLETADO');
      expect(resultado.omitidas_por_estado).toBe(1);
    }
  );

  it('Debe contar el total real y agrupar por código aunque el listado se corte en 100 (PLA-M13)', () => {
    // Arrange: 150 fallos con el mismo código.
    const resumen: ResumenLotePlanilla = {
      procesados: 0,
      correctos: 0,
      fallidos: 0,
      omitidasPorEstado: 0,
      errores: [],
      observaciones: crearResumenObservaciones(),
    };
    const resultados = Array.from({ length: 150 }, (_, indice) => ({
      tipo: 'ERROR' as const,
      error: {
        empleado_id: `e-${indice}`,
        codigo: 'SIN_JORNADA' as const,
        detalle: 'Sin jornada vigente',
      },
    }));

    // Act
    acumularResultadosLote(resumen, resultados);

    // Assert: el detalle se corta, pero el total y el resumen conservan las 150 observaciones.
    expect(resumen.errores).toHaveLength(100);
    expect(resumen.fallidos).toBe(150);
    expect(resumen.observaciones.porCodigo).toEqual({ SIN_JORNADA: 150 });
  });
});
