//test/modules/core/audit/use-cases/actividadAuditoria.useCase.spec.ts
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ListarActividadUseCase } from '@/modules/core/audit/use-cases/listarActividad.useCase';
import { ListarLineaTiempoAfectadoUseCase } from '@/modules/core/audit/use-cases/listarLineaTiempoAfectado.useCase';
import { ObtenerActividadPorIdUseCase } from '@/modules/core/audit/use-cases/obtenerActividadPorId.useCase';
import { TABLAS_PERMITIDAS_RRHH } from '@/modules/core/audit/config/auditoria-tablas.config';
import type { PrismaService } from '@/common/prisma/prisma.service';

const ID_EMPLEADO = '0192a000-0000-7000-8000-000000000001';

function crearPrismaSimulado(filas: unknown[] = []) {
  const catalogo = () => ({ findMany: jest.fn().mockResolvedValue([]) });
  const mock = {
    audit_log: {
      count: jest.fn().mockResolvedValue(filas.length),
      findMany: jest.fn().mockResolvedValue(filas),
      findFirst: jest.fn().mockResolvedValue(filas[0] ?? null),
    },
    empleados: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: ID_EMPLEADO,
          nombre: 'Luis',
          apellido: 'Quispe',
          nro_documento: '45871236',
        },
      ]),
    },
    area: catalogo(),
    cargo: catalogo(),
    jornada: catalogo(),
    bancos: catalogo(),
    tipo_afp: catalogo(),
    regimen_pension: catalogo(),
    tipo_documento: catalogo(),
    usuarios: catalogo(),
    $transaction: jest.fn((consultas: Promise<unknown>[]) =>
      Promise.all(consultas)
    ),
  };
  return { mock, prisma: mock as unknown as PrismaService };
}

const filaContrato = {
  id: '0193a000-0000-7000-8000-000000000001',
  created_at: new Date('2026-11-08T15:20:00.000Z'),
  accion: 'CREATE',
  tabla_afectada: 'contratos',
  registro_id: '0192a000-0000-7000-8000-000000000010',
  valores_antes: null,
  valores_despues: { empleado_id: ID_EMPLEADO, estado: 'VIGENTE' },
  afectado_tipo: 'empleado',
  afectado_id: ID_EMPLEADO,
  usuarios: null,
};

describe('ListarActividadUseCase', () => {
  it('Debe paginar, pasar los filtros de afectado y fechas y presentar las filas', async () => {
    // Arrange
    const { mock, prisma } = crearPrismaSimulado([filaContrato]);
    const useCase = new ListarActividadUseCase(prisma);

    // Act
    const resultado = await useCase.execute(
      {
        page: 2,
        limit: 10,
        afectado_tipo: 'empleado',
        afectado_id: ID_EMPLEADO,
        desde: '2026-11-01',
        hasta: '2026-11-30',
      },
      { id: 'u1', rol: 'ADMIN' }
    );

    // Assert
    const where = (
      (mock.audit_log.findMany.mock.calls as unknown[][])[0][0] as {
        where: Record<string, unknown>;
      }
    ).where;
    expect(where).toMatchObject({
      afectado_tipo: 'empleado',
      afectado_id: ID_EMPLEADO,
    });
    expect(where.created_at).toEqual({
      gte: new Date('2026-11-01T05:00:00.000Z'),
      lt: new Date('2026-12-01T05:00:00.000Z'),
    });
    expect(mock.audit_log.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 10, take: 10 })
    );
    expect(resultado.meta).toEqual({
      total: 1,
      page: 2,
      limit: 10,
      totalPages: 1,
    });
    expect(resultado.data[0]).toMatchObject({
      accion_etiqueta: 'Creación',
      resumen: 'Registró un contrato de Luis Quispe',
    });
  });

  it('Debe restringir a RRHH a las tablas de su ámbito cuando no pide una tabla', async () => {
    // Arrange
    const { mock, prisma } = crearPrismaSimulado();
    const useCase = new ListarActividadUseCase(prisma);

    // Act
    await useCase.execute({ page: 1, limit: 50 }, { id: 'u1', rol: 'RRHH' });

    // Assert
    const where = (
      (mock.audit_log.count.mock.calls as unknown[][])[0][0] as {
        where: Record<string, unknown>;
      }
    ).where;
    expect(where.tabla_afectada).toEqual({ in: [...TABLAS_PERMITIDAS_RRHH] });
  });

  it('Debe rechazar a RRHH que pide una tabla fuera de su ámbito', async () => {
    // Arrange
    const { prisma } = crearPrismaSimulado();
    const useCase = new ListarActividadUseCase(prisma);

    // Act y Assert
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      useCase.execute(
        { page: 1, limit: 50, tabla_afectada: 'usuarios' },
        { id: 'u1', rol: 'RRHH' }
      )
    ).rejects.toThrow(ForbiddenException);
  });

  it('Debe rechazar a los roles que no pueden auditar', async () => {
    // Arrange
    const { prisma } = crearPrismaSimulado();
    const useCase = new ListarActividadUseCase(prisma);

    // Act y Assert
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      useCase.execute({ page: 1, limit: 50 }, { id: 'u1', rol: 'EMPLEADO' })
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('ObtenerActividadPorIdUseCase', () => {
  it('Debe devolver el detalle con cambios y aplicar el filtro de rol en la consulta', async () => {
    // Arrange
    const { mock, prisma } = crearPrismaSimulado([filaContrato]);
    const useCase = new ObtenerActividadPorIdUseCase(prisma);

    // Act
    const detalle = await useCase.execute(filaContrato.id, {
      id: 'u1',
      rol: 'RRHH',
    });

    // Assert
    const where = (
      (mock.audit_log.findFirst.mock.calls as unknown[][])[0][0] as {
        where: Record<string, unknown>;
      }
    ).where;
    expect(where).toMatchObject({
      id: filaContrato.id,
      tabla_afectada: { in: [...TABLAS_PERMITIDAS_RRHH] },
    });
    expect(detalle.cambios).toEqual([
      {
        campo: 'estado',
        etiqueta: 'Estado del contrato',
        tipo: 'enum',
        antes: null,
        despues: 'Vigente',
      },
    ]);
  });

  it('Debe lanzar 404 si el registro no existe o el rol no lo puede ver', async () => {
    // Arrange
    const { prisma } = crearPrismaSimulado([]);
    const useCase = new ObtenerActividadPorIdUseCase(prisma);

    // Act y Assert
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      useCase.execute(filaContrato.id, { id: 'u1', rol: 'RRHH' })
    ).rejects.toThrow(NotFoundException);
  });
});

describe('ListarLineaTiempoAfectadoUseCase', () => {
  it('Debe filtrar por el tipo e ID del afectado y ordenar de lo más reciente a lo más antiguo', async () => {
    // Arrange
    const { mock, prisma } = crearPrismaSimulado([filaContrato]);
    const useCase = new ListarLineaTiempoAfectadoUseCase(prisma);

    // Act
    const resultado = await useCase.execute(
      { tipo: 'empleado', id: ID_EMPLEADO },
      { page: 1, limit: 20 },
      { id: 'u1', rol: 'ADMIN' }
    );

    // Assert
    expect(mock.audit_log.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { afectado_tipo: 'empleado', afectado_id: ID_EMPLEADO },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      })
    );
    expect(resultado.data).toHaveLength(1);
  });

  it('Debe filtrar por módulo Contratos usando el grupo de tablas', async () => {
    // Arrange
    const { mock, prisma } = crearPrismaSimulado([filaContrato]);
    const useCase = new ListarLineaTiempoAfectadoUseCase(prisma);

    // Act
    await useCase.execute(
      { tipo: 'empleado', id: ID_EMPLEADO },
      { page: 1, limit: 20, modulo: 'CONTRATOS' },
      { id: 'u1', rol: 'ADMIN' }
    );

    // Assert
    expect(mock.audit_log.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          afectado_tipo: 'empleado',
          afectado_id: ID_EMPLEADO,
          tabla_afectada: { in: ['contratos'] },
        },
      })
    );
  });

  it('Debe excluir marcaciones del módulo Asistencia cuando se pide', async () => {
    // Arrange
    const { mock, prisma } = crearPrismaSimulado();
    const useCase = new ListarLineaTiempoAfectadoUseCase(prisma);

    // Act
    await useCase.execute(
      { tipo: 'empleado', id: ID_EMPLEADO },
      {
        page: 1,
        limit: 20,
        modulo: 'ASISTENCIA',
        excluir_marcaciones: true,
      },
      { id: 'u1', rol: 'RRHH' }
    );

    // Assert
    const where = (
      (mock.audit_log.count.mock.calls as unknown[][])[0][0] as {
        where: { tabla_afectada: { in: string[] } };
      }
    ).where;
    expect(where.tabla_afectada.in).toEqual([
      'asistencia_decision',
      'asistencia_jornada',
      'incidencias_mes',
    ]);
  });

  it('Debe excluir solo las marcaciones para RRHH cuando no se elige módulo', async () => {
    // Arrange
    const { mock, prisma } = crearPrismaSimulado();
    const useCase = new ListarLineaTiempoAfectadoUseCase(prisma);

    // Act
    await useCase.execute(
      { tipo: 'empleado', id: ID_EMPLEADO },
      { page: 1, limit: 20, excluir_marcaciones: true },
      { id: 'u1', rol: 'RRHH' }
    );

    // Assert
    const where = (
      (mock.audit_log.count.mock.calls as unknown[][])[0][0] as {
        where: { tabla_afectada: { in: string[] } };
      }
    ).where;
    expect(where.tabla_afectada.in).not.toContain('asistencia_marcacion');
    expect(where.tabla_afectada.in).toEqual(
      expect.arrayContaining(['empleados', 'contratos', 'solicitud'])
    );
  });

  it('Debe filtrar acciones de negocio antes de paginar y conservar el total filtrado', async () => {
    // Arrange: una creación y una edición del mismo colaborador.
    const filaEdicion = {
      ...filaContrato,
      id: '0193a000-0000-7000-8000-000000000002',
      accion: 'UPDATE',
      valores_antes: { empleado_id: ID_EMPLEADO, estado: 'VIGENTE' },
      valores_despues: { empleado_id: ID_EMPLEADO, estado: 'RENOVADO' },
    };
    const { mock, prisma } = crearPrismaSimulado([
      filaContrato,
      filaEdicion,
    ]);
    const useCase = new ListarLineaTiempoAfectadoUseCase(prisma);

    // Act
    const resultado = await useCase.execute(
      { tipo: 'empleado', id: ID_EMPLEADO },
      { page: 1, limit: 10, accion: 'Creación' },
      { id: 'u1', rol: 'ADMIN' }
    );

    // Assert
    expect(mock.audit_log.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { afectado_tipo: 'empleado', afectado_id: ID_EMPLEADO },
      })
    );
    expect(mock.audit_log.findMany.mock.calls[0][0]).not.toHaveProperty(
      'skip'
    );
    expect(mock.audit_log.count).not.toHaveBeenCalled();
    expect(resultado.meta).toEqual({
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
    expect(resultado.data).toHaveLength(1);
    expect(resultado.data[0].accion_etiqueta).toBe('Creación');
  });

  it('Debe filtrar acciones técnicas directamente en la consulta Prisma', async () => {
    // Arrange
    const { mock, prisma } = crearPrismaSimulado([filaContrato]);
    const useCase = new ListarLineaTiempoAfectadoUseCase(prisma);

    // Act
    await useCase.execute(
      { tipo: 'empleado', id: ID_EMPLEADO },
      { page: 1, limit: 20, accion: 'update' },
      { id: 'u1', rol: 'ADMIN' }
    );

    // Assert
    expect(mock.audit_log.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          afectado_tipo: 'empleado',
          afectado_id: ID_EMPLEADO,
          accion: 'UPDATE',
        },
        skip: 0,
        take: 20,
      })
    );
  });
});
