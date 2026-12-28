import {
  calcularAccionesContrato,
  motivoAnularContrato,
  motivoEditarContrato,
  motivoRenovarContrato,
  motivoSubirPdfContrato,
} from '@/modules/RRHH/contrato/helpers/acciones-contrato.helper';

describe('acciones-contrato.helper - COM-M4', () => {
  const base = {
    estado: 'VIGENTE',
    url: null,
    fecha_fin: new Date('2026-12-31T00:00:00.000Z'),
    deleted_at: null,
    empleado_activo: true,
  };

  it('Debe permitir todas las acciones de un contrato vigente sin PDF y con empleado activo', () => {
    // Arrange y Act
    const acciones = calcularAccionesContrato(base);

    // Assert
    expect(acciones).toEqual({
      editar: null,
      subir_pdf: null,
      renovar: null,
      anular: null,
    });
  });

  it('Debe bloquear editar, subir PDF y anular cuando el contrato ya tiene archivo', () => {
    // Arrange
    const contrato = { ...base, url: '/archivos/contratos/c.pdf' };

    // Act y Assert
    expect(motivoEditarContrato(contrato)).toContain('PDF firmado');
    expect(motivoSubirPdfContrato(contrato)).toBe(
      'El contrato ya tiene un PDF asociado. No se puede subir otro.'
    );
    expect(motivoAnularContrato(contrato)).toContain('PDF firmado');
    expect(motivoRenovarContrato(contrato)).toBeNull();
  });

  it('Debe bloquear renovar según estado del contrato y del empleado', () => {
    // Arrange y Act y Assert
    expect(
      motivoRenovarContrato({ ...base, empleado_activo: false })
    ).toContain('colaborador inactivo o cesado');
    expect(
      motivoRenovarContrato({ ...base, estado: 'RENOVADO' })
    ).toBe('Este contrato ya fue renovado previamente por otra adenda.');
    expect(
      motivoRenovarContrato({ ...base, estado: 'VENCIDO' })
    ).toBe('No se puede renovar un contrato en estado VENCIDO.');
    expect(motivoRenovarContrato({ ...base, fecha_fin: null })).toContain(
      'sin fecha de fin'
    );
  });

  it('Debe bloquear las acciones de un contrato anulado', () => {
    // Arrange
    const anulado = {
      ...base,
      estado: 'ANULADO',
      deleted_at: new Date('2026-11-01T00:00:00.000Z'),
    };

    // Act
    const acciones = calcularAccionesContrato(anulado);

    // Assert
    expect(acciones).toEqual({
      editar: 'El contrato está anulado y no admite cambios.',
      subir_pdf: 'El contrato está anulado y no admite cambios.',
      renovar: 'No se puede renovar un contrato en estado ANULADO.',
      anular: 'El contrato está anulado y no admite cambios.',
    });
  });

  it('Debe rechazar anular un contrato finalizado sin archivo', () => {
    // Arrange y Act
    const motivo = motivoAnularContrato({ ...base, estado: 'FINALIZADO' });

    // Assert
    expect(motivo).toBe('No se puede anular un contrato en estado FINALIZADO.');
  });
});
