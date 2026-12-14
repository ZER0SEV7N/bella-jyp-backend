import { ForbiddenException } from '@nestjs/common';
import { ObtenerHistorialUseCase } from '@/modules/core/audit/use-cases/obtenerHistorial.useCase';

describe('ObtenerHistorialUseCase', () => {
  const prisma = {
    audit_log: { count: jest.fn(), findMany: jest.fn() },
  };
  const caso = new ObtenerHistorialUseCase(prisma as never);
  const rrhh = { id: 'usuario-rrhh', rol: 'RRHH' };
  const admin = { id: 'usuario-admin', rol: 'ADMIN' };

  function filaAuditoria(overrides: Record<string, unknown> = {}) {
    return {
      id: 'log-1',
      created_at: new Date('2026-11-20T15:00:00.000Z'),
      accion: 'EDICION',
      tabla_afectada: 'empleados',
      registro_id: 'empleado-1',
      valores_antes: { nombre: 'Ana' },
      valores_despues: { nombre: 'Ana María' },
      usuarios: {
        id: 'usuario-1',
        rol: 'RRHH',
        empleados: { nombre: 'Ana', apellido: 'Ramos' },
      },
      ...overrides,
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.audit_log.count.mockResolvedValue(2);
    prisma.audit_log.findMany.mockResolvedValue([
      filaAuditoria(),
      filaAuditoria({
        id: 'log-2',
        accion: 'CREACION',
        usuarios: null,
      }),
    ]);
  });

  it('Debe impedir que RRHH audite la tabla de usuarios (AUD-F4)', async () => {
    // Arrange: RRHH solicita el historial de una tabla de seguridad.
    const operacion = caso.obtenerHistorialRegistro(
      'usuarios',
      'usuario-1',
      rrhh
    );

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(operacion).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.audit_log.count).not.toHaveBeenCalled();
    expect(prisma.audit_log.findMany).not.toHaveBeenCalled();
  });

  it('Debe impedir el acceso a un rol sin privilegios de auditoría', async () => {
    // Arrange: un rol operativo intenta consultar el historial.
    const operacion = caso.obtenerHistorialRegistro('empleados', 'empleado-1', {
      id: 'asistente-1',
      rol: 'ASISTENTE',
    });

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(operacion).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.audit_log.findMany).not.toHaveBeenCalled();
  });

  it('Debe paginar y calcular los cambios del registro solicitado', async () => {
    // Arrange: dos registros históricos para la tabla permitida.
    // Act: solicitar la segunda página con un elemento por página.
    const resultado = await caso.obtenerHistorialRegistro(
      'empleados',
      'empleado-1',
      rrhh,
      2,
      1
    );

    // Assert: aplica filtros, paginación y transforma los cambios.
    expect(prisma.audit_log.count).toHaveBeenCalledWith({
      where: { tabla_afectada: 'empleados', registro_id: 'empleado-1' },
    });
    expect(prisma.audit_log.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tabla_afectada: 'empleados', registro_id: 'empleado-1' },
        skip: 1,
        take: 1,
        orderBy: { created_at: 'desc' },
      })
    );
    expect(resultado.meta).toEqual({
      total: 2,
      page: 2,
      limit: 1,
      totalPages: 2,
    });
    expect(resultado.data[0]).toMatchObject({
      id: 'log-1',
      accion: 'EDICION',
      tabla_afectada: 'empleados',
      registro_id: 'empleado-1',
      usuario: { id: 'usuario-1', nombre: 'Ana Ramos', rol: 'RRHH' },
    });
    expect(resultado.data[0].cambios).toHaveLength(1);
    expect(resultado.data[0].cambios[0].campo).toBe('nombre');
    expect(resultado.data[0].campos_modificados).toHaveLength(1);
  });

  it('Debe identificar como Sistema un registro sin usuario asociado', async () => {
    // Arrange: el historial incluye una acción del sistema.
    // Act: consultar la primera página con los valores por defecto.
    const resultado = await caso.obtenerHistorialRegistro(
      'empleados',
      'empleado-1',
      admin
    );

    // Assert: el usuario nulo no rompe la respuesta.
    expect(resultado.data[1].usuario).toBeNull();
    expect(resultado.meta).toEqual({
      total: 2,
      page: 1,
      limit: 20,
      totalPages: 1,
    });
  });

  it('Debe responder una página vacía cuando no hay historial', async () => {
    // Arrange: el registro no tiene cambios auditados.
    prisma.audit_log.count.mockResolvedValue(0);
    prisma.audit_log.findMany.mockResolvedValue([]);

    // Act: consultar el historial.
    const resultado = await caso.obtenerHistorialRegistro(
      'empleados',
      'empleado-sin-historial',
      rrhh
    );

    // Assert: totalPages no se divide por cero ni inventa registros.
    expect(resultado.data).toEqual([]);
    expect(resultado.meta.totalPages).toBe(0);
  });

  it('Debe permitir a ADMIN auditar la tabla de usuarios', async () => {
    // Arrange: ADMIN consulta una tabla restringida para RRHH.
    // Act: solicitar el historial.
    const resultado = await caso.obtenerHistorialRegistro(
      'usuarios',
      'usuario-1',
      admin
    );

    // Assert: la consulta se ejecuta y devuelve los registros.
    expect(resultado.data).toHaveLength(2);
    expect(prisma.audit_log.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tabla_afectada: 'usuarios', registro_id: 'usuario-1' },
      })
    );
  });
});
