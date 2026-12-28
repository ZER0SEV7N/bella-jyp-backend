import {
  claveEmpleadoPeriodo,
  esNovedadEditable,
  obtenerEstadosPlanillaNovedades,
} from '@/modules/nomina/planillas/helpers/planilla-novedad.helper';

describe('Helper de estado de planilla para novedades (PLA-M11)', () => {
  it('Debe indicar que solo CONGELADO y DECLARADO bloquean la edición de novedades', () => {
    // Arrange y Act
    const resultados = {
      sinPlanilla: esNovedadEditable(null),
      abierto: esNovedadEditable('ABIERTO'),
      revision: esNovedadEditable('EN_REVISION'),
      congelado: esNovedadEditable('CONGELADO'),
      declarado: esNovedadEditable('DECLARADO'),
    };

    // Assert
    expect(resultados).toEqual({
      sinPlanilla: true,
      abierto: true,
      revision: true,
      congelado: false,
      declarado: false,
    });
  });

  it('Debe consultar una sola vez los estados de planilla deduplicando empleado y período', async () => {
    // Arrange: dos novedades del mismo empleado/período y una de otro período.
    const prisma = {
      historial_planillas: {
        findMany: jest.fn().mockResolvedValue([
          { empleado_id: 'e1', periodo: '2026-11', estado: 'ABIERTO' },
          { empleado_id: 'e2', periodo: '2026-11', estado: 'CONGELADO' },
        ]),
      },
    };

    // Act
    const mapa = await obtenerEstadosPlanillaNovedades(prisma as never, [
      { empleado_id: 'e1', periodo: '2026-11' },
      { empleado_id: 'e1', periodo: '2026-11' },
      { empleado_id: 'e2', periodo: '2026-11' },
    ]);

    // Assert
    expect(prisma.historial_planillas.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          deleted_at: null,
          OR: [
            { empleado_id: 'e1', periodo: '2026-11' },
            { empleado_id: 'e2', periodo: '2026-11' },
          ],
        },
      })
    );
    expect(mapa.get(claveEmpleadoPeriodo('e1', '2026-11'))).toBe('ABIERTO');
    expect(mapa.get(claveEmpleadoPeriodo('e2', '2026-11'))).toBe('CONGELADO');
  });

  it('Debe devolver un mapa vacío sin consultar si no hay pares de novedades', async () => {
    // Arrange
    const prisma = { historial_planillas: { findMany: jest.fn() } };

    // Act
    const mapa = await obtenerEstadosPlanillaNovedades(prisma as never, []);

    // Assert
    expect(mapa.size).toBe(0);
    expect(prisma.historial_planillas.findMany).not.toHaveBeenCalled();
  });
});
