//test/modules/core/audit/helpers/presentar-actividad-resumen.spec.ts
import { FilaActividadAuditoriaSchema } from '@jyp/shared-contracts';
import {
  clasificarAccionAuditoria,
  presentarActividad,
} from '@/modules/core/audit/helpers/presentar-actividad.helper';
import {
  crearFila,
  crearPrismaSimulado,
  empleadoBase,
  ID_CARGO_DESPUES,
  ID_EMPLEADO,
  ID_USUARIO,
} from './fixtures/presentar-actividad.fixture';

describe('presentarActividad - resumen y estados', () => {
  describe('resumen y campos modificados', () => {
    it('Debe armar el resumen, el actor y el afectado de una edición con IDs traducidos a nombres', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        valores_antes: empleadoBase,
        valores_despues: {
          ...empleadoBase,
          cargo_id: ID_CARGO_DESPUES,
          telefono: '999333444',
          updated_at: '2026-11-08T15:20:00.000Z',
        },
      });

      // Act
      const [resultado] = await presentarActividad(cliente, [fila]);

      // Assert
      expect(resultado).toEqual({
        id: fila.id,
        fecha: '2026-11-08T15:20:00.000Z',
        accion: 'UPDATE',
        accion_etiqueta: 'Edición',
        modulo: 'empleados',
        modulo_etiqueta: 'Empleados',
        registro_id: ID_EMPLEADO,
        actor: { id: ID_USUARIO, nombre: 'Ana Torres', rol: 'RRHH' },
        afectado: {
          tipo: 'empleado',
          id: ID_EMPLEADO,
          nombre: 'Luis Quispe',
          detalle: '45871236',
        },
        resumen: 'Editó los datos de Luis Quispe: Cargo, Teléfono',
        campos_modificados: ['Cargo', 'Teléfono'],
      });
    });

    it('Debe devolver el registro_id de la solicitud para enlazar a su pantalla y cumplir el contrato', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const idSolicitud = '0192a000-0000-7000-8000-0000000000aa';
      const fila = crearFila({
        accion: 'UPDATE',
        tabla_afectada: 'solicitud',
        registro_id: idSolicitud,
        valores_antes: {
          id: idSolicitud,
          codigo: 'SOL-0001',
          empleado_id: ID_EMPLEADO,
          estado: 'PENDIENTE',
        },
        valores_despues: {
          id: idSolicitud,
          codigo: 'SOL-0001',
          empleado_id: ID_EMPLEADO,
          estado: 'APROBADA',
        },
      });

      // Act
      const [resultado] = await presentarActividad(cliente, [fila]);

      // Assert
      expect(resultado.modulo).toBe('solicitud');
      expect(resultado.registro_id).toBe(idSolicitud);
      expect(FilaActividadAuditoriaSchema.safeParse(resultado).success).toBe(
        true
      );
    });

    it('Debe devolver actor null cuando el cambio lo hizo el sistema', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        usuarios: null,
        valores_antes: empleadoBase,
        valores_despues: { ...empleadoBase, telefono: '1' },
      });

      // Act
      const [resultado] = await presentarActividad(cliente, [fila]);

      // Assert
      expect(resultado.actor).toBeNull();
    });

    it('Debe atribuir el calendario laboral a la empresa, sin id', async () => {
      // Arrange
      const { cliente, mock } = crearPrismaSimulado();
      const fila = crearFila({
        accion: 'CREATE',
        tabla_afectada: 'asistencia_calendario',
        afectado_tipo: 'empresa',
        afectado_id: null,
        valores_despues: {
          id: 'x',
          fecha: '2026-12-25T00:00:00.000Z',
          nombre: 'Navidad',
          motivo: 'Feriado',
          activo: true,
          usuario_id: ID_USUARIO,
        },
      });

      // Act
      const [resultado] = await presentarActividad(cliente, [fila]);

      // Assert
      expect(resultado.afectado).toEqual({
        tipo: 'empresa',
        id: null,
        nombre: 'Empresa',
        detalle: null,
      });
      expect(resultado.resumen).toBe(
        'Agregó el día Navidad (2026-12-25) al calendario laboral'
      );
      expect(mock.empleados.findMany).not.toHaveBeenCalled();
    });

    it('Debe deducir el afectado de los valores si la fila es anterior al relleno de las columnas', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        accion: 'CREATE',
        tabla_afectada: 'contratos',
        afectado_tipo: null,
        afectado_id: null,
        valores_despues: {
          id: 'c1',
          empleado_id: ID_EMPLEADO,
          estado: 'VIGENTE',
          renovado: false,
        },
      });

      // Act
      const [resultado] = await presentarActividad(cliente, [fila]);

      // Assert
      expect(resultado.afectado?.nombre).toBe('Luis Quispe');
      expect(resultado.resumen).toBe('Registró un contrato de Luis Quispe');
    });
  });

  describe('baja y reactivación', () => {
    it('Debe presentar como Baja un UPDATE que llena deleted_at y pasa activo a false, sin mostrar esos campos', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        valores_antes: empleadoBase,
        valores_despues: {
          ...empleadoBase,
          activo: false,
          deleted_at: '2026-11-08T15:20:00.000Z',
        },
      });

      // Act
      const [resultado] = await presentarActividad(cliente, [fila]);

      // Assert
      expect(resultado.accion_etiqueta).toBe('Baja');
      expect(resultado.resumen).toBe('Dio de baja a Luis Quispe');
      expect(resultado.campos_modificados).toEqual([]);
    });

    it('Debe presentar como Reactivación el UPDATE inverso', () => {
      // Arrange
      const antes = {
        ...empleadoBase,
        activo: false,
        deleted_at: '2026-11-08T15:20:00.000Z',
      };
      const despues = { ...empleadoBase, activo: true, deleted_at: null };

      // Act
      const accion = clasificarAccionAuditoria({
        accion: 'UPDATE',
        valores_antes: antes,
        valores_despues: despues,
      });

      // Assert
      expect(accion).toBe('REACTIVACION');
    });

    it('Debe detectar la baja cuando solo cambia activo a false', () => {
      // Arrange
      const antes = { activo: true };
      const despues = { activo: false };

      // Act
      const accion = clasificarAccionAuditoria({
        accion: 'UPDATE',
        valores_antes: antes,
        valores_despues: despues,
      });

      // Assert
      expect(accion).toBe('BAJA');
    });

    it('Debe conservar los demás campos editados junto con la baja', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        valores_antes: empleadoBase,
        valores_despues: {
          ...empleadoBase,
          activo: false,
          deleted_at: '2026-11-08T15:20:00.000Z',
          telefono: '000',
        },
      });

      // Act
      const [resultado] = await presentarActividad(cliente, [fila]);

      // Assert
      expect(resultado.accion_etiqueta).toBe('Baja');
      expect(resultado.campos_modificados).toEqual(['Teléfono']);
    });
  });
});
