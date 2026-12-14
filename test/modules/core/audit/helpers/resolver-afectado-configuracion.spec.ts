//test/modules/core/audit/helpers/resolver-afectado-configuracion.spec.ts
import {
  TABLAS_AUDITORIA,
  TABLAS_PERMITIDAS_CONTADOR,
  TABLAS_PERMITIDAS_RRHH,
} from '@/modules/core/audit/config/auditoria-tablas.config';
import { resolverAfectadoAuditoria } from '@/modules/core/audit/helpers/resolver-afectado-auditoria.helper';

const ID_REGISTRO = '0192a000-0000-7000-8000-000000000010';
const ID_EMPLEADO = '0192a000-0000-7000-8000-000000000001';
const ID_DERECHOHABIENTE = '0192a000-0000-7000-8000-0000000000dd';

describe('resolverAfectadoAuditoria', () => {
  it('Debe resolver con una consulta extra el empleado de un documento de derechohabiente', async () => {
    // Arrange
    const buscarEmpleado = jest.fn().mockResolvedValue(ID_EMPLEADO);

    // Act
    const afectado = await resolverAfectadoAuditoria(
      'derechohabiente_documentos',
      ID_REGISTRO,
      null,
      { derechohabiente_id: ID_DERECHOHABIENTE },
      buscarEmpleado
    );

    // Assert
    expect(afectado).toEqual({ tipo: 'empleado', id: ID_EMPLEADO });
    expect(buscarEmpleado).toHaveBeenCalledTimes(1);
    expect(buscarEmpleado).toHaveBeenCalledWith(ID_DERECHOHABIENTE);
  });

  it('Debe devolver null si el derechohabiente ya no existe', async () => {
    // Arrange
    const buscarEmpleado = jest.fn().mockResolvedValue(null);

    // Act
    const afectado = await resolverAfectadoAuditoria(
      'derechohabiente_documentos',
      ID_REGISTRO,
      { derechohabiente_id: ID_DERECHOHABIENTE },
      null,
      buscarEmpleado
    );

    // Assert
    expect(afectado).toBeNull();
  });

  it('Debe garantizar que no debe hacer la consulta extra en las tablas que traen el afectado en la fila', async () => {
    // Arrange
    const buscarEmpleado = jest.fn();

    // Act
    const afectado = await resolverAfectadoAuditoria(
      'contratos',
      ID_REGISTRO,
      null,
      { empleado_id: ID_EMPLEADO },
      buscarEmpleado
    );

    // Assert
    expect(afectado).toEqual({ tipo: 'empleado', id: ID_EMPLEADO });
    expect(buscarEmpleado).not.toHaveBeenCalled();
  });
});

describe('configuración de tablas auditadas', () => {
  const LISTA_FIJA_RRHH = [
    'area',
    'cargo',
    'jornada',
    'jornada_area',
    'empleados',
    'contratos',
    'derechohabientes',
    'derechohabiente_documentos',
    'dato_financiero',
    'solicitud',
    'asistencia_marcacion',
    'asistencia_jornada',
    'asistencia_decision',
    'asistencia_calendario',
    'incidencias_mes',
  ];

  it('Debe mantener la lista fija de las 15 tablas visibles para RRHH', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    // Assert: comprobar el resultado y las interacciones.
    expect([...TABLAS_PERMITIDAS_RRHH]).toEqual(LISTA_FIJA_RRHH);
  });

  it('Debe tener configuración, con afectado, módulo y resumen, para toda tabla de la lista de RRHH', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    for (const tabla of TABLAS_PERMITIDAS_RRHH) {
      const config = TABLAS_AUDITORIA[tabla];
      // Assert: comprobar el resultado y las interacciones.
      expect(config).toBeDefined();
      expect(config.moduloEtiqueta).toBeTruthy();
      expect(config.resumen.CREACION).toBeTruthy();
      if (
        config.afectado.origen === 'campo' ||
        config.afectado.origen === 'derechohabiente'
      ) {
        expect(config.campos[config.afectado.campo ?? '']).toBeDefined();
      }
    }
  });

  it('Debe tener configuración, módulo, etiquetas y resumen para toda tabla visible al contador', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    for (const tabla of TABLAS_PERMITIDAS_CONTADOR) {
      const config = TABLAS_AUDITORIA[tabla];
      // Assert: comprobar el resultado y las interacciones.
      expect(config).toBeDefined();
      expect(config.moduloEtiqueta).toBeTruthy();
      expect(config.resumen.CREACION).toBeTruthy();
      expect(Object.keys(config.campos).length).toBeGreaterThan(0);
      if (config.afectado.origen === 'campo')
        expect(config.campos[config.afectado.campo ?? '']).toBeDefined();
    }
  });

  it('Debe garantizar que no debe abrir a RRHH una tabla solo por tener configuración (la lista no se deriva de la config)', () => {
    // Arrange: una tabla configurada que no está en la lista fija de RRHH.
    TABLAS_AUDITORIA.tabla_solo_admin = {
      moduloEtiqueta: 'Prueba',
      afectado: { tipo: 'empresa', origen: 'ninguno' },
      campos: {},
      resumen: {},
    };

    // Act y Assert
    // Assert: comprobar el resultado y las interacciones.
    expect(TABLAS_PERMITIDAS_RRHH as readonly string[]).not.toContain(
      'tabla_solo_admin'
    );
    delete TABLAS_AUDITORIA.tabla_solo_admin;
  });
});
