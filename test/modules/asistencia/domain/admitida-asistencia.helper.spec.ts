import { evaluarAdmisionJornada } from '@/modules/asistencia/domain/admitida-asistencia.helper';

describe('evaluarAdmisionJornada - JOR-M1', () => {
  const diaLaborable = {
    dia: 'LUNES',
    laborable: true,
    modalidad: 'PRESENCIAL',
    entrada: '08:00',
    inicio_descanso: '12:00',
    fin_descanso: '13:00',
    salida: '17:00',
    total_horas: 8,
  };
  const diaNoLaborable = {
    ...diaLaborable,
    laborable: false,
    total_horas: 0,
  };
  const horarioValido = [
    ...['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'].map(
      (dia) => ({ ...diaLaborable, dia })
    ),
    { ...diaNoLaborable, dia: 'DOMINGO' },
  ];

  it('Debe admitir una jornada fija diurna de 6 días y 48 horas regulares', () => {
    // Arrange y Act
    const resultado = evaluarAdmisionJornada({
      turno: 'MANANA',
      horario_semanal: horarioValido,
      total_horas_semana: 48,
    });

    // Assert
    expect(resultado).toEqual({
      admitida_por_asistencia: true,
      motivos_no_admitida: [],
    });
  });

  it('Debe rechazar jornadas rotativas y nocturnas como el motor de asistencia', () => {
    // Arrange
    const jornada = {
      horario_semanal: horarioValido,
      total_horas_semana: 48,
    };

    // Act
    const rotativa = evaluarAdmisionJornada({ ...jornada, turno: 'ROTATIVO' });
    const nocturna = evaluarAdmisionJornada({ ...jornada, turno: 'NOCHE' });

    // Assert
    expect(rotativa.admitida_por_asistencia).toBe(false);
    expect(nocturna.motivos_no_admitida).toContain(
      'El motor mensual admite jornadas fijas diurnas.'
    );
  });

  it('Debe acumular los motivos cuando el horario no es válido o no cumple las reglas regulares', () => {
    // Arrange y Act
    const invalido = evaluarAdmisionJornada({
      turno: 'ROTATIVO',
      horario_semanal: [],
      total_horas_semana: '48',
    });
    const horasNoCoinciden = evaluarAdmisionJornada({
      turno: 'MANANA',
      horario_semanal: horarioValido,
      total_horas_semana: { toNumber: () => 40 },
    });

    // Assert
    expect(invalido.motivos_no_admitida).toEqual([
      'El motor mensual admite jornadas fijas diurnas.',
      'El horario de la jornada no es válido.',
    ]);
    expect(horasNoCoinciden.admitida_por_asistencia).toBe(false);
    expect(horasNoCoinciden.motivos_no_admitida[0]).toContain(
      'total declarado'
    );
  });
});
