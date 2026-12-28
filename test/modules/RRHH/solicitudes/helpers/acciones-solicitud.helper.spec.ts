import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  calcularAccionesSolicitud,
  motivoAnularSolicitud,
  motivoEvaluarSolicitud,
  motivoTomarSolicitud,
  validarAccionSolicitud,
} from '@/modules/RRHH/solicitudes/helpers/acciones-solicitud.helper';

describe('acciones-solicitud.helper - COM-M4', () => {
  const base = {
    codigo: 'SOL-2026-001',
    estado: 'PENDIENTE',
    responsable_id: null,
  };

  it('Debe permitir tomar y anular una solicitud pendiente sin responsable', () => {
    // Arrange y Act
    const acciones = calcularAccionesSolicitud(base, 'user-1', 'RRHH');

    // Assert
    expect(acciones).toEqual({
      tomar: null,
      aprobar: 'La solicitud debe encontrarse en EN_REVISION antes de ser evaluada.',
      rechazar: 'La solicitud debe encontrarse en EN_REVISION antes de ser evaluada.',
      anular: null,
    });
  });

  it('Debe bloquear tomar cuando otro revisor ya tomó la solicitud', () => {
    // Arrange
    const solicitud = {
      ...base,
      estado: 'EN_REVISION',
      responsable_id: 'user-otro',
    };

    // Act
    const motivo = motivoTomarSolicitud(solicitud, 'user-1');

    // Assert
    expect(motivo).toBe('La solicitud ya se encuentra tomada por otro revisor.');
  });

  it('Debe permitir evaluar solo al responsable asignado en EN_REVISION', () => {
    // Arrange
    const solicitud = {
      ...base,
      estado: 'EN_REVISION',
      responsable_id: 'user-1',
    };

    // Act y Assert
    expect(motivoEvaluarSolicitud(solicitud, 'user-1')).toBeNull();
    expect(motivoEvaluarSolicitud(solicitud, 'user-2')).toBe(
      'Solo el responsable asignado puede evaluar esta solicitud.'
    );
    expect(
      motivoEvaluarSolicitud({ ...solicitud, responsable_id: null }, 'user-1')
    ).toBe('La solicitud no tiene un responsable asignado.');
  });

  it('Debe bloquear todas las acciones cuando la solicitud está finalizada', () => {
    // Arrange
    const cerrada = { ...base, estado: 'APROBADA' };

    // Act
    const acciones = calcularAccionesSolicitud(cerrada, 'user-1', 'ADMIN');

    // Assert
    expect(acciones).toEqual({
      tomar: 'La solicitud SOL-2026-001 se encuentra en estado APROBADA.',
      aprobar: 'La solicitud SOL-2026-001 se encuentra en estado APROBADA.',
      rechazar: 'La solicitud SOL-2026-001 se encuentra en estado APROBADA.',
      anular: 'La solicitud SOL-2026-001 se encuentra en estado APROBADA.',
    });
  });

  it('Debe bloquear la gestión para roles sin permiso y omitir el rol si no se envía', () => {
    // Arrange y Act
    const empleado = motivoAnularSolicitud(base, 'EMPLEADO');
    const sinRol = motivoAnularSolicitud(base, undefined);

    // Assert
    expect(empleado).toBe('Solo ADMIN o RRHH pueden gestionar solicitudes.');
    expect(sinRol).toBeNull();
  });

  it('Debe validar la acción con ConflictException o ForbiddenException según corresponda', () => {
    // Arrange
    const enRevision = {
      ...base,
      estado: 'EN_REVISION',
      responsable_id: 'user-1',
    };

    // Act y Assert
    expect(() =>
      validarAccionSolicitud(enRevision, 'aprobar', 'user-1')
    ).not.toThrow();
    expect(() =>
      validarAccionSolicitud(base, 'anular', 'user-1')
    ).not.toThrow();
    expect(() =>
      validarAccionSolicitud({ ...base, estado: 'ANULADA' }, 'anular', 'user-1')
    ).toThrow(ConflictException);
    expect(() =>
      validarAccionSolicitud(enRevision, 'aprobar', 'user-2')
    ).toThrow(ForbiddenException);
  });
});
