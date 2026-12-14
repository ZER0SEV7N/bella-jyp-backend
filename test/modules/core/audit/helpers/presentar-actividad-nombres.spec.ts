//test/modules/core/audit/helpers/presentar-actividad-nombres.spec.ts
import {
  presentarActividad,
  presentarDetalleActividad,
} from '@/modules/core/audit/helpers/presentar-actividad.helper';
import {
  crearFila,
  crearPrismaSimulado,
  empleadoBase,
  ID_BANCO,
  ID_CARGO_DESPUES,
  ID_DERECHOHABIENTE,
  ID_EMPLEADO,
  ID_EMPLEADO_2,
  ID_REGIMEN,
} from './fixtures/presentar-actividad.fixture';

describe('presentarActividad - resolución de nombres', () => {
  describe('resolución de nombres en lote', () => {
    it('Debe hacer una sola consulta por entidad aunque la página tenga muchas filas', async () => {
      // Arrange
      const { cliente, mock } = crearPrismaSimulado();
      const filas = [
        crearFila({
          id: 'f1',
          valores_antes: empleadoBase,
          valores_despues: { ...empleadoBase, cargo_id: ID_CARGO_DESPUES },
        }),
        crearFila({
          id: 'f2',
          registro_id: ID_EMPLEADO_2,
          afectado_id: ID_EMPLEADO_2,
          valores_antes: { ...empleadoBase, id: ID_EMPLEADO_2 },
          valores_despues: {
            ...empleadoBase,
            id: ID_EMPLEADO_2,
            cargo_id: ID_CARGO_DESPUES,
          },
        }),
        crearFila({
          id: 'f3',
          accion: 'CREATE',
          tabla_afectada: 'dato_financiero',
          valores_despues: {
            empleado_id: ID_EMPLEADO,
            id_regimen: ID_REGIMEN,
            id_banco_sueldo: ID_BANCO,
            sueldo_basico: '1500',
          },
        }),
      ];

      // Act
      const resultado = await presentarActividad(cliente, filas);

      // Assert
      expect(resultado).toHaveLength(3);
      expect(mock.empleados.findMany).toHaveBeenCalledTimes(1);
      expect(mock.cargo.findMany).toHaveBeenCalledTimes(1);
      expect(mock.area.findMany).toHaveBeenCalledTimes(1);
      expect(mock.bancos.findMany).toHaveBeenCalledTimes(1);
      expect(mock.regimen_pension.findMany).toHaveBeenCalledTimes(1);
      const idsEmpleados = (
        (mock.empleados.findMany.mock.calls as unknown[][])[0][0] as {
          where: { id: { in: string[] } };
        }
      ).where.id.in;
      expect([...idsEmpleados].sort()).toEqual(
        [ID_EMPLEADO, ID_EMPLEADO_2].sort()
      );
      expect(mock.tipo_afp.findMany).not.toHaveBeenCalled();
      expect(mock.tipo_documento.findMany).not.toHaveBeenCalled();
    });

    it('Debe garantizar que no debe consultar nada si la página no tiene referencias', async () => {
      // Arrange
      const { cliente, mock } = crearPrismaSimulado();

      // Act
      const resultado = await presentarActividad(cliente, []);

      // Assert
      expect(resultado).toEqual([]);
      for (const modelo of Object.values(mock))
        expect(modelo.findMany).not.toHaveBeenCalled();
    });

    it('Debe mostrar el ID cuando el registro referenciado ya no existe', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const idHuerfano = '0192a000-0000-7000-8000-0000000000ff';
      const fila = crearFila({
        valores_antes: empleadoBase,
        valores_despues: { ...empleadoBase, cargo_id: idHuerfano },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios[0]).toMatchObject({
        campo: 'cargo_id',
        antes: 'Asistente contable',
        despues: idHuerfano,
      });
    });
  });

  describe('filas viejas de documentos de derechohabientes', () => {
    it('Debe devolver afectado null si la fila no tiene el relleno, en vez de un empleado incompleto', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        accion: 'CREATE',
        tabla_afectada: 'derechohabiente_documentos',
        afectado_tipo: null,
        afectado_id: null,
        valores_despues: {
          id: 'd1',
          derechohabiente_id: ID_DERECHOHABIENTE,
          nombre_archivo: 'partida.pdf',
        },
      });

      // Act
      const [resultado] = await presentarActividad(cliente, [fila]);

      // Assert
      expect(resultado.afectado).toBeNull();
      expect(resultado.resumen).toBe(
        'Subió un documento de Carlos Quispe (hijo menor), familiar de un registro'
      );
    });
  });
});
