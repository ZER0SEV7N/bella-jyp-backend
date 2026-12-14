//test/modules/core/audit/helpers/presentar-actividad-listas.spec.ts
import { presentarDetalleActividad } from '@/modules/core/audit/helpers/presentar-actividad.helper';
import {
  crearFila,
  crearPrismaSimulado,
  ID_EMPLEADO,
  ID_JORNADA,
} from './fixtures/presentar-actividad.fixture';

describe('presentarActividad - listas anidadas', () => {
  describe('listas anidadas (horario)', () => {
    const dia = (
      nombre: string,
      entrada: string | null,
      salida: string | null,
      laborable = true
    ) => ({
      dia: nombre,
      laborable,
      entrada,
      salida,
      inicio_descanso: laborable ? '13:00' : null,
      fin_descanso: laborable ? '14:00' : null,
    });
    const horarioAntes = [
      dia('LUNES', '08:00', '17:00'),
      dia('MARTES', '08:00', '17:00'),
      dia('DOMINGO', null, null, false),
    ];

    it('Debe comparar el horario por elemento y mostrar solo los días que cambiaron', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const horarioDespues = [
        dia('LUNES', '08:00', '17:00'),
        dia('MARTES', '09:00', '18:00'),
        dia('DOMINGO', null, null, false),
      ];
      const fila = crearFila({
        tabla_afectada: 'asistencia_jornada',
        valores_antes: {
          id: 'j1',
          empleado_id: ID_EMPLEADO,
          jornada_id: ID_JORNADA,
          horario: horarioAntes,
          minutos_semana: 2640,
        },
        valores_despues: {
          id: 'j1',
          empleado_id: ID_EMPLEADO,
          jornada_id: ID_JORNADA,
          horario: horarioDespues,
          minutos_semana: 2640,
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toHaveLength(1);
      expect(detalle.cambios[0]).toMatchObject({
        campo: 'horario',
        etiqueta: 'Horario semanal',
        tipo: 'lista',
        antes: null,
        despues: null,
      });
      expect(detalle.cambios[0].detalle).toEqual([
        {
          elemento: 'MARTES',
          etiqueta: 'Martes',
          cambios: [
            {
              campo: 'entrada',
              etiqueta: 'Hora de entrada',
              tipo: 'hora',
              antes: '08:00',
              despues: '09:00',
            },
            {
              campo: 'salida',
              etiqueta: 'Hora de salida',
              tipo: 'hora',
              antes: '17:00',
              despues: '18:00',
            },
          ],
        },
      ]);
      expect(detalle.campos_modificados).toEqual(['Horario semanal']);
    });

    it('Debe incluir todos los días del horario en una creación', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        accion: 'CREATE',
        tabla_afectada: 'asistencia_jornada',
        valores_antes: null,
        valores_despues: {
          id: 'j1',
          empleado_id: ID_EMPLEADO,
          jornada_id: ID_JORNADA,
          horario: horarioAntes,
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      const horario = detalle.cambios.find((c) => c.campo === 'horario');
      expect(horario?.detalle?.map((e) => e.etiqueta)).toEqual([
        'Lunes',
        'Martes',
        'Domingo',
      ]);
      expect(horario?.detalle?.[2].cambios).toEqual([
        {
          campo: 'laborable',
          etiqueta: 'Día laborable',
          tipo: 'booleano',
          antes: null,
          despues: 'No',
        },
      ]);
      expect(detalle.cambios.map((c) => c.campo)).not.toContain('empleado_id');
    });

    it('Debe ordenar los campos principales y el horario según la configuración y no según el jsonb', async () => {
      // Arrange: un jsonb ordena sus claves por longitud y alfabéticamente.
      const diaJsonb = (nombre: string) => ({
        dia: nombre,
        salida: '17:00',
        entrada: '08:00',
        laborable: true,
        modalidad: 'PRESENCIAL',
        fin_descanso: '14:00',
        inicio_descanso: '13:00',
      });
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        accion: 'CREATE',
        tabla_afectada: 'asistencia_jornada',
        valores_antes: null,
        valores_despues: {
          desde: '2026-11-01T00:00:00.000Z',
          motivo: 'Nueva jornada',
          horario: [
            'DOMINGO',
            'LUNES',
            'MARTES',
            'MIERCOLES',
            'JUEVES',
            'VIERNES',
            'SABADO',
          ].map(diaJsonb),
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios.map((cambio) => cambio.etiqueta)).toEqual([
        'Vigente desde',
        'Horario semanal',
        'Motivo',
      ]);
      const horario = detalle.cambios.find(
        (cambio) => cambio.campo === 'horario'
      );
      expect(horario?.detalle?.map((elemento) => elemento.etiqueta)).toEqual([
        'Lunes',
        'Martes',
        'Miércoles',
        'Jueves',
        'Viernes',
        'Sábado',
        'Domingo',
      ]);
      expect(
        horario?.detalle?.[0].cambios.map((cambio) => cambio.etiqueta)
      ).toEqual([
        'Día laborable',
        'Modalidad',
        'Hora de entrada',
        'Hora de salida',
        'Inicio del descanso',
        'Fin del descanso',
      ]);
    });

    it('Debe garantizar que no debe mostrar el horario si el JSON solo cambió de orden de claves', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        tabla_afectada: 'asistencia_jornada',
        valores_antes: {
          horario: [{ dia: 'LUNES', laborable: true, entrada: '08:00' }],
        },
        valores_despues: {
          horario: [{ entrada: '08:00', dia: 'LUNES', laborable: true }],
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toEqual([]);
    });

    it('Debe mostrar un día agregado o quitado del horario', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        tabla_afectada: 'asistencia_jornada',
        valores_antes: { horario: [dia('LUNES', '08:00', '17:00')] },
        valores_despues: {
          horario: [
            dia('LUNES', '08:00', '17:00'),
            dia('SABADO', '08:00', '12:00'),
          ],
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      const elementos = detalle.cambios[0].detalle ?? [];
      expect(elementos.map((e) => e.etiqueta)).toEqual(['Sábado']);
      expect(elementos[0].cambios[0]).toMatchObject({ antes: null });
    });
  });
});
