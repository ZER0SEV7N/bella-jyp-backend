//test/modules/core/audit/helpers/presentar-operaciones-masivas.spec.ts
import {
  presentarActividad,
  presentarDetalleActividad,
} from '@/modules/core/audit/helpers/presentar-actividad.helper';
import {
  crearFila,
  crearPrismaSimulado,
  ID_AREA,
  ID_CARGO_ANTES,
  ID_EMPLEADO,
  ID_JORNADA,
} from './fixtures/presentar-actividad.fixture';

describe('presentarActividad - operaciones masivas', () => {
  describe('operaciones masivas', () => {
    it('Debe resumir un createMany con la cantidad de registros y el afectado, sin lista de cambios', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        accion: 'CREATEMANY',
        tabla_afectada: 'jornada_area',
        afectado_tipo: 'jornada',
        afectado_id: ID_JORNADA,
        valores_despues: {
          operacion_masiva: 'createMany',
          filtro: null,
          datos: [
            { jornada_id: ID_JORNADA, area_id: ID_AREA },
            { jornada_id: ID_JORNADA, area_id: ID_EMPLEADO },
            { jornada_id: ID_JORNADA, area_id: ID_CARGO_ANTES },
          ],
          registros_afectados: 3,
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.accion_etiqueta).toBe('Creación');
      expect(detalle.cambios).toEqual([]);
      expect(detalle.resumen).toBe(
        'Creó 3 registro(s) de Jornadas (Oficina 44 h)'
      );
    });

    it('Debe presentar sin afectado una operación masiva sobre una tabla que usa su propio id, aunque la fila no tenga las columnas', async () => {
      // Arrange
      const { cliente, mock } = crearPrismaSimulado();
      const fila = crearFila({
        accion: 'UPDATEMANY',
        tabla_afectada: 'empleados',
        registro_id: 'id-inventado-por-la-extension',
        afectado_tipo: null,
        afectado_id: null,
        valores_despues: {
          operacion_masiva: 'updateMany',
          filtro: { activo: true },
          datos: { activo: false },
          registros_afectados: 3,
        },
      });

      // Act
      const [resultado] = await presentarActividad(cliente, [fila]);

      // Assert
      expect(resultado.afectado).toBeNull();
      expect(resultado.resumen).toBe('Editó 3 registro(s) de Empleados');
      expect(mock.empleados.findMany).not.toHaveBeenCalled();
    });
  });
});
