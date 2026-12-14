//test/modules/core/audit/helpers/presentar-detalle-protegido.spec.ts
import { presentarDetalleActividad } from '@/modules/core/audit/helpers/presentar-actividad.helper';
import {
  crearFila,
  crearPrismaSimulado,
  empleadoBase,
  ID_AREA,
  ID_CARGO_ANTES,
  ID_EMPLEADO,
} from './fixtures/presentar-actividad.fixture';

describe('presentarDetalleActividad - relaciones y campos protegidos', () => {
  describe('filas guardadas con relaciones de include', () => {
    const relaciones = {
      area: { id: ID_AREA, nombre: 'Contabilidad' },
      cargo: { id: ID_CARGO_ANTES, nombre: 'Asistente contable' },
    };

    it('Debe garantizar que no debe mostrar area ni cargo como cambios ni nombrarlos en el resumen cuando solo cambia el estado laboral', async () => {
      // Arrange: el UPDATE se hizo con include, así que solo valores_despues trae las relaciones.
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        valores_antes: { ...empleadoBase, estado_laboral: 'ACTIVO' },
        valores_despues: {
          ...empleadoBase,
          estado_laboral: 'LICENCIA',
          ...relaciones,
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toEqual([
        {
          campo: 'estado_laboral',
          etiqueta: 'Estado laboral',
          tipo: 'enum',
          antes: 'Activo',
          despues: 'De licencia',
        },
      ]);
      expect(detalle.campos_modificados).toEqual(['Estado laboral']);
      expect(detalle.resumen).toBe(
        'Editó los datos de Luis Quispe: Estado laboral'
      );
      expect(detalle.resumen).not.toMatch(/area|cargo/);
    });

    it('Debe seguir comparando un Json escalar como el horario en una fila que también trae relaciones', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const horario = (entrada: string) => [
        { dia: 'LUNES', laborable: true, entrada },
      ];
      const fila = crearFila({
        tabla_afectada: 'asistencia_jornada',
        valores_antes: { horario: horario('08:00') },
        valores_despues: {
          horario: horario('09:00'),
          empleado: { id: ID_EMPLEADO },
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios.map((c) => c.campo)).toEqual(['horario']);
      expect(detalle.cambios[0].detalle?.[0].cambios[0]).toMatchObject({
        campo: 'entrada',
        antes: '08:00',
        despues: '09:00',
      });
    });
  });

  describe('campos protegidos con huella', () => {
    const cuenta = (valor: string | null) => ({
      id: 'df1',
      empleado_id: ID_EMPLEADO,
      sueldo_basico: '2500',
      nro_cuenta_sueldo: valor,
      cuspp: '[OCULTO:aaaaaaaaaa]',
    });

    it('Debe mostrar el cambio como protegido, sin valores ni huellas, si las huellas difieren', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        tabla_afectada: 'dato_financiero',
        valores_antes: cuenta('[OCULTO:1111111111]'),
        valores_despues: cuenta('[OCULTO:2222222222]'),
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toEqual([
        {
          campo: 'nro_cuenta_sueldo',
          etiqueta: 'Cuenta de sueldo',
          tipo: 'texto',
          antes: null,
          despues: null,
          protegido: true,
        },
      ]);
      expect(JSON.stringify(detalle)).not.toMatch(
        /OCULTO|1111111111|2222222222|aaaaaaaaaa/
      );
    });

    it('Debe garantizar que no debe mostrar cambio si las huellas son iguales', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        tabla_afectada: 'dato_financiero',
        valores_antes: cuenta('[OCULTO:1111111111]'),
        valores_despues: cuenta('[OCULTO:1111111111]'),
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toEqual([]);
    });

    it('Debe seguir sin contar [OCULTO] contra [OCULTO] como cambio', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        tabla_afectada: 'dato_financiero',
        valores_antes: { ...cuenta('[OCULTO]'), cuspp: '[OCULTO]' },
        valores_despues: { ...cuenta('[OCULTO]'), cuspp: '[OCULTO]' },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toEqual([]);
    });

    it('Debe garantizar que no debe inventar un cambio al comparar un [OCULTO] sin huella con uno que sí la tiene', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        tabla_afectada: 'dato_financiero',
        valores_antes: cuenta('[OCULTO]'),
        valores_despues: cuenta('[OCULTO:2222222222]'),
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toEqual([]);
    });

    it('Debe mostrar como protegido un dato que se agrega o se quita', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        tabla_afectada: 'dato_financiero',
        valores_antes: cuenta(null),
        valores_despues: cuenta('[OCULTO:2222222222]'),
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toHaveLength(1);
      expect(detalle.cambios[0]).toMatchObject({
        campo: 'nro_cuenta_sueldo',
        protegido: true,
        antes: null,
        despues: null,
      });
    });
  });
});
