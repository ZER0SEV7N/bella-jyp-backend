//test/modules/core/audit/helpers/construir-filtro-base-auditoria.helper.spec.ts
import { ForbiddenException } from '@nestjs/common';
import { construirFiltroBase } from '@/modules/core/audit/helpers/construir-filtro-base-auditoria.helper';
import { TABLAS_PERMITIDAS_CONTADOR } from '@/modules/core/audit/config/auditoria-tablas.config';

const ADMIN = { id: 'u1', rol: 'ADMIN' };
const CONTADOR = { id: 'c1', rol: 'CONTADOR' };

describe('construirFiltroBase - rango de fechas', () => {
  it('Debe mantener los límites en UTC por defecto, como usa /logs', () => {
    // Arrange y Act
    const where = construirFiltroBase(ADMIN, {
      desde: '2026-11-01',
      hasta: '2026-11-30',
    });

    // Assert
    expect(where.created_at).toEqual({
      gte: new Date('2026-11-01'),
      lte: new Date('2026-11-30T23:59:59.999Z'),
    });
  });

  it('Debe interpretar desde y hasta como días de Lima cuando se pide', () => {
    // Arrange y Act
    const where = construirFiltroBase(
      ADMIN,
      { desde: '2026-11-01', hasta: '2026-11-30' },
      { diasEnHoraLima: true }
    );

    // Assert
    expect(where.created_at).toEqual({
      gte: new Date('2026-11-01T05:00:00.000Z'),
      lt: new Date('2026-12-01T05:00:00.000Z'),
    });
  });

  it('Debe cruzar bien el fin de año y los meses bisiestos con hasta en hora de Lima', () => {
    // Arrange y Act
    const finDeAnio = construirFiltroBase(
      ADMIN,
      { hasta: '2026-12-31' },
      { diasEnHoraLima: true }
    );
    const bisiesto = construirFiltroBase(
      ADMIN,
      { hasta: '2028-02-28' },
      { diasEnHoraLima: true }
    );

    // Assert
    expect(finDeAnio.created_at).toEqual({
      lt: new Date('2027-01-01T05:00:00.000Z'),
    });
    expect(bisiesto.created_at).toEqual({
      lt: new Date('2028-02-29T05:00:00.000Z'),
    });
  });

  it('Debe aceptar un solo extremo y no agregar created_at sin fechas', () => {
    // Arrange y Act
    const soloDesde = construirFiltroBase(
      ADMIN,
      { desde: '2026-11-01' },
      { diasEnHoraLima: true }
    );
    const sinFechas = construirFiltroBase(ADMIN, {}, { diasEnHoraLima: true });

    // Assert
    expect(soloDesde.created_at).toEqual({
      gte: new Date('2026-11-01T05:00:00.000Z'),
    });
    expect(sinFechas).toEqual({});
  });
});

describe('construirFiltroBase - grupos de tablas y permisos (AUD-M4)', () => {
  it('Debe conservar el grupo explícito para ADMIN', () => {
    // Arrange y Act
    const where = construirFiltroBase(ADMIN, {
      tablas_afectadas: ['contratos', 'derechohabientes'],
    });

    // Assert
    expect(where.tabla_afectada).toEqual({
      in: ['contratos', 'derechohabientes'],
    });
  });

  it('Debe intersectar el grupo con las tablas permitidas de RRHH', () => {
    // Arrange y Act
    const where = construirFiltroBase(
      { id: 'r1', rol: 'RRHH' },
      { tablas_afectadas: ['contratos', 'solicitud', 'usuarios'] }
    );

    // Assert
    expect(where.tabla_afectada).toEqual({
      in: ['contratos', 'solicitud'],
    });
  });

  it('Debe intersectar el módulo Asistencia con las tablas de nómina del CONTADOR', () => {
    // Arrange y Act
    const where = construirFiltroBase(CONTADOR, {
      tablas_afectadas: [
        'asistencia_marcacion',
        'asistencia_decision',
        'asistencia_jornada',
        'incidencias_mes',
      ],
    });

    // Assert
    expect(where.tabla_afectada).toEqual({ in: ['incidencias_mes'] });
  });

  it('Debe rechazar un grupo sin ninguna tabla visible para el rol', () => {
    // Arrange y Act
    const sinPermiso = () =>
      construirFiltroBase({ id: 'r1', rol: 'RRHH' }, {
        tablas_afectadas: ['usuarios', 'tokens_seguridad'],
      });
    const contadorSinNomina = () =>
      construirFiltroBase(CONTADOR, { tablas_afectadas: ['empleados'] });
    const rrhhSinMarcacion = () =>
      construirFiltroBase({ id: 'r1', rol: 'RRHH' }, {
        tablas_afectadas: [],
      });

    // Assert
    expect(sinPermiso).toThrow(ForbiddenException);
    expect(contadorSinNomina).toThrow(ForbiddenException);
    expect(rrhhSinMarcacion).toThrow(ForbiddenException);
  });
});

describe('construirFiltroBase - visibilidad del contador (AUD-M3)', () => {
  it('Debe limitar al contador a la lista fija de tablas de nómina', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act
    const where = construirFiltroBase(CONTADOR, {});

    // Assert: ya no filtra por autor; ve lo que registra RRHH o el cálculo masivo.
    expect(where.tabla_afectada).toEqual({
      in: [...TABLAS_PERMITIDAS_CONTADOR],
    });
    expect(where.usuarios).toBeUndefined();
    expect(TABLAS_PERMITIDAS_CONTADOR).toEqual([
      'historial_planillas',
      'novedad_planilla',
      'adelanto_desembolso',
      'integracion_trabajo',
      'dato_financiero',
      'incidencias_mes',
      'solicitud',
    ]);
  });

  it.each([
    'historial_planillas',
    'novedad_planilla',
    'adelanto_desembolso',
    'integracion_trabajo',
    'dato_financiero',
    'incidencias_mes',
    'solicitud',
  ])('Debe aceptar la tabla de nómina %s para el contador', (tabla) => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act
    const where = construirFiltroBase(CONTADOR, { tabla_afectada: tabla });

    // Assert
    expect(where.tabla_afectada).toBe(tabla);
  });

  it('Debe rechazar una tabla fuera de la lista del contador', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    expect(() =>
      construirFiltroBase(CONTADOR, { tabla_afectada: 'empleados' })
    ).toThrow(ForbiddenException);
  });
});
