import {
  invalidarResumenAsistencia,
  invalidarResumenesDesde,
} from '@/modules/asistencia/helpers/invalidar-resumen-asistencia.helper';

describe('Invalidación del resumen mensual de asistencia (ASI-F1)', () => {
  it('Debe marcar como no vigente el resumen pendiente de un período', async () => {
    // Arrange
    const tx = { incidencias_mes: { updateMany: jest.fn() } };

    // Act
    await invalidarResumenAsistencia(tx as never, 'emp-1', '2026-09');

    // Assert
    expect(tx.incidencias_mes.updateMany).toHaveBeenCalledWith({
      where: {
        empleado_id: 'emp-1',
        periodo: '2026-09',
        estado: 'PENDIENTE',
        vigente: true,
      },
      data: { vigente: false, version: { increment: 1 } },
    });
  });

  it('Debe marcar como no vigentes los resúmenes pendientes desde el período de la jornada', async () => {
    // Arrange
    const tx = { incidencias_mes: { updateMany: jest.fn() } };

    // Act
    await invalidarResumenesDesde(tx as never, 'emp-1', '2026-09');

    // Assert
    expect(tx.incidencias_mes.updateMany).toHaveBeenCalledWith({
      where: {
        empleado_id: 'emp-1',
        periodo: { gte: '2026-09' },
        estado: 'PENDIENTE',
        vigente: true,
      },
      data: { vigente: false, version: { increment: 1 } },
    });
  });
});
