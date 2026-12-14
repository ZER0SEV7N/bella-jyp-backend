//test/modules/RRHH/dashboard/helpers/dashboard-fechas.helper.spec.ts
import { UnprocessableEntityException } from '@nestjs/common';
import {
  obtenerSemanaDashboard,
  resolverContextoFechasDashboard,
} from '@/modules/RRHH/dashboard/helpers/dashboard-fechas.helper';

describe('dashboard-fechas.helper', () => {
  describe('resolverContextoFechasDashboard', () => {
    // 2026-11-22 15:00 UTC => domingo 2026-11-22 10:00 en Lima
    const ahora = new Date('2026-11-22T15:00:00.000Z');

    it('Debe usar el mes actual y la semana lunes-domingo de hoy cuando no se envía periodo', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      const sinPeriodo = resolverContextoFechasDashboard(undefined, { ahora });

      // Assert: comprobar el resultado y las interacciones.
      expect(sinPeriodo.periodo).toBe('2026-11');
      expect(sinPeriodo.esMesActual).toBe(true);
      expect(sinPeriodo.fechaCorte).toBe('2026-11-22');
      expect(sinPeriodo.periodoAnterior).toBe('2026-10');
      expect(sinPeriodo.ultimoDiaMesAnterior).toBe('2026-10-31');
      expect(sinPeriodo.semanaInicio).toBe('2026-11-16');
      expect(sinPeriodo.semanaFin).toBe('2026-11-22');
      expect(sinPeriodo.fechasSemanaVisibles).toHaveLength(7);
      expect(sinPeriodo.fechasSemanaVisibles).toContain('2026-11-21');
      expect(sinPeriodo.fechasSemanaVisibles).toContain('2026-11-22');

      const mesActual = resolverContextoFechasDashboard('2026-11', { ahora });
      expect(mesActual.esMesActual).toBe(true);
      expect(mesActual.fechaCorte).toBe('2026-11-22');
      expect(mesActual.semanaInicio).toBe('2026-11-16');
    });

    it('Debe usar el último día del mes y su semana completa cuando el periodo es pasado', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      const pasado = resolverContextoFechasDashboard('2026-02', { ahora });

      // Assert: comprobar el resultado y las interacciones.
      expect(pasado.periodo).toBe('2026-02');
      expect(pasado.esMesActual).toBe(false);
      expect(pasado.fechaCorte).toBe('2026-02-28');
      expect(pasado.periodoAnterior).toBe('2026-01');
      // 2026-02-28 es sábado: la semana completa cruza a marzo.
      expect(pasado.semanaInicio).toBe('2026-02-23');
      expect(pasado.semanaFin).toBe('2026-03-01');
      expect(pasado.periodosSemana).toEqual(['2026-02', '2026-03']);

      const bisiesto = resolverContextoFechasDashboard('2024-02', { ahora });
      expect(bisiesto.esMesActual).toBe(false);
      expect(bisiesto.fechaCorte).toBe('2024-02-29');

      const enero = resolverContextoFechasDashboard('2026-01', { ahora });
      expect(enero.periodoAnterior).toBe('2025-12');
      expect(enero.ultimoDiaMesAnterior).toBe('2025-12-31');
    });

    it('Debe tomar la semana de fecha_referencia sin mover el mes consultado', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      const contexto = resolverContextoFechasDashboard(undefined, {
        ahora,
        fechaReferencia: '2026-10-02',
      });

      // Assert: comprobar el resultado y las interacciones.
      expect(contexto.periodo).toBe('2026-11');
      expect(contexto.fechaCorte).toBe('2026-11-22');
      expect(contexto.semanaInicio).toBe('2026-09-28');
      expect(contexto.semanaFin).toBe('2026-10-04');
      expect(contexto.periodosSemana).toEqual(['2026-09', '2026-10']);
    });

    it('Debe desplazar la semana actual con desplazamiento_semanas -1 y +1', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      const anterior = resolverContextoFechasDashboard(undefined, {
        ahora,
        desplazamientoSemanas: -1,
      });
      // Assert: comprobar el resultado y las interacciones.
      expect(anterior.semanaInicio).toBe('2026-11-09');
      expect(anterior.semanaFin).toBe('2026-11-15');

      const siguiente = resolverContextoFechasDashboard(undefined, {
        ahora,
        desplazamientoSemanas: 1,
      });
      expect(siguiente.semanaInicio).toBe('2026-11-23');
      expect(siguiente.semanaFin).toBe('2026-11-29');
    });

    it('Debe combinar fecha_referencia con desplazamiento_semanas', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      const contexto = resolverContextoFechasDashboard(undefined, {
        ahora,
        fechaReferencia: '2026-09-02',
        desplazamientoSemanas: -1,
      });

      // La semana de 2026-09-02 empieza el lunes 2026-08-31; una semana antes, el 24.
      // Assert: comprobar el resultado y las interacciones.
      expect(contexto.semanaInicio).toBe('2026-08-24');
      expect(contexto.semanaFin).toBe('2026-08-30');
    });

    it('Debe lanzar 422 con título, detalle y campo cuando el periodo es futuro', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Assert: comprobar el resultado y las interacciones.
      expect(() =>
        resolverContextoFechasDashboard('2026-12', { ahora })
      ).toThrow(UnprocessableEntityException);

      try {
        resolverContextoFechasDashboard('2026-12', { ahora });
      } catch (error) {
        expect((error as UnprocessableEntityException).getResponse()).toEqual({
          title: 'Periodo no disponible',
          detail: 'No se puede consultar un mes futuro.',
          campo: 'periodo',
        });
      }
      // Act: ejecutar la operación del componente.
    });
  });

  describe('obtenerSemanaDashboard', () => {
    it('Debe devolver la semana completa de lunes a domingo', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      const semana = obtenerSemanaDashboard('2026-11-18');

      // Assert: comprobar el resultado y las interacciones.
      expect(semana).toEqual({
        desde: '2026-11-16',
        hasta: '2026-11-22',
        fechasVisibles: [
          '2026-11-16',
          '2026-11-17',
          '2026-11-18',
          '2026-11-19',
          '2026-11-20',
          '2026-11-21',
          '2026-11-22',
        ],
        periodos: ['2026-11'],
      });
    });

    it('Debe incluir sábado y domingo cuando la referencia cae en fin de semana', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      const sabado = obtenerSemanaDashboard('2026-11-21');
      const domingo = obtenerSemanaDashboard('2026-11-22');

      // Assert: comprobar el resultado y las interacciones.
      expect(sabado.desde).toBe('2026-11-16');
      expect(sabado.hasta).toBe('2026-11-22');
      expect(domingo).toEqual(sabado);
    });

    it('Debe desplazar exactamente siete días hacia atrás y adelante', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      const anterior = obtenerSemanaDashboard('2026-11-18', -1);
      // Assert: comprobar el resultado y las interacciones.
      expect(anterior.desde).toBe('2026-11-09');
      expect(anterior.hasta).toBe('2026-11-15');

      const siguiente = obtenerSemanaDashboard('2026-11-18', 1);
      expect(siguiente.desde).toBe('2026-11-23');
      expect(siguiente.hasta).toBe('2026-11-29');
    });

    it('Debe detectar el cruce de mes dentro de la semana', () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      const cruce = obtenerSemanaDashboard('2026-10-02');

      // Assert: comprobar el resultado y las interacciones.
      expect(cruce.desde).toBe('2026-09-28');
      expect(cruce.hasta).toBe('2026-10-04');
      expect(cruce.fechasVisibles).toHaveLength(7);
      expect(cruce.periodos).toEqual(['2026-09', '2026-10']);

      const domingoInicioMes = obtenerSemanaDashboard('2026-11-01');
      expect(domingoInicioMes.desde).toBe('2026-10-26');
      expect(domingoInicioMes.hasta).toBe('2026-11-01');
      expect(domingoInicioMes.periodos).toEqual(['2026-10', '2026-11']);
    });
  });
});
