//test/modules/core/audit/helpers/presentar-asistencia.spec.ts
import { presentarDetalleActividad } from '@/modules/core/audit/helpers/presentar-actividad.helper';
import {
  crearFila,
  crearPrismaSimulado,
  ID_EMPLEADO,
} from './fixtures/presentar-actividad.fixture';

describe('presentarDetalleActividad - resumen de asistencia', () => {
  describe('detalle diario del resumen de asistencia', () => {
    const diaResultado = (
      fecha: string,
      estado: string,
      extra: Record<string, unknown> = {}
    ) => ({
      fecha,
      estado,
      modalidad: null,
      marcas: [{ tipo: 'ENTRADA', hora: '08:00' }],
      solicitudes: [],
      minutos_programados: 480,
      minutos_trabajados: 480,
      minutos_tardanza: 0,
      minutos_salida_anticipada: 0,
      minutos_sin_goce: 0,
      minutos_extra_observados: 0,
      minutos_extra_25: 0,
      minutos_extra_35: 0,
      falta: 0,
      sin_goce: 0,
      alertas: [],
      ...extra,
    });

    const diasBase = [
      diaResultado('2026-11-01', 'FERIADO_O_DESCANSO_ACORDADO', {
        minutos_trabajados: 0,
      }),
      diaResultado('2026-11-02', 'ASISTENCIA_REGISTRADA'),
    ];

    const filaIncidencias = (
      antes: unknown,
      despues: unknown
    ): FilaAuditoriaActividad =>
      crearFila({
        accion: antes ? 'UPDATE' : 'CREATE',
        tabla_afectada: 'incidencias_mes',
        valores_antes: antes,
        valores_despues: despues,
      });

    it('Debe mostrar los días de una creación con su fecha y estado legibles, sin campos ocultos', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = filaIncidencias(null, {
        id: 'i1',
        empleado_id: ID_EMPLEADO,
        periodo: '2026-11',
        detalle: { version_motor: 'v1', dias: diasBase },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      const cambio = detalle.cambios.find((c) => c.campo === 'detalle');
      expect(cambio).toMatchObject({
        etiqueta: 'Detalle diario',
        tipo: 'lista',
        antes: null,
        despues: null,
      });
      const elementos = cambio?.detalle ?? [];
      expect(elementos.map((elemento) => elemento.etiqueta)).toEqual([
        '01/11 dom',
        '02/11 lun',
      ]);
      const estados = elementos.map(
        (elemento) =>
          elemento.cambios.find((cambioDia) => cambioDia.campo === 'estado')
            ?.despues
      );
      expect(estados).toEqual(['Feriado o descanso', 'Asistió']);
      for (const elemento of elementos) {
        const campos = elemento.cambios.map((cambioDia) => cambioDia.campo);
        expect(campos).not.toContain('marcas');
        expect(campos).not.toContain('solicitudes');
        expect(campos).not.toContain('minutos_programados');
        expect(campos).not.toContain('minutos_extra_observados');
      }
      expect(detalle.campos_modificados).toContain('Detalle diario');
    });

    it('Debe mostrar un solo día cuando solo cambian su estado y sus minutos', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = filaIncidencias(
        {
          periodo: '2026-11',
          detalle: { version_motor: 'v1', dias: diasBase },
        },
        {
          periodo: '2026-11',
          detalle: {
            version_motor: 'v1',
            dias: [
              diasBase[0],
              diaResultado('2026-11-02', 'MARCACION_INCOMPLETA', {
                minutos_trabajados: 420,
              }),
            ],
          },
        }
      );

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      const cambio = detalle.cambios.find((c) => c.campo === 'detalle');
      const elementos = cambio?.detalle ?? [];
      expect(elementos).toHaveLength(1);
      expect(elementos[0].etiqueta).toBe('02/11 lun');
      expect(elementos[0].cambios).toEqual([
        {
          campo: 'estado',
          etiqueta: 'Estado',
          tipo: 'enum',
          antes: 'Asistió',
          despues: 'Marcación incompleta',
        },
        {
          campo: 'minutos_trabajados',
          etiqueta: 'Min. trabajados',
          tipo: 'numero',
          antes: 480,
          despues: 420,
        },
      ]);
    });

    it('Debe garantizar que no debe mostrar el detalle si solo cambió el version_motor del resumen', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = filaIncidencias(
        {
          periodo: '2026-11',
          detalle: { version_motor: 'v1', dias: diasBase },
        },
        {
          periodo: '2026-11',
          detalle: { version_motor: 'v2', dias: diasBase },
        }
      );

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toEqual([]);
      expect(detalle.campos_modificados).toEqual([]);
    });

    it('Debe garantizar que no debe dejar JSON en ningún antes ni después de la respuesta', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = filaIncidencias(
        {
          periodo: '2026-11',
          detalle: { version_motor: 'v1', dias: diasBase },
        },
        {
          periodo: '2026-11',
          detalle: {
            version_motor: 'v2',
            dias: [
              diasBase[0],
              diaResultado('2026-11-02', 'MARCACION_INCOMPLETA', {
                minutos_trabajados: 420,
                alertas: ['AUSENCIA_REQUIERE_VERIFICACION'],
              }),
            ],
          },
        }
      );

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      const valores: (string | number | boolean | null)[] = [];
      for (const cambio of detalle.cambios) {
        valores.push(cambio.antes, cambio.despues);
        for (const elemento of cambio.detalle ?? []) {
          for (const cambioDia of elemento.cambios) {
            valores.push(cambioDia.antes, cambioDia.despues);
          }
        }
      }
      expect(valores.length).toBeGreaterThan(0);
      for (const valor of valores) {
        if (valor === null) continue;
        expect(String(valor)).not.toContain('{');
        expect(String(valor)).not.toContain('[');
        expect(String(valor)).not.toContain(']');
        expect(String(valor)).not.toContain('}');
      }
    });
  });
});
