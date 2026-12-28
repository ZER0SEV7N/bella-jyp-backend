import { ObtenerPlanillaUseCase } from '@/modules/nomina/planillas/use-case/planillas/obtenerPlanilla.useCase';

// Prueba aislada: Arrange prepara mocks; Act ejecuta; Assert verifica el comportamiento.
describe('ObtenerPlanillaUseCase', () => {
  const prisma = { historial_planillas: { findUnique: jest.fn() } };
  const caso = new ObtenerPlanillaUseCase(prisma as never);

  beforeEach(() => jest.clearAllMocks());

  it('Debe excluir una planilla eliminada', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    prisma.historial_planillas.findUnique.mockResolvedValue(null);
    // Act: ejecutar una única operación del componente.
    const r = caso.execute('planilla');
    // Assert: comprobar resultado, efectos y reglas de negocio.
    await expect(r).rejects.toThrow('no existe');
    expect(prisma.historial_planillas.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'planilla', deleted_at: null },
      })
    );
  });

  it('Debe devolver el colaborador desde la cabecera del snapshot y ocultar campos internos', async () => {
    // Arrange: planilla con snapshot histórico y datos actuales distintos del legajo.
    prisma.historial_planillas.findUnique.mockResolvedValue({
      id: 'planilla-1',
      periodo: '2026-09',
      estado: 'CONGELADO',
      fuente_hash: 'hash-interno',
      snapshot_calculo: {
        cabecera: {
          nombre_completo: 'Ana Pérez Gómez',
          nro_documento: '12345678',
          cargo: 'Analista de Nómina',
          area: 'Administración',
          regimen_pension: 'ONP',
          asignacion_familiar: true,
          dias_laborados: 30,
        },
      },
      empleados: {
        nombre: 'Ana',
        apellido: 'Pérez Gómez',
        nro_documento: '12345678',
        asig_familiar: false,
        cargo: { nombre: 'Cargo actual' },
        area: { nombre: 'Área actual' },
        dato_financiero: { regimen_pension: { nombre: 'SPP / AFP' } },
      },
    });

    // Act: obtener el detalle público de la planilla.
    const r = await caso.execute('planilla-1');

    // Assert: el colaborador usa la cabecera histórica y no se exponen campos internos.
    expect(r.colaborador).toEqual({
      nombre_completo: 'Ana Pérez Gómez',
      nro_documento: '12345678',
      cargo: 'Analista de Nómina',
      area: 'Administración',
      regimen_pension: 'ONP',
      asignacion_familiar: true,
    });
    expect(r).not.toHaveProperty('snapshot_calculo');
    expect(r).not.toHaveProperty('fuente_hash');
    expect(r).not.toHaveProperty('empleados');
    expect(r.id).toBe('planilla-1');
  });

  it('Debe completar el colaborador con los datos actuales si el snapshot no tiene cabecera', async () => {
    // Arrange: planilla sin snapshot y relación de empleado disponible como respaldo.
    prisma.historial_planillas.findUnique.mockResolvedValue({
      id: 'planilla-2',
      periodo: '2026-10',
      estado: 'ABIERTO',
      fuente_hash: null,
      snapshot_calculo: null,
      empleados: {
        nombre: 'Luis',
        apellido: 'Quispe Rojas',
        nro_documento: '87654321',
        asig_familiar: true,
        cargo: { nombre: 'Operario' },
        area: { nombre: 'Planta' },
        dato_financiero: { regimen_pension: { nombre: 'SPP / AFP' } },
      },
    });

    // Act: obtener el detalle público de la planilla.
    const r = await caso.execute('planilla-2');

    // Assert: se usa el respaldo del legajo y los campos internos siguen ocultos.
    expect(r.colaborador).toEqual({
      nombre_completo: 'Luis Quispe Rojas',
      nro_documento: '87654321',
      cargo: 'Operario',
      area: 'Planta',
      regimen_pension: 'SPP / AFP',
      asignacion_familiar: true,
    });
    expect(r).not.toHaveProperty('snapshot_calculo');
    expect(r).not.toHaveProperty('fuente_hash');
  });

  it('Debe conservar el registro completo para la generación interna de boletas', async () => {
    // Arrange: modo interno solicitado por el caso de uso de boleta PDF.
    const planillaCompleta = {
      id: 'planilla-3',
      periodo: '2026-09',
      estado: 'CONGELADO',
      snapshot_calculo: { base: '1500' },
      fuente_hash: 'hash-interno',
    };
    prisma.historial_planillas.findUnique.mockResolvedValue(planillaCompleta);

    // Act: ejecutar en modo interno.
    const r = await caso.execute('planilla-3', true);

    // Assert: se devuelve la fila completa sin construir el objeto público.
    expect(r).toBe(planillaCompleta);
    expect(prisma.historial_planillas.findUnique).toHaveBeenCalledWith({
      where: { id: 'planilla-3', deleted_at: null },
    });
  });
});
