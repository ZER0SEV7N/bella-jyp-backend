import { ResolverDiaAsistenciaUseCase } from '@/modules/asistencia/use-cases/asistencias/resolverDiaAsistencia.useCase';
jest.mock('@/common/utils/transaccion-auditada.util', () => ({
  transaccionAuditada: jest.fn((_p, _a, fn) => fn(_p)),
  bloquearEmpleado: jest.fn(),
}));
jest.mock('@/modules/asistencia/helpers/periodo-editable.helper', () => ({
  validarPeriodoEditable: jest.fn(),
}));
// Prueba aislada: Arrange prepara mocks; Act ejecuta; Assert verifica el comportamiento.
describe('ResolverDiaAsistenciaUseCase', () => {
  const actor = {
    id: '019a0000-0002-7000-8000-000000000003',
    ip: '127.0.0.1',
  };
  const prisma = {
    empleados: { findUnique: jest.fn() },
    asistencia_decision: { upsert: jest.fn() },
    incidencias_mes: { updateMany: jest.fn() },
  };
  const caso = new ResolverDiaAsistenciaUseCase(prisma as never);
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.incidencias_mes.updateMany.mockResolvedValue({ count: 1 });
  });
  it('Debe garantizar que no crea una decisión para un empleado inexistente', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    prisma.empleados.findUnique.mockResolvedValue(null);
    // Act: ejecutar una única operación del componente.
    const r = caso.execute(
      {
        empleado_id: '019a0000-0001-7000-8000-000000000001',
        fecha: '2026-09-01',
        tipo: 'AUSENCIA',
        resultado: 'FALTA_INJUSTIFICADA',
        referencia_evidencia: 'Evidencia demo',
        motivo: 'Revisión ficticia',
      } as never,
      actor
    );
    // Assert: comprobar resultado, efectos y reglas de negocio.
    await expect(r).rejects.toThrow('colaborador no existe');
    expect(prisma.asistencia_decision.upsert).not.toHaveBeenCalled();
  });

  it('Debe rechazar una fecha futura antes de abrir la transacción', async () => {
    // Arrange: una fecha posterior al día actual en Lima.
    const dto = {
      empleado_id: '019a0000-0001-7000-8000-000000000001',
      fecha: '2999-01-01',
      tipo: 'AUSENCIA',
      resultado: 'FALTA_INJUSTIFICADA',
      referencia_evidencia: 'Evidencia demo',
      motivo: 'Revisión ficticia',
    };

    // Act: resolver el día futuro.
    const operacion = caso.execute(dto as never, actor);

    // Assert: no se bloquea al empleado ni se escribe una decisión.
    await expect(operacion).rejects.toThrow(
      'No se puede resolver una jornada futura.'
    );
    expect(prisma.empleados.findUnique).not.toHaveBeenCalled();
    expect(prisma.asistencia_decision.upsert).not.toHaveBeenCalled();
  });

  it('Debe rechazar un DTO que no cumple el contrato', async () => {
    // Arrange: fecha y tipo inválidos para el esquema compartido.
    const dto = {
      empleado_id: '019a0000-0001-7000-8000-000000000001',
      fecha: '2026-13-40',
      tipo: 'INEXISTENTE',
      motivo: '',
    };

    // Act: resolver el día.
    const operacion = caso.execute(dto as never, actor);

    // Assert: falla antes de cualquier consulta.
    await expect(operacion).rejects.toThrow();
    expect(prisma.empleados.findUnique).not.toHaveBeenCalled();
  });

  it('Debe registrar la decisión con versión incremental y actor', async () => {
    // Arrange: el empleado existe y el período es editable.
    const { validarPeriodoEditable } = jest.requireMock(
      '@/modules/asistencia/helpers/periodo-editable.helper'
    ) as { validarPeriodoEditable: jest.Mock };
    validarPeriodoEditable.mockResolvedValue(undefined);
    prisma.empleados.findUnique.mockResolvedValue({
      id: '019a0000-0001-7000-8000-000000000001',
    });
    prisma.asistencia_decision.upsert.mockResolvedValue({
      id: 'decision-1',
      version: 2,
    });
    const dto = {
      empleado_id: '019a0000-0001-7000-8000-000000000001',
      fecha: '2026-09-01',
      tipo: 'AUSENCIA',
      resultado: 'FALTA_INJUSTIFICADA',
      referencia_evidencia: 'Evidencia demo',
      motivo: 'Revisión válida',
    };

    // Act: resolver el día.
    const resultado = await caso.execute(dto as never, actor);

    // Assert: el upsert usa la clave natural y audita al actor.
    expect(resultado).toEqual({ id: 'decision-1', version: 2 });
    expect(prisma.asistencia_decision.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          empleado_id_fecha_tipo: {
            empleado_id: dto.empleado_id,
            fecha: new Date('2026-09-01T00:00:00.000Z'),
            tipo: 'AUSENCIA',
          },
        },
        create: expect.objectContaining({
          empleado_id: dto.empleado_id,
          usuario_id: actor.id,
        }) as unknown,
        update: expect.objectContaining({
          usuario_id: actor.id,
          version: { increment: 1 },
        }) as unknown,
      })
    );
    expect(prisma.incidencias_mes.updateMany).toHaveBeenCalledWith({
      where: {
        empleado_id: dto.empleado_id,
        periodo: '2026-09',
        estado: 'PENDIENTE',
        vigente: true,
      },
      data: { vigente: false, version: { increment: 1 } },
    });
  });

  it('Debe propagar el rechazo del período no editable sin escribir', async () => {
    // Arrange: el período ya tiene planilla cerrada o incidencias aprobadas.
    const { validarPeriodoEditable } = jest.requireMock(
      '@/modules/asistencia/helpers/periodo-editable.helper'
    ) as { validarPeriodoEditable: jest.Mock };
    validarPeriodoEditable.mockRejectedValue(
      new Error('El período ya está cerrado.')
    );

    // Act: resolver el día.
    const operacion = caso.execute(
      {
        empleado_id: '019a0000-0001-7000-8000-000000000001',
        fecha: '2026-09-01',
        tipo: 'AUSENCIA',
        resultado: 'FALTA_INJUSTIFICADA',
        referencia_evidencia: 'Evidencia demo',
        motivo: 'Revisión ficticia',
      } as never,
      actor
    );

    // Assert: la regla de negocio detiene la escritura.
    await expect(operacion).rejects.toThrow('El período ya está cerrado.');
    expect(prisma.empleados.findUnique).not.toHaveBeenCalled();
    expect(prisma.asistencia_decision.upsert).not.toHaveBeenCalled();
  });
});
