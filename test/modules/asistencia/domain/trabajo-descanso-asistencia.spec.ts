//test/modules/asistencia/domain/trabajo-descanso-asistencia.spec.ts
import { calcularAsistencia } from '@/modules/asistencia/domain/calcular-asistencia';
import type { ContextoAsistencia } from '@/modules/asistencia/domain/asistencia.types';
import { contexto } from '../../../fixtures/motores.fixture';

const FECHA_DESCANSO = '2026-09-06';

const agregarMarcas = (ctx: ContextoAsistencia, horas: string[]) => {
  const tipos =
    horas.length === 2
      ? ['ENTRADA', 'SALIDA']
      : ['ENTRADA', 'SALIDA_ALMUERZO', 'ENTRADA_ALMUERZO', 'SALIDA'];
  horas.forEach((hora, indice) => {
    ctx.marcaciones.push({
      id: `descanso-${indice}`,
      fecha_hora: `${FECHA_DESCANSO}T${hora}:00-05:00`,
      tipo_marcacion: tipos[
        indice
      ] as ContextoAsistencia['marcaciones'][number]['tipo_marcacion'],
      metodo: 'MANUAL',
    });
  });
};

const agregarDecision = (
  ctx: ContextoAsistencia,
  compensacion: 'PAGO' | 'DESCANSO_SUSTITUTORIO',
  excepcion = false
) => {
  ctx.decisiones.push({
    fecha: FECHA_DESCANSO,
    tipo: 'TRABAJO_DESCANSO',
    motivo: 'Trabajo autorizado en descanso',
    datos: { compensacion, excepcion },
  });
};

const diaDescanso = (ctx: ContextoAsistencia) =>
  calcularAsistencia(ctx).detalle.find((d) => d.fecha === FECHA_DESCANSO)!;

describe('calcularAsistencia - trabajo en descanso (ASI-F5)', () => {
  it('Debe quitar la alerta y no pagar si hay descanso sustitutorio', () => {
    // Arrange
    const ctx = contexto();
    agregarMarcas(ctx, ['09:00', '17:00']);
    agregarDecision(ctx, 'DESCANSO_SUSTITUTORIO');

    // Act
    const resultado = calcularAsistencia(ctx);
    const dia = resultado.detalle.find((d) => d.fecha === FECHA_DESCANSO)!;

    // Assert
    expect(dia.estado).toBe('DESCANSO_SUSTITUTORIO');
    expect(dia.alertas).toEqual([]);
    expect(dia.trabajo_descanso).toBe('DESCANSO_SUSTITUTORIO');
    expect(resultado.dias_descanso_pagados).toBe(0);
    expect(resultado.dias_descanso_sustitutorio).toBe(1);
  });

  it('Debe contar un día pagado si no hay descanso sustitutorio', () => {
    // Arrange
    const ctx = contexto();
    agregarMarcas(ctx, ['09:00', '17:00']);
    agregarDecision(ctx, 'PAGO');

    // Act
    const resultado = calcularAsistencia(ctx);
    const dia = resultado.detalle.find((d) => d.fecha === FECHA_DESCANSO)!;

    // Assert
    expect(dia.estado).toBe('TRABAJO_DESCANSO');
    expect(dia.alertas).toEqual([]);
    expect(dia.trabajo_descanso).toBe('PAGO');
    expect(resultado.dias_descanso_pagados).toBe(1);
    expect(resultado.dias_descanso_sustitutorio).toBe(0);
  });

  it('Debe reconocer sobretiempo de 25% y 35% en el día de descanso', () => {
    // Arrange
    const ctx = contexto();
    agregarMarcas(ctx, ['08:00', '19:00']);
    agregarDecision(ctx, 'PAGO');

    // Act
    const dia = diaDescanso(ctx);

    // Assert
    expect(dia.minutos_trabajados).toBe(660);
    expect(dia.minutos_extra_25).toBe(120);
    expect(dia.minutos_extra_35).toBe(60);
  });

  it('Debe respetar la excepción legal y no contar el día como pagado', () => {
    // Arrange
    const ctx = contexto();
    agregarMarcas(ctx, ['09:00', '17:00']);
    agregarDecision(ctx, 'PAGO', true);

    // Act
    const resultado = calcularAsistencia(ctx);
    const dia = resultado.detalle.find((d) => d.fecha === FECHA_DESCANSO)!;

    // Assert
    expect(dia.trabajo_descanso).toBe('PAGO');
    expect(dia.trabajo_descanso_excluido).toBe(true);
    expect(resultado.dias_descanso_pagados).toBe(0);
  });

  it('Debe mantener la alerta si hay marcas en descanso sin decisión', () => {
    // Arrange
    const ctx = contexto();
    agregarMarcas(ctx, ['09:00', '17:00']);

    // Act
    const dia = diaDescanso(ctx);

    // Assert
    expect(dia.alertas).toContain(
      'TRABAJO_EN_DESCANSO_REQUIERE_LIQUIDACION_ESPECIFICA'
    );
  });
});
