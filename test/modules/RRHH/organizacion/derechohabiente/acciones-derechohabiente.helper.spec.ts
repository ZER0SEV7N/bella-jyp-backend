import {
  calcularAccionesDerechohabiente,
  motivoReactivarDerechohabiente,
} from '@/modules/RRHH/organizacion/use-cases/derechohabiente/helper/acciones-derechohabiente.helper';

describe('acciones-derechohabiente.helper - COM-M4', () => {
  it('Debe permitir desactivar un familiar activo y bloquear su reactivación', () => {
    // Arrange y Act
    const acciones = calcularAccionesDerechohabiente({
      activo: true,
      titular_activo: true,
    });

    // Assert
    expect(acciones).toEqual({
      desactivar: null,
      reactivar: 'El familiar ya se encuentra activo en el sistema.',
    });
  });

  it('Debe permitir reactivar un familiar inactivo si el titular sigue activo', () => {
    // Arrange y Act
    const acciones = calcularAccionesDerechohabiente({
      activo: false,
      titular_activo: true,
    });

    // Assert
    expect(acciones).toEqual({
      desactivar: 'El derechohabiente ya ha sido dado de baja.',
      reactivar: null,
    });
  });

  it('Debe bloquear la reactivación si el titular está cesado o inactivo', () => {
    // Arrange y Act
    const motivo = motivoReactivarDerechohabiente({
      activo: false,
      titular_activo: false,
    });

    // Assert
    expect(motivo).toBe(
      'El colaborador titular no existe, ha sido cesado o está inactivo.'
    );
  });
});
