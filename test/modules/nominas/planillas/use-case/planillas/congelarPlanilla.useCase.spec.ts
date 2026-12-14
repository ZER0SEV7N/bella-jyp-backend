//test/modules/nomina/planillas/use-case/planillas/congelarPlanilla.useCase.spec.ts
import { NotFoundException } from '@nestjs/common';
import { CongelarPlanillaUseCase } from '@/modules/nomina/planillas/use-case/planillas/congelarPlanilla.useCase';
import { prepararPlanilla } from '@/modules/nomina/planillas/helpers/preparar-planilla.helper';

jest.mock('@/common/utils/transaccion-auditada.util', () => ({
  transaccionAuditada: jest.fn(
    (p: unknown, _a: unknown, fn: (tx: unknown) => unknown) => fn(p)
  ),
  bloquearEmpleado: jest.fn(),
}));
jest.mock('@/modules/nomina/planillas/helpers/preparar-planilla.helper');

// * Pruebas unitarias para CongelarPlanillaUseCase siguiendo el patrón AAA (Arrange, Act, Assert).
describe('CongelarPlanillaUseCase: validación y cierre contable', () => {
  const prisma = {
    historial_planillas: { findUnique: jest.fn(), update: jest.fn() },
  };
  const pool = { calcular: jest.fn() };
  const cache = { invalidate: jest.fn() };
  const caso = new CongelarPlanillaUseCase(
    prisma as never,
    pool as never,
    cache as never
  );
  const actor = { id: 'contador-uuid', ip: '127.0.0.1' };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.historial_planillas.findUnique.mockResolvedValue({
      id: 'planilla',
      empleado_id: 'empleado',
      periodo: '2026-09',
      version: 1,
      fuente_hash: 'hash',
      snapshot_calculo: {},
      neto_a_pagar: '1000',
    });
    jest.mocked(prepararPlanilla).mockResolvedValue({
      hash: 'hash',
      entrada: {},
      empresa: {
        nombreEmpresa: 'J&P PERIFERICOS SAC',
        ruc: '20545122520',
        direccion: 'Jr. Emilio Fernández 160',
      },
    } as never);
    pool.calcular.mockResolvedValue({
      version_motor: 'version',
      neto_a_pagar: '1000',
    });
    prisma.historial_planillas.update.mockResolvedValue({
      id: 'planilla',
      periodo: '2026-09',
      estado: 'CONGELADO',
      version: 2,
    });
  });

  it('Debe congelar la planilla incrementando la versión cuando las fuentes y montos concilian', async () => {
    // Arrange
    const dto = { version: 1, motivo: 'Revisado y validado por contador' };

    // Act
    const r = await caso.execute('planilla', dto, actor);

    // Assert
    expect(prisma.historial_planillas.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'planilla', version: 1, estado: 'ABIERTO' },
        data: expect.objectContaining({
          estado: 'CONGELADO',
          validado_por: actor.id,
          comentarios: dto.motivo,
          version: { increment: 1 },
        }) as unknown,
      })
    );
    expect(r.estado).toBe('CONGELADO');
  });

  it('Debe rechazar el cierre si cambió la huella de las fuentes del cálculo', async () => {
    // Arrange
    jest.mocked(prepararPlanilla).mockResolvedValue({ hash: 'otra' } as never);

    // Act
    const r = caso.execute(
      'planilla',
      { version: 1, motivo: 'Prueba de concurrencia' },
      actor
    );

    // Assert
    await expect(r).rejects.toMatchObject({
      response: expect.objectContaining({
        codigo: 'FUENTES_CAMBIARON',
        title: 'Planilla desactualizada',
      }),
    });
    expect(prisma.historial_planillas.update).not.toHaveBeenCalled();
  });

  it('Debe lanzar NotFoundException si la planilla no existe y ConflictException si la versión cambió', async () => {
    // Arrange
    prisma.historial_planillas.findUnique.mockResolvedValueOnce(null);

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      caso.execute('inexistente', { version: 1, motivo: 'Motivo' }, actor)
    ).rejects.toThrow(NotFoundException);

    // Arrange: versión distinta
    await expect(
      caso.execute('planilla', { version: 99, motivo: 'Motivo' }, actor)
    ).rejects.toMatchObject({
      response: expect.objectContaining({ codigo: 'PLANILLA_VERSION' }),
    });
  });

  it('Debe rechazar si los montos recalculados no concilian o faltan datos de la empresa', async () => {
    // Arrange: monto distinto
    pool.calcular.mockResolvedValueOnce({
      version_motor: 'v',
      neto_a_pagar: '999.99',
    });

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      caso.execute('planilla', { version: 1, motivo: 'Motivo' }, actor)
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        codigo: 'MONTOS_NO_CONCILIAN',
        title: 'Montos no conciliados',
      }),
    });

    // Arrange: RUC inválido en empresa
    jest.mocked(prepararPlanilla).mockResolvedValueOnce({
      hash: 'hash',
      entrada: {},
      empresa: { nombreEmpresa: 'DEMO', ruc: '123', direccion: 'Dir' },
    } as never);
    const empresaIncompleta = caso.execute(
      'planilla',
      { version: 1, motivo: 'Motivo' },
      actor
    );

    // Assert: código estable y mensaje sin nombres de variables de entorno.
    await expect(empresaIncompleta).rejects.toMatchObject({
      response: expect.objectContaining({
        codigo: 'EMPRESA_INCOMPLETA',
        detail: expect.not.stringContaining('EMPRESA_NOMBRE'),
      }),
    });
  });
});
