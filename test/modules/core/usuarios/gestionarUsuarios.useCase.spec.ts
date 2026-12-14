import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { GestionUsuariosUseCase } from '@/modules/core/usuarios/use-cases/gestionarUsuarios.useCase';

describe('GestionUsuariosUseCase', () => {
  const tx = {
    usuarios: { update: jest.fn() },
    tokens_seguridad: { updateMany: jest.fn() },
  };
  const prisma = {
    usuarios: { count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
    $transaction: jest.fn(),
  };
  const caso = new GestionUsuariosUseCase(prisma as never);
  const admin = { id: 'admin-1', rol: 'ADMIN' };

  function usuarioObjetivo(overrides: Record<string, unknown> = {}) {
    return {
      id: 'usuario-2',
      email: 'rrhh@jyp.com',
      rol: 'RRHH',
      activo: true,
      deleted_at: null,
      empleados: { activo: true, deleted_at: null },
      ...overrides,
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(
      async (operacion: (cliente: typeof tx) => unknown) => operacion(tx)
    );
    prisma.usuarios.count.mockResolvedValue(1);
    prisma.usuarios.findMany.mockResolvedValue([]);
    prisma.usuarios.findUnique.mockResolvedValue(usuarioObjetivo());
    tx.usuarios.update.mockResolvedValue({
      id: 'usuario-2',
      email: 'rrhh@jyp.com',
      rol: 'RRHH',
      activo: false,
    });
    tx.tokens_seguridad.updateMany.mockResolvedValue({ count: 1 });
  });

  describe('listar', () => {
    it('Debe paginar y filtrar por rol, estado y búsqueda', async () => {
      // Arrange: búsqueda de dos términos sobre usuarios activos de RRHH.
      // Act: listar usuarios.
      const resultado = await caso.listar({
        page: 2,
        limit: 10,
        rol: 'RRHH',
        activo: true,
        search: ' ana ramos ',
      } as never);

      // Assert: aplica todos los filtros y la paginación.
      expect(prisma.usuarios.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
            rol: 'RRHH',
            activo: true,
            AND: [
              expect.objectContaining({ OR: expect.any(Array) as unknown }),
              expect.objectContaining({ OR: expect.any(Array) as unknown }),
            ],
          }) as unknown,
        })
      );
      expect(prisma.usuarios.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 10, take: 10 })
      );
      expect(resultado.meta).toEqual({
        total: 1,
        page: 2,
        limit: 10,
        totalPages: 1,
      });
    });

    it('Debe usar la primera página y omitir filtros vacíos', async () => {
      // Arrange: sin filtros ni búsqueda.
      // Act: listar usuarios.
      await caso.listar({ search: '   ' } as never);

      // Assert: solo excluye eliminados y pagina desde el inicio.
      expect(prisma.usuarios.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0, take: 20 })
      );
      const where = prisma.usuarios.count.mock.calls[0][0].where;
      expect(where.AND).toBeUndefined();
      expect(where.rol).toBeUndefined();
      expect(where.activo).toBeUndefined();
    });
  });

  describe('cambiarEstado', () => {
    it('Debe impedir que un administrador desactive su propia cuenta', async () => {
      // Arrange: el actor se apunta a sí mismo con activo=false.
      // Act: cambiar el estado.
      const operacion = caso.cambiarEstado(admin.id, false, admin);

      // Assert: la validación ocurre antes de consultar la base.
      await expect(operacion).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.usuarios.findUnique).not.toHaveBeenCalled();
    });

    it('Debe responder 404 cuando el usuario objetivo no existe', async () => {
      // Arrange: el identificador no corresponde a una cuenta.
      prisma.usuarios.findUnique.mockResolvedValue(null);

      // Act: cambiar el estado.
      const operacion = caso.cambiarEstado('usuario-inexistente', false, admin);

      // Assert: se informa recurso no encontrado.
      await expect(operacion).rejects.toBeInstanceOf(NotFoundException);
      expect(tx.usuarios.update).not.toHaveBeenCalled();
    });

    it('Debe impedir reactivar una cuenta cuyo vínculo laboral está inactivo', async () => {
      // Arrange: el colaborador asociado está cesado.
      prisma.usuarios.findUnique.mockResolvedValue(
        usuarioObjetivo({
          activo: false,
          empleados: { activo: false, deleted_at: null },
        })
      );

      // Act: reactivar la cuenta.
      const operacion = caso.cambiarEstado('usuario-2', true, admin);

      // Assert: la regla de negocio bloquea la reactivación.
      await expect(operacion).rejects.toBeInstanceOf(BadRequestException);
      expect(tx.usuarios.update).not.toHaveBeenCalled();
    });

    it('Debe desactivar la cuenta y revocar todas sus sesiones', async () => {
      // Arrange: usuario activo con sesiones vigentes.
      // Act: desactivar la cuenta.
      const resultado = await caso.cambiarEstado('usuario-2', false, admin);

      // Assert: actualiza el estado y marca los tokens como usados.
      expect(tx.usuarios.update).toHaveBeenCalledWith({
        where: { id: 'usuario-2' },
        data: { activo: false },
        select: { id: true, email: true, rol: true, activo: true },
      });
      expect(tx.tokens_seguridad.updateMany).toHaveBeenCalledWith({
        where: { usuario_id: 'usuario-2', usado: false },
        data: { usado: true },
      });
      expect(resultado.activo).toBe(false);
    });

    it('Debe reactivar la cuenta sin revocar sesiones', async () => {
      // Arrange: usuario inactivo con vínculo laboral vigente.
      prisma.usuarios.findUnique.mockResolvedValue(
        usuarioObjetivo({ activo: false })
      );

      // Act: reactivar la cuenta.
      await caso.cambiarEstado('usuario-2', true, admin);

      // Assert: solo cambia el estado.
      expect(tx.usuarios.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { activo: true } })
      );
      expect(tx.tokens_seguridad.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('cambiarRol', () => {
    it('Debe impedir que un usuario modifique su propio rol', async () => {
      // Arrange: el actor es el usuario objetivo.
      // Act: cambiar el rol.
      const operacion = caso.cambiarRol(admin.id, 'RRHH', admin);

      // Assert: se rechaza antes de consultar.
      await expect(operacion).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.usuarios.findUnique).not.toHaveBeenCalled();
    });

    it('Debe impedir que RRHH escale privilegios a ADMIN', async () => {
      // Arrange: un actor RRHH intenta asignar ADMIN.
      // Act: cambiar el rol.
      const operacion = caso.cambiarRol('usuario-2', 'ADMIN', {
        id: 'rrhh-1',
        rol: 'RRHH',
      });

      // Assert: la jerarquía se valida antes de escribir.
      await expect(operacion).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.usuarios.findUnique).not.toHaveBeenCalled();
      expect(tx.usuarios.update).not.toHaveBeenCalled();
    });

    it('Debe impedir asignar el rol reservado JYP', async () => {
      // Arrange: incluso ADMIN intenta asignar JYP.
      // Act: cambiar el rol.
      const operacion = caso.cambiarRol('usuario-2', 'JYP', admin);

      // Assert: JYP solo se aprovisiona desde la administración del software.
      await expect(operacion).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.usuarios.findUnique).not.toHaveBeenCalled();
    });

    it('Debe responder 404 cuando el usuario objetivo no existe', async () => {
      // Arrange: el identificador no corresponde a una cuenta.
      prisma.usuarios.findUnique.mockResolvedValue(null);

      // Act: cambiar el rol.
      const operacion = caso.cambiarRol(
        'usuario-inexistente',
        'EMPLEADO',
        admin
      );

      // Assert: se informa recurso no encontrado.
      await expect(operacion).rejects.toBeInstanceOf(NotFoundException);
      expect(tx.usuarios.update).not.toHaveBeenCalled();
    });

    it('Debe impedir modificar a un usuario con rol superior', async () => {
      // Arrange: un actor RRHH intenta cambiar a un usuario ADMIN.
      prisma.usuarios.findUnique.mockResolvedValue(
        usuarioObjetivo({ rol: 'ADMIN' })
      );

      // Act: cambiar el rol.
      const operacion = caso.cambiarRol('usuario-2', 'EMPLEADO', {
        id: 'rrhh-1',
        rol: 'RRHH',
      });

      // Assert: no puede degradar a un rol que no administra.
      await expect(operacion).rejects.toBeInstanceOf(ForbiddenException);
      expect(tx.usuarios.update).not.toHaveBeenCalled();
    });

    it('Debe cambiar el rol y revocar las sesiones vigentes', async () => {
      // Arrange: usuario EMPLEADO y actor ADMIN.
      prisma.usuarios.findUnique.mockResolvedValue(
        usuarioObjetivo({ rol: 'EMPLEADO' })
      );

      // Act: cambiar el rol a RRHH.
      await caso.cambiarRol('usuario-2', 'RRHH', admin);

      // Assert: actualiza el rol y fuerza un nuevo inicio de sesión.
      expect(tx.usuarios.update).toHaveBeenCalledWith({
        where: { id: 'usuario-2' },
        data: { rol: 'RRHH' },
        select: { id: true, email: true, rol: true, activo: true },
      });
      expect(tx.tokens_seguridad.updateMany).toHaveBeenCalledWith({
        where: { usuario_id: 'usuario-2', usado: false },
        data: { usado: true },
      });
    });
  });
});
