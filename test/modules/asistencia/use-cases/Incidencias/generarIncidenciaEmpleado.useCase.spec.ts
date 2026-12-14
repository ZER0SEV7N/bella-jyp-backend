import { GenerarIncidenciaEmpleadoUseCase } from '@/modules/asistencia/use-cases/Incidencias/generarIncidenciaEmpleado.useCase';
import {
  bloquearEmpleado,
  bloquearPeriodoCompartido,
  transaccionAuditada,
} from '@/common/utils/transaccion-auditada.util';
import { Prisma } from '@prisma/client';
jest.mock('@/common/utils/transaccion-auditada.util', () => ({
  transaccionAuditada: jest.fn((_p, _a, fn) => fn(_p)),
  bloquearEmpleado: jest.fn(),
  bloquearPeriodoCompartido: jest.fn(),
}));
jest.mock('@/modules/asistencia/helpers/periodo-editable.helper', () => ({
  validarPeriodoEditable: jest.fn(),
}));
import { contexto } from '../../../../fixtures/motores.fixture';
import {
  cargarContextoAsistencia,
  huellaAsistencia,
} from '@/modules/asistencia/helpers/asistencia-contexto.helper';
jest.mock('@/modules/asistencia/helpers/asistencia-contexto.helper');
// Prueba aislada: Arrange prepara mocks; Act ejecuta; Assert verifica el comportamiento.
describe('GenerarIncidenciaEmpleadoUseCase', () => {
  const actor = {
    id: '019a0000-0002-7000-8000-000000000003',
    ip: '127.0.0.1',
  };
  const prisma = { incidencias_mes: { upsert: jest.fn() } };
  const caso = new GenerarIncidenciaEmpleadoUseCase(prisma as never);
  // FIRST: cada prueba parte de mocks limpios y configura su propio escenario.
  beforeEach(() => {
    jest.clearAllMocks();
  });
  it('Debe calcular el resumen real y mantiene el estado pendiente de aprobación', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    jest
      .mocked(cargarContextoAsistencia)
      .mockResolvedValue(contexto() as never);
    jest.mocked(huellaAsistencia).mockReturnValue('hash');
    prisma.incidencias_mes.upsert.mockResolvedValue({ id: 'resumen' });
    // Act: ejecutar una única operación del componente.
    const r = await caso.execute('empleado', '2026-09', actor);
    // Assert: comprobar resultado, efectos y reglas de negocio.
    expect(r.id).toBe('resumen');
    expect(prisma.incidencias_mes.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          empleado_id: 'empleado',
          estado: 'PENDIENTE',
          aprobado_por: null,
          fuente_hash: 'hash',
          vigente: true,
        }),
      })
    );
  });
  it('Debe tomar el período compartido y el empleado en orden, con ReadCommitted', async () => {
    // Arrange: el contexto y la huella se resuelven con mocks para aislar los candados.
    jest
      .mocked(cargarContextoAsistencia)
      .mockResolvedValue(contexto() as never);
    jest.mocked(huellaAsistencia).mockReturnValue('hash');
    prisma.incidencias_mes.upsert.mockResolvedValue({ id: 'resumen' });

    // Act: generar el resumen de un colaborador.
    await caso.execute('empleado', '2026-09', actor);

    // Assert: período antes que empleado, ambos antes de leer las fuentes y con ReadCommitted.
    const periodo = jest.mocked(bloquearPeriodoCompartido).mock
      .invocationCallOrder[0];
    const empleado = jest.mocked(bloquearEmpleado).mock.invocationCallOrder[0];
    const lectura = jest.mocked(cargarContextoAsistencia).mock
      .invocationCallOrder[0];
    expect(periodo).toBeLessThan(empleado);
    expect(empleado).toBeLessThan(lectura);
    expect(bloquearPeriodoCompartido).toHaveBeenCalledWith(prisma, '2026-09');
    expect(bloquearEmpleado).toHaveBeenCalledWith(prisma, 'empleado');
    expect(transaccionAuditada).toHaveBeenCalledWith(
      prisma,
      actor,
      expect.any(Function),
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
    );
  });
});
