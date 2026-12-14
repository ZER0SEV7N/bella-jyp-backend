import { Prisma } from '@prisma/client';
import { sincronizarJornadaInicialEmpleado } from '@/modules/RRHH/common/sincronizar-jornada-inicial.helper';
import { horario } from '../../../fixtures/motores.fixture';

describe('sincronizarJornadaInicialEmpleado', () => {
  const tx = {
    asistencia_jornada: { findUnique: jest.fn(), create: jest.fn() },
    jornada: { findUnique: jest.fn() },
  };
  const fechaInicio = new Date('2026-09-01');
  const parametros = {
    empleadoId: 'empleado-1',
    jornadaId: 'jornada-1',
    fechaInicio,
    usuarioId: 'usuario-1',
  };

  function jornadaValida(overrides: Record<string, unknown> = {}) {
    return {
      id: 'jornada-1',
      turno: 'MANANA',
      horario_semanal: horario,
      total_horas_semana: new Prisma.Decimal(40),
      tolerancia_minutos: 5,
      ...overrides,
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    tx.asistencia_jornada.findUnique.mockResolvedValue(null);
    tx.jornada.findUnique.mockResolvedValue(jornadaValida());
    tx.asistencia_jornada.create.mockResolvedValue({ id: 'asignacion-1' });
  });

  it('Debe omitir la sincronización cuando falta la jornada o el actor', async () => {
    // Arrange: alta sin jornada asignada y alta sin usuario responsable.
    const sinJornada = { ...parametros, jornadaId: null };
    const sinUsuario = { ...parametros, usuarioId: undefined };

    // Act: intentar sincronizar ambos escenarios.
    const rSinJornada = await sincronizarJornadaInicialEmpleado(
      tx as never,
      sinJornada
    );
    const rSinUsuario = await sincronizarJornadaInicialEmpleado(
      tx as never,
      sinUsuario
    );

    // Assert: no consulta ni escribe en la base de datos.
    expect(rSinJornada).toBe(false);
    expect(rSinUsuario).toBe(false);
    expect(tx.asistencia_jornada.findUnique).not.toHaveBeenCalled();
    expect(tx.asistencia_jornada.create).not.toHaveBeenCalled();
  });

  it('Debe evitar duplicar la asignación en la misma fecha', async () => {
    // Arrange: ya existe una fotografía para el empleado desde la fecha de ingreso.
    tx.asistencia_jornada.findUnique.mockResolvedValue({ id: 'existente' });

    // Act: sincronizar la jornada inicial.
    const resultado = await sincronizarJornadaInicialEmpleado(
      tx as never,
      parametros
    );

    // Assert: no crea otra asignación ni consulta la jornada.
    expect(resultado).toBe(false);
    expect(tx.jornada.findUnique).not.toHaveBeenCalled();
    expect(tx.asistencia_jornada.create).not.toHaveBeenCalled();
  });

  it('Debe omitir la asignación cuando la jornada no existe o no está activa', async () => {
    // Arrange: la consulta de jornada no devuelve registros.
    tx.jornada.findUnique.mockResolvedValue(null);

    // Act: sincronizar la jornada inicial.
    const resultado = await sincronizarJornadaInicialEmpleado(
      tx as never,
      parametros
    );

    // Assert: no se crea la fotografía.
    expect(resultado).toBe(false);
    expect(tx.asistencia_jornada.create).not.toHaveBeenCalled();
  });

  it.each(['ROTATIVO', 'NOCHE'])(
    'Debe omitir la fotografía para una jornada %s',
    async (turno) => {
      // Arrange: la jornada existe pero no es fija diurna.
      tx.jornada.findUnique.mockResolvedValue(jornadaValida({ turno }));

      // Act: sincronizar la jornada inicial.
      const resultado = await sincronizarJornadaInicialEmpleado(
        tx as never,
        parametros
      );

      // Assert: el motor mensual no recibe una jornada incompatible.
      expect(resultado).toBe(false);
      expect(tx.asistencia_jornada.create).not.toHaveBeenCalled();
    }
  );

  it('Debe omitir la asignación cuando el horario semanal no cumple el contrato', async () => {
    // Arrange: el horario guardado no tiene los siete días requeridos.
    tx.jornada.findUnique.mockResolvedValue(
      jornadaValida({ horario_semanal: { lunes: '09:00' } })
    );

    // Act: sincronizar la jornada inicial.
    const resultado = await sincronizarJornadaInicialEmpleado(
      tx as never,
      parametros
    );

    // Assert: no se persiste una fotografía inválida.
    expect(resultado).toBe(false);
    expect(tx.asistencia_jornada.create).not.toHaveBeenCalled();
  });

  it('Debe omitir la asignación cuando el total de horas no coincide con el horario', async () => {
    // Arrange: la jornada declara 48 horas pero el horario suma 40.
    tx.jornada.findUnique.mockResolvedValue(
      jornadaValida({ total_horas_semana: new Prisma.Decimal(48) })
    );

    // Act: sincronizar la jornada inicial.
    const resultado = await sincronizarJornadaInicialEmpleado(
      tx as never,
      parametros
    );

    // Assert: el error de consistencia se traduce en omisión, no en excepción.
    expect(resultado).toBe(false);
    expect(tx.asistencia_jornada.create).not.toHaveBeenCalled();
  });

  it('Debe crear la fotografía inicial con el motivo por defecto', async () => {
    // Arrange: jornada válida sin asignación previa.
    // Act: sincronizar la jornada inicial.
    const resultado = await sincronizarJornadaInicialEmpleado(
      tx as never,
      parametros
    );

    // Assert: persiste horario, minutos, tolerancia y actor.
    expect(resultado).toBe(true);
    expect(tx.asistencia_jornada.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        empleado_id: 'empleado-1',
        jornada_id: 'jornada-1',
        desde: fechaInicio,
        horario: expect.any(Array),
        tolerancia_minutos: 5,
        politica_tolerancia: 'COMPLETA',
        minutos_semana: 2400,
        motivo:
          'Asignación inicial automática al registrar el legajo del colaborador.',
        usuario_id: 'usuario-1',
      }),
    });
    const creado = tx.asistencia_jornada.create.mock.calls[0][0].data;
    expect(typeof creado.id).toBe('string');
    expect(creado.id.length).toBeGreaterThan(0);
    expect(creado.horario).toHaveLength(7);
  });

  it('Debe respetar el motivo indicado al crear la fotografía', async () => {
    // Arrange: el alta manual envía un motivo explícito.
    const conMotivo = { ...parametros, motivo: 'Ingreso directivo' };

    // Act: sincronizar la jornada inicial.
    await sincronizarJornadaInicialEmpleado(tx as never, conMotivo);

    // Assert: el motivo personalizado reemplaza al texto por defecto.
    expect(tx.asistencia_jornada.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ motivo: 'Ingreso directivo' }),
    });
  });
});
