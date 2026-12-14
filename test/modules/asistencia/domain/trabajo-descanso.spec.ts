//test/modules/asistencia/domain/trabajo-descanso.spec.ts
import {
  calcularExtrasDescanso,
  calcularMinutosOrdinariosDescanso,
  calcularMinutosTrabajadosDescanso,
  resolverTrabajoDescanso,
} from '@/modules/asistencia/domain/trabajo-descanso';
import type {
  DecisionAsistencia,
  JornadaHistorica,
  MarcaDia,
} from '@/modules/asistencia/domain/asistencia.types';

const jornada = (minutosSemana: number, dias: number): JornadaHistorica => ({
  desde: '2026-01-01',
  horario: Array.from({ length: 7 }, (_, indice) => ({
    dia: [
      'DOMINGO',
      'LUNES',
      'MARTES',
      'MIERCOLES',
      'JUEVES',
      'VIERNES',
      'SABADO',
    ][indice],
    laborable: indice < dias,
  })),
  tolerancia_minutos: 0,
  politica_tolerancia: 'COMPLETA',
  minutos_semana: minutosSemana,
});

const marcas = (horas: string[]): MarcaDia[] => {
  const tipos =
    horas.length === 2
      ? ['ENTRADA', 'SALIDA']
      : ['ENTRADA', 'SALIDA_ALMUERZO', 'ENTRADA_ALMUERZO', 'SALIDA'];
  return horas.map((hora, indice) => ({
    tipo: tipos[indice] as MarcaDia['tipo'],
    hora,
  }));
};

describe('trabajo en descanso - reglas puras', () => {
  it('Debe resolver una decisión de pago sin excepción', () => {
    // Arrange
    const decisiones: DecisionAsistencia[] = [
      {
        fecha: '2026-09-06',
        tipo: 'TRABAJO_DESCANSO',
        motivo: 'Trabajo autorizado',
        datos: { compensacion: 'PAGO', excepcion: false },
      },
    ];

    // Act
    const resultado = resolverTrabajoDescanso(decisiones);

    // Assert
    expect(resultado).toEqual({ compensacion: 'PAGO', excepcion: false });
  });

  it('Debe resolver una decisión con descanso sustitutorio y excepción', () => {
    // Arrange
    const decisiones: DecisionAsistencia[] = [
      {
        fecha: '2026-09-06',
        tipo: 'TRABAJO_DESCANSO',
        motivo: 'Personal de dirección',
        datos: { compensacion: 'DESCANSO_SUSTITUTORIO', excepcion: true },
      },
    ];

    // Act
    const resultado = resolverTrabajoDescanso(decisiones);

    // Assert
    expect(resultado).toEqual({
      compensacion: 'DESCANSO_SUSTITUTORIO',
      excepcion: true,
    });
  });

  it('Debe devolver null si no hay decisión o la compensación es inválida', () => {
    // Arrange
    const invalida: DecisionAsistencia[] = [
      {
        fecha: '2026-09-06',
        tipo: 'TRABAJO_DESCANSO',
        motivo: 'Sin compensación',
        datos: { compensacion: 'OTRO' },
      },
    ];

    // Act
    const sinDecision = resolverTrabajoDescanso([]);
    const conCompensacionInvalida = resolverTrabajoDescanso(invalida);

    // Assert
    expect(sinDecision).toBeNull();
    expect(conCompensacionInvalida).toBeNull();
  });

  it('Debe calcular 8 horas desde una secuencia entrada/salida', () => {
    // Arrange
    const marcasDia = marcas(['09:00', '17:00']);

    // Act
    const minutos = calcularMinutosTrabajadosDescanso(marcasDia);

    // Assert
    expect(minutos).toBe(480);
  });

  it('Debe calcular el trabajo con refrigerio desde cuatro marcas', () => {
    // Arrange
    const marcasDia = marcas(['08:00', '12:00', '13:00', '18:00']);

    // Act
    const minutos = calcularMinutosTrabajadosDescanso(marcasDia);

    // Assert
    expect(minutos).toBe(540);
  });

  it('Debe devolver null si la secuencia de marcas no permite calcular', () => {
    // Arrange
    const marcasDia = marcas(['09:00', '17:00', '18:00']);

    // Act
    const minutos = calcularMinutosTrabajadosDescanso(marcasDia);

    // Assert
    expect(minutos).toBeNull();
  });

  it('Debe calcular la jornada ordinaria promedio de la jornada semanal', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act
    const seisDias = calcularMinutosOrdinariosDescanso(jornada(2880, 6));
    const cincoDias = calcularMinutosOrdinariosDescanso(jornada(2400, 5));
    const sinJornada = calcularMinutosOrdinariosDescanso();

    // Assert
    expect(seisDias).toBe(480);
    expect(cincoDias).toBe(480);
    expect(sinJornada).toBe(480);
  });

  it('Debe repartir el exceso en 25% y 35%', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act
    const sinExceso = calcularExtrasDescanso(480, 480);
    const dosHoras = calcularExtrasDescanso(600, 480);
    const tresHoras = calcularExtrasDescanso(660, 480);

    // Assert
    expect(sinExceso).toEqual({ minutosExtra25: 0, minutosExtra35: 0 });
    expect(dosHoras).toEqual({ minutosExtra25: 120, minutosExtra35: 0 });
    expect(tresHoras).toEqual({ minutosExtra25: 120, minutosExtra35: 60 });
  });
});
