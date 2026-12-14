import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { RefrescarTokenUseCase } from '@/modules/core/auth/use-cases/refrescarToken.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { hashearRefreshToken } from '@/modules/core/auth/helpers/auth-token.helper';

describe('RefrescarTokenUseCase - Pruebas Unitarias Exhaustivas', () => {
  let useCase: RefrescarTokenUseCase;
  let mockPrisma: {
    usuarios: { findUnique: jest.Mock };
    tokens_seguridad: {
      findUnique: jest.Mock;
      updateMany: jest.Mock;
      create: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let mockJwt: {
    sign: jest.Mock;
    signAsync: jest.Mock;
    verify: jest.Mock;
    verifyAsync: jest.Mock;
  };

  const usuarioValido = {
    id: 'user-uuid-1',
    email: 'admin@jyp.com',
    rol: 'ADMIN',
    empleado_id: 'emp-uuid-1',
    activo: true,
    deleted_at: null,
    empleados: {
      nombre: 'Administrador',
      apellido: 'Sistema Central',
      nro_documento: '70000001',
      activo: true,
      deleted_at: null,
      estado_laboral: 'ACTIVO',
    },
  };

  const tokenVigente = (overrides: Record<string, unknown> = {}) => ({
    id: 'rt-jti-1',
    usuario_id: 'user-uuid-1',
    token_hash: hashearRefreshToken('valid-refresh-token'),
    proposito: 'REFRESH_TOKEN',
    expira_en: new Date(Date.now() + 100000),
    usado: false,
    ...overrides,
  });

  beforeEach(async () => {
    mockPrisma = {
      usuarios: {
        findUnique: jest.fn(),
      },
      tokens_seguridad: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn(),
      },
      $transaction: jest.fn((cb: unknown) => {
        if (typeof cb === 'function')
          return (cb as (tx: unknown) => Promise<unknown>)(mockPrisma);
        return Promise.all(cb as Promise<unknown>[]);
      }),
    };

    mockJwt = {
      sign: jest.fn(),
      signAsync: jest.fn(),
      verify: jest.fn(),
      verifyAsync: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RefrescarTokenUseCase,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwt },
      ],
    }).compile();

    useCase = module.get<RefrescarTokenUseCase>(RefrescarTokenUseCase);

    mockJwt.verify.mockReturnValue({ sub: 'user-uuid-1', jti: 'rt-jti-1' });
    mockPrisma.usuarios.findUnique.mockResolvedValue(usuarioValido);
    mockPrisma.tokens_seguridad.findUnique.mockResolvedValue(tokenVigente());
    mockJwt.signAsync
      .mockResolvedValueOnce('new-access-token-15m')
      .mockResolvedValueOnce('new-refresh-token-7d');
  });

  afterEach(() => jest.clearAllMocks());

  describe('Casos de Éxito (Happy Path)', () => {
    it('Debe rotar el Refresh Token encontrándolo por sha256 en una sola consulta O(1)', async () => {
      // Arrange
      // Los mocks del beforeEach representan un refresh vigente y su hash SHA-256 almacenado

      // Act
      const result = await useCase.execute('valid-refresh-token');

      // Assert
      expect(result.accessToken).toBe('new-access-token-15m');
      expect(result.newRefreshToken).toBe('new-refresh-token-7d');

      expect(mockJwt.verify).toHaveBeenCalledWith(
        'valid-refresh-token',
        expect.any(Object)
      );
      expect(mockPrisma.tokens_seguridad.findUnique).toHaveBeenCalledTimes(1);
      expect(mockPrisma.tokens_seguridad.findUnique).toHaveBeenCalledWith({
        where: { id: 'rt-jti-1' },
      });

      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrisma.tokens_seguridad.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'rt-jti-1',
          usado: false,
          expira_en: { gt: expect.any(Date) },
        },
        data: { usado: true },
      });
      expect(mockPrisma.tokens_seguridad.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          usuario_id: 'user-uuid-1',
          proposito: 'REFRESH_TOKEN',
          usado: false,
          // El nuevo refresh se guarda con SHA-256, nunca con un hash Argon2
          token_hash: hashearRefreshToken('new-refresh-token-7d'),
        }),
      });
    });
  });

  describe('Rechazos sin recorrer tokens', () => {
    it('Debe rechazar un refresh sin jti sin consultar tokens_seguridad', async () => {
      // Arrange
      mockJwt.verify.mockReturnValue({ sub: 'user-uuid-1' });

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('token-sin-jti')).rejects.toThrow(
        new UnauthorizedException('Sesión cerrada o token revocado.')
      );
      expect(mockPrisma.usuarios.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.tokens_seguridad.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.tokens_seguridad.updateMany).not.toHaveBeenCalled();
    });

    it('Debe rechazar un refresh cuyo hash sha256 no coincide sin iterar otros tokens', async () => {
      // Arrange
      mockPrisma.tokens_seguridad.findUnique.mockResolvedValue(
        tokenVigente({ token_hash: hashearRefreshToken('otro-refresh-token') })
      );

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('valid-refresh-token')).rejects.toThrow(
        new UnauthorizedException('Sesión cerrada o token revocado.')
      );
      expect(mockPrisma.tokens_seguridad.findUnique).toHaveBeenCalledTimes(1);
      expect(mockPrisma.tokens_seguridad.updateMany).not.toHaveBeenCalled();
    });

    it('Debe rechazar un refresh ya usado sin volver a consumirlo', async () => {
      // Arrange
      mockPrisma.tokens_seguridad.findUnique.mockResolvedValue(
        tokenVigente({ usado: true })
      );

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('valid-refresh-token')).rejects.toThrow(
        new UnauthorizedException('Sesión cerrada o token revocado.')
      );
      expect(mockPrisma.tokens_seguridad.findUnique).toHaveBeenCalledTimes(1);
      expect(mockPrisma.tokens_seguridad.updateMany).not.toHaveBeenCalled();
    });

    it('Debe rechazar un refresh expirado sin iterar tokens', async () => {
      // Arrange
      mockPrisma.tokens_seguridad.findUnique.mockResolvedValue(
        tokenVigente({ expira_en: new Date(Date.now() - 1000) })
      );

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('valid-refresh-token')).rejects.toThrow(
        new UnauthorizedException('Sesión cerrada o token revocado.')
      );
      expect(mockPrisma.tokens_seguridad.findUnique).toHaveBeenCalledTimes(1);
    });

    it('Debe rechazar un token heredado con hash Argon2 sin ejecutar argon2', async () => {
      // Arrange
      mockPrisma.tokens_seguridad.findUnique.mockResolvedValue(
        tokenVigente({
          token_hash:
            '$argon2id$v=19$m=65536,t=3,p=4$hash-heredado$firma-heredada',
        })
      );

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('valid-refresh-token')).rejects.toThrow(
        new UnauthorizedException('Sesión cerrada o token revocado.')
      );
      expect(mockPrisma.tokens_seguridad.findUnique).toHaveBeenCalledTimes(1);
      expect(mockPrisma.tokens_seguridad.updateMany).not.toHaveBeenCalled();
    });

    it('Debe rechazar un refresh cuyo jti no existe en la base de datos', async () => {
      // Arrange
      mockPrisma.tokens_seguridad.findUnique.mockResolvedValue(null);

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('valid-refresh-token')).rejects.toThrow(
        new UnauthorizedException('Sesión cerrada o token revocado.')
      );
      expect(mockPrisma.tokens_seguridad.findUnique).toHaveBeenCalledTimes(1);
    });

    it('Debe rechazar un refresh sin usuario en el payload sin consultar la base de datos', async () => {
      // Arrange
      mockJwt.verify.mockReturnValue({ jti: 'rt-jti-1' });

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('valid-refresh-token')).rejects.toThrow(
        new UnauthorizedException('Refresh token inválido o expirado.')
      );
      expect(mockPrisma.usuarios.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.tokens_seguridad.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('Validaciones de Negocio y Excepciones', () => {
    it('Debe lanzar UnauthorizedException si no se provee un token', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('')).rejects.toThrow(
        new UnauthorizedException('Refresh token no proporcionado.')
      );
    });

    it('Debe lanzar UnauthorizedException si la firma criptográfica es inválida o expiró', async () => {
      // Arrange
      mockJwt.verify.mockImplementation(() => {
        throw new Error('jwt expired');
      });

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('token-manipulado')).rejects.toThrow(
        new UnauthorizedException('Refresh token inválido o expirado.')
      );
    });

    it('Debe lanzar UnauthorizedException si el usuario asociado fue dado de baja', async () => {
      // Arrange
      mockPrisma.usuarios.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        activo: false,
        deleted_at: new Date(),
      });

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(
        useCase.execute('token-valido-usuario-inactivo')
      ).rejects.toThrow(
        new UnauthorizedException('Usuario no encontrado o inactivo.')
      );
    });

    it('Debe lanzar UnauthorizedException si el colaborador fue cesado o despedido', async () => {
      // Arrange
      mockPrisma.usuarios.findUnique.mockResolvedValue({
        ...usuarioValido,
        empleados: { ...usuarioValido.empleados, estado_laboral: 'CESADO' },
      });

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('valid-refresh-token')).rejects.toThrow(
        new UnauthorizedException(
          'El vínculo laboral del colaborador ya no se encuentra activo.'
        )
      );
    });

    it('Debe lanzar UnauthorizedException si otro proceso consumió el token antes de la rotación', async () => {
      // Arrange
      mockPrisma.tokens_seguridad.updateMany.mockResolvedValue({ count: 0 });

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute('valid-refresh-token')).rejects.toThrow(
        new UnauthorizedException('El refresh token ya fue utilizado.')
      );
      expect(mockPrisma.tokens_seguridad.create).not.toHaveBeenCalled();
    });
  });
});
