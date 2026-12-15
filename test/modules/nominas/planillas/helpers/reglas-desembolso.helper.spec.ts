import {
  MAX_MESES_DIFERENCIA_DESCUENTO,
  obtenerFechaAprobacionSolicitud,
  validarFechaEntregaAprobacion,
  validarPeriodoDescuento,
} from '@/modules/nomina/planillas/helpers/reglas-desembolso.helper';

describe('reglas-desembolso.helper - PLA-F16', () => {
  it('Debe obtener la fecha de aprobación priorizando fecha_aprobacion y usando updated_at como respaldo', () => {
    // Arrange
    const updatedAt = new Date('2026-09-10T15:00:00.000Z');
    const fechaAprobacion = new Date('2026-09-09T15:00:00.000Z');

    // Act y Assert
    expect(
      obtenerFechaAprobacionSolicitud({ fecha_aprobacion: fechaAprobacion, updated_at: updatedAt })
    ).toBe(fechaAprobacion);
    expect(obtenerFechaAprobacionSolicitud({ updated_at: updatedAt })).toBe(updatedAt);
  });

  it('Debe comparar la fecha de aprobación por día calendario de Lima', () => {
    // Arrange: 02:00 UTC del 11-09 es 21:00 del 10-09 en America/Lima.
    const aprobacion = new Date('2026-09-11T02:00:00.000Z');

    // Act y Assert
    expect(() =>
      validarFechaEntregaAprobacion('2026-09-10', aprobacion)
    ).not.toThrow();
    expect(() =>
      validarFechaEntregaAprobacion('2026-09-09', aprobacion)
    ).toThrow('anterior a la fecha de aprobación');
  });

  it('Debe permitir el mes de entrega y hasta el tope de 3 meses de diferencia', () => {
    // Arrange: entrega septiembre 2026.
    const base = { fechaEntrega: '2026-09-12' };

    // Act y Assert
    expect(() =>
      validarPeriodoDescuento({ ...base, periodoDescuento: '2026-09' })
    ).not.toThrow();
    expect(() =>
      validarPeriodoDescuento({
        ...base,
        periodoDescuento: `2026-${String(9 + MAX_MESES_DIFERENCIA_DESCUENTO).padStart(2, '0')}`,
      })
    ).not.toThrow();
    expect(() =>
      validarPeriodoDescuento({ ...base, periodoDescuento: '2027-01' })
    ).toThrow('no puede exceder 3 meses');
  });

  it('Debe rechazar período anterior al mes de entrega o con formato inválido', () => {
    // Arrange y Act y Assert
    expect(() =>
      validarPeriodoDescuento({
        fechaEntrega: '2026-09-12',
        periodoDescuento: '2026-08',
      })
    ).toThrow('anterior al mes de entrega');
    expect(() =>
      validarPeriodoDescuento({
        fechaEntrega: '2026-09-12',
        periodoDescuento: '2026-13',
      })
    ).toThrow('formato YYYY-MM');
  });

  it('Debe rechazar período fuera del vínculo laboral (antes del ingreso o posterior al cese)', () => {
    // Arrange
    const empleado = {
      fecha_inicio: new Date('2026-09-15'),
      fecha_cese: new Date('2026-10-20'),
    };

    // Act y Assert
    expect(() =>
      validarPeriodoDescuento({
        fechaEntrega: '2026-09-12',
        periodoDescuento: '2026-09',
        empleado,
      })
    ).not.toThrow();
    expect(() =>
      validarPeriodoDescuento({
        fechaEntrega: '2026-09-12',
        periodoDescuento: '2026-11',
        empleado,
      })
    ).toThrow('posterior al mes de cese');
    expect(() =>
      validarPeriodoDescuento({
        fechaEntrega: '2026-08-12',
        periodoDescuento: '2026-08',
        empleado,
      })
    ).toThrow('anterior al mes de ingreso');
  });
});
