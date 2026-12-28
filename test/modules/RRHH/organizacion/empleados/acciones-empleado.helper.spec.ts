import {
  calcularAccionesEmpleado,
  esEmpleadoOperativo,
  motivoReactivarEmpleado,
} from '@/modules/RRHH/organizacion/use-cases/empleado/helper/acciones-empleado.helper';

describe('acciones-empleado.helper - COM-M4', () => {
  it('Debe permitir editar, desactivar, cambiar estado y registrar familiares de un empleado activo', () => {
    // Arrange
    const empleado = { activo: true, deleted_at: null, estado_laboral: 'ACTIVO' };

    // Act
    const acciones = calcularAccionesEmpleado(empleado);

    // Assert
    expect(esEmpleadoOperativo(empleado)).toBe(true);
    expect(acciones).toEqual({
      editar: null,
      desactivar: null,
      reactivar: 'El colaborador ya se encuentra activo.',
      cambiar_estado: null,
      registrar_derechohabiente: null,
    });
  });

  it('Debe incluir el documento en el motivo de reactivación cuando ya está activo', () => {
    // Arrange y Act
    const motivo = motivoReactivarEmpleado({
      activo: true,
      deleted_at: null,
      nro_documento: '70112233',
    });

    // Assert
    expect(motivo).toBe(
      'El colaborador con documento 70112233 ya se encuentra activo.'
    );
  });

  it('Debe dejar solo la reactivación permitida para un empleado cesado o dado de baja', () => {
    // Arrange
    const cesado = {
      activo: false,
      deleted_at: new Date('2026-10-01T00:00:00.000Z'),
      estado_laboral: 'CESADO',
    };

    // Act
    const acciones = calcularAccionesEmpleado(cesado);

    // Assert
    expect(acciones).toEqual({
      editar: 'Un colaborador dado de baja no se puede editar; solo se puede reactivar.',
      desactivar: 'El colaborador ya se encuentra dado de baja.',
      reactivar: null,
      cambiar_estado:
        'No se puede modificar la situación operativa de un colaborador inactivo o cesado. Debe reactivarlo primero.',
      registrar_derechohabiente:
        'No se pueden registrar familiares de un colaborador dado de baja.',
    });
  });
});
