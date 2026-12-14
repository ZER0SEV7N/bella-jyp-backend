//test/modules/core/audit/helpers/presentar-detalle-actividad.spec.ts
import { presentarDetalleActividad } from '@/modules/core/audit/helpers/presentar-actividad.helper';
import {
  crearFila,
  crearPrismaSimulado,
  empleadoBase,
  ID_BANCO,
  ID_CARGO_DESPUES,
  ID_DERECHOHABIENTE,
  ID_EMPLEADO,
  ID_REGIMEN,
  ID_USUARIO,
} from './fixtures/presentar-actividad.fixture';

describe('presentarDetalleActividad - cambios y montos', () => {
  describe('detalle de cambios', () => {
    it('Debe presentar el cambio de cargo con tipo referencia y nombres', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        valores_antes: empleadoBase,
        valores_despues: { ...empleadoBase, cargo_id: ID_CARGO_DESPUES },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toEqual([
        {
          campo: 'cargo_id',
          etiqueta: 'Cargo',
          tipo: 'referencia',
          antes: 'Asistente contable',
          despues: 'Contador',
        },
      ]);
    });

    it('Debe marcar como protegidos los datos bancarios y el CUSPP sin exponer valores', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        accion: 'CREATE',
        tabla_afectada: 'dato_financiero',
        valores_antes: null,
        valores_despues: {
          id: 'df1',
          empleado_id: ID_EMPLEADO,
          id_regimen: ID_REGIMEN,
          id_banco_sueldo: ID_BANCO,
          sueldo_basico: '2500.5',
          nro_cuenta_sueldo: '[OCULTO]',
          cci_sueldo: '[OCULTO]',
          cuspp: '[OCULTO]',
          regimen_salud: 'ESSALUD_REGULAR',
          eps_costo_adicional: '0',
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      const porCampo = Object.fromEntries(
        detalle.cambios.map((c) => [c.campo, c])
      );
      expect(porCampo.nro_cuenta_sueldo).toEqual({
        campo: 'nro_cuenta_sueldo',
        etiqueta: 'Cuenta de sueldo',
        tipo: 'texto',
        antes: null,
        despues: null,
        protegido: true,
      });
      expect(porCampo.cci_sueldo.protegido).toBe(true);
      expect(porCampo.cuspp.protegido).toBe(true);
      expect(JSON.stringify(detalle)).not.toContain('[OCULTO]');
      expect(porCampo.sueldo_basico).toMatchObject({
        tipo: 'moneda',
        antes: null,
        despues: 'S/ 2,500.50',
      });
      expect(porCampo.id_banco_sueldo.despues).toBe('BCP');
      expect(porCampo.regimen_salud.despues).toBe('EsSalud regular');
    });

    it('Debe validar que en una creación debe omitir el ID de contexto que ya está en el afectado', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        accion: 'CREATE',
        tabla_afectada: 'contratos',
        valores_despues: {
          id: 'c1',
          empleado_id: ID_EMPLEADO,
          estado: 'VIGENTE',
          fecha_inicio: '2026-11-01T00:00:00.000Z',
          renovado: false,
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios.map((c) => c.campo)).toEqual([
        'estado',
        'fecha_inicio',
        'renovado',
      ]);
      expect(detalle.cambios[1]).toMatchObject({
        tipo: 'fecha',
        despues: '2026-11-01',
      });
      expect(detalle.cambios[2]).toMatchObject({
        tipo: 'booleano',
        despues: 'No',
      });
    });

    it('Debe garantizar que no debe tratar como cambio un decimal que solo cambia de formato', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        tabla_afectada: 'cargo',
        afectado_tipo: 'cargo',
        valores_antes: { id: 'c', nombre: 'Contador', sueldo_minimo: '1130.5' },
        valores_despues: { id: 'c', nombre: 'Contador', sueldo_minimo: 1130.5 },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toEqual([]);
    });

    it('Debe normalizar fecha y hora a la hora de Lima y mostrar enums con su etiqueta', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        accion: 'CREATE',
        tabla_afectada: 'asistencia_marcacion',
        valores_despues: {
          id: 'm1',
          empleado_id: ID_EMPLEADO,
          tipo_marcacion: 'SALIDA_ALMUERZO',
          fecha_hora: '2026-11-08T17:05:00.000Z',
          metodo: 'MANUAL',
          usuario_id: ID_USUARIO,
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      const porCampo = Object.fromEntries(
        detalle.cambios.map((c) => [c.campo, c])
      );
      expect(porCampo.tipo_marcacion.despues).toBe('Salida a almuerzo');
      expect(porCampo.fecha_hora.despues).toBe('2026-11-08 12:05');
      expect(porCampo.usuario_id.despues).toBe('Ana Torres');
      expect(detalle.resumen).toBe(
        'Registró una marcación (Salida a almuerzo) de Luis Quispe'
      );
    });

    it('Debe ocultar los campos marcados como ocultos y los técnicos', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        accion: 'CREATE',
        tabla_afectada: 'derechohabiente_documentos',
        valores_despues: {
          id: 'd1',
          derechohabiente_id: ID_DERECHOHABIENTE,
          tipo_documento: 'PARTIDA_NACIMIENTO',
          nombre_archivo: 'partida.pdf',
          archivo_url: 'archivos/partida.pdf',
          vigente: true,
          created_at: '2026-11-08T15:20:00.000Z',
        },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios.map((c) => c.campo)).toEqual([
        'derechohabiente_id',
        'tipo_documento',
        'nombre_archivo',
        'vigente',
      ]);
      expect(detalle.cambios[0]).toEqual({
        campo: 'derechohabiente_id',
        etiqueta: 'Familiar',
        tipo: 'referencia',
        antes: null,
        despues: 'Carlos Quispe',
      });
      expect(detalle.resumen).toBe(
        'Subió un documento de Carlos Quispe (hijo menor), familiar de Luis Quispe'
      );
    });

    it('Debe mostrar el nombre técnico como etiqueta de un campo nuevo que aún no está configurado', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        valores_antes: { ...empleadoBase, talla_uniforme: 'M' },
        valores_despues: { ...empleadoBase, talla_uniforme: 'L' },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios).toEqual([
        {
          campo: 'talla_uniforme',
          etiqueta: 'talla_uniforme',
          tipo: 'texto',
          antes: 'M',
          despues: 'L',
        },
      ]);
    });
  });

  describe('montos en soles', () => {
    it.each([
      ['0', 'S/ 0.00'],
      ['12.5', 'S/ 12.50'],
      ['999', 'S/ 999.00'],
      ['1000', 'S/ 1,000.00'],
      ['1234.5', 'S/ 1,234.50'],
      ['2500.5', 'S/ 2,500.50'],
      ['1234567.891', 'S/ 1,234,567.89'],
      ['123456789012.3', 'S/ 123,456,789,012.30'],
      ['-1234.5', '-S/ 1,234.50'],
      ['-0.5', '-S/ 0.50'],
    ])('Debe formatear el sueldo %s como %s', async (valor, esperado) => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        tabla_afectada: 'cargo',
        afectado_tipo: 'cargo',
        accion: 'CREATE',
        valores_despues: { id: 'c', sueldo_minimo: valor },
      });

      // Act
      const detalle = await presentarDetalleActividad(cliente, fila);

      // Assert
      expect(detalle.cambios[0]).toMatchObject({
        campo: 'sueldo_minimo',
        tipo: 'moneda',
        despues: esperado,
      });
    });
  });
});
