jest.mock('argon2', () => ({
  argon2id: 2,
  hash: jest.fn(),
  verify: jest.fn(),
}));

import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { CambiarMiPasswordUseCase } from '@/modules/core/usuarios/use-cases/cambiarMiPassword.useCase';

describe('CambiarMiPasswordUseCase', () => {
  const argon2Mock = argon2 as jest.Mocked<typeof argon2>;
  const tx = {
    usuarios: { update: jest.fn() },
    tokens_seguridad: { updateMany: jest.fn() },
  };
  const prisma = {
    usuarios: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };
  const caso = new CambiarMiPasswordUseCase(prisma as never);

  function usuarioValido(overrides: Record<string, unknown> = {}) {
    return {
      id: 'usuario-1',
      activo: true,
      deleted_at: null,
      password_hash: 'hash-actual',
      ...overrides,
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(
      async (operacion: (cliente: typeof tx) => unknown) => operacion(tx)
    );
    prisma.usuarios.findUnique.mockResolvedValue(usuarioValido());
    argon2Mock.verify.mockResolvedValue(true);
    argon2Mock.hash.mockResolvedValue('hash-nuevo');
    tx.usuarios.update.mockResolvedValue({ id: 'usuario-1' });
    tx.tokens_seguridad.updateMany.mockResolvedValue({ count: 2 });
  });

  it('Debe rechazar una nueva contraseña vacía o demasiado corta', async () => {
    // Arrange: dos solicitudes que no cumplen el mínimo de ocho caracteres.
    const vacia = caso.cambiarMiPassword('usuario-1', 'actual', '');
    const corta = caso.cambiarMiPassword('usuario-1', 'actual', '1234567');

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(vacia).rejects.toBeInstanceOf(BadRequestException);
    await expect(corta).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.usuarios.findUnique).not.toHaveBeenCalled();
  });

  it('Debe rechazar una contraseña actual vacía aunque la nueva sea válida', async () => {
    // Arrange: falta la contraseña actual.
    const operacion = caso.cambiarMiPassword(
      'usuario-1',
      '',
      'nueva-clave-2026'
    );

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(operacion).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.usuarios.findUnique).not.toHaveBeenCalled();
  });

  it('Debe responder 404 cuando el usuario no existe', async () => {
    // Arrange: el identificador no corresponde a ninguna cuenta.
    prisma.usuarios.findUnique.mockResolvedValue(null);

    // Act: intentar cambiar la contraseña.
    const operacion = caso.cambiarMiPassword(
      'usuario-inexistente',
      'actual',
      'nueva-clave-2026'
    );

    // Assert: se informa recurso no encontrado.
    await expect(operacion).rejects.toBeInstanceOf(NotFoundException);
    expect(argon2Mock.verify).not.toHaveBeenCalled();
  });

  it.each([
    ['inactiva', { activo: false }],
    ['eliminada', { deleted_at: new Date('2026-01-01') }],
  ])('Debe responder 404 cuando la cuenta está %s', async (_caso, cambios) => {
    // Arrange: la cuenta existe pero no puede autenticarse.
    prisma.usuarios.findUnique.mockResolvedValue(usuarioValido(cambios));

    // Act: intentar cambiar la contraseña.
    const operacion = caso.cambiarMiPassword(
      'usuario-1',
      'actual',
      'nueva-clave-2026'
    );

    // Assert: no se verifica ni actualiza la contraseña.
    await expect(operacion).rejects.toBeInstanceOf(NotFoundException);
    expect(argon2Mock.verify).not.toHaveBeenCalled();
    expect(tx.usuarios.update).not.toHaveBeenCalled();
  });

  it('Debe responder 401 cuando la contraseña actual no coincide', async () => {
    // Arrange: el hash no corresponde a la contraseña enviada.
    argon2Mock.verify.mockResolvedValueOnce(false);

    // Act: intentar cambiar la contraseña.
    const operacion = caso.cambiarMiPassword(
      'usuario-1',
      'incorrecta',
      'nueva-clave-2026'
    );

    // Assert: el error señala el campo de la contraseña actual.
    await expect(operacion).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(operacion).rejects.toMatchObject({
      response: expect.objectContaining({ campo: 'password_actual' }),
    });
    expect(tx.usuarios.update).not.toHaveBeenCalled();
  });

  it('Debe rechazar una nueva contraseña idéntica a la actual', async () => {
    // Arrange: ambas verificaciones confirman que el texto es el mismo.
    argon2Mock.verify.mockResolvedValue(true);

    // Act: intentar cambiar la contraseña.
    const operacion = caso.cambiarMiPassword(
      'usuario-1',
      'misma-clave',
      'misma-clave'
    );

    // Assert: se informa el campo nueva_password sin escribir en la base.
    await expect(operacion).rejects.toBeInstanceOf(BadRequestException);
    await expect(operacion).rejects.toMatchObject({
      response: expect.objectContaining({ campo: 'nueva_password' }),
    });
    expect(argon2Mock.hash).not.toHaveBeenCalled();
    expect(tx.usuarios.update).not.toHaveBeenCalled();
  });

  it('Debe actualizar el hash y revocar los refresh tokens vigentes', async () => {
    // Arrange: la contraseña actual es correcta y la nueva es distinta.
    argon2Mock.verify.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    // Act: cambiar la contraseña.
    const resultado = await caso.cambiarMiPassword(
      'usuario-1',
      'actual',
      'nueva-clave-2026'
    );

    // Assert: se guarda el hash Argon2id y se invalidan las sesiones previas.
    expect(argon2Mock.hash).toHaveBeenCalledWith('nueva-clave-2026', {
      type: argon2.argon2id,
    });
    expect(tx.usuarios.update).toHaveBeenCalledWith({
      where: { id: 'usuario-1' },
      data: { password_hash: 'hash-nuevo' },
    });
    expect(tx.tokens_seguridad.updateMany).toHaveBeenCalledWith({
      where: {
        usuario_id: 'usuario-1',
        proposito: 'REFRESH_TOKEN',
        usado: false,
      },
      data: { usado: true },
    });
    expect(resultado).toEqual({
      message: 'Contraseña actualizada exitosamente.',
    });
  });

  it('Debe propagar el fallo de la transacción sin devolver éxito', async () => {
    // Arrange: la actualización del hash falla dentro de la transacción.
    argon2Mock.verify.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    prisma.$transaction.mockRejectedValue(new Error('conexión perdida'));

    // Act: intentar cambiar la contraseña.
    const operacion = caso.cambiarMiPassword(
      'usuario-1',
      'actual',
      'nueva-clave-2026'
    );

    // Assert: el error original llega al filtro global.
    await expect(operacion).rejects.toThrow('conexión perdida');
  });
});
