//src/modules/core/auth/use-cases/refrescarToken.useCase.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'node:crypto';
import { PrismaService } from '@/common/prisma/prisma.service';
import { coincideHashRefreshToken, construirPayloadJwt, hashearRefreshToken, obtenerSecretoJwt } from '../helpers/auth-token.helper';
import { IdentityGenerator } from '@/common/utils/uuid.util';

/**
 * Interfaz que define la estructura del resultado devuelto por el caso de uso RefrescarTokenUseCase.
 * Contiene el nuevo Access Token y el nuevo Refresh Token generados tras la rotación de tokens.
 * Se utiliza para garantizar que la respuesta del caso de uso tenga un formato consistente y tipado.
 */
export interface ResultadoRefrescarToken {
  accessToken: string;
  newRefreshToken: string;
}

/**
 * Caso de uso que maneja la lógica de refresco de tokens de autenticación.
 * Este caso de uso realiza las siguientes operaciones:
 * 1. Verifica la validez del Refresh Token proporcionado.
 * 2. Valida la existencia y vigencia del usuario asociado al token.
 * 3. Verifica que el Refresh Token no haya sido revocado o usado previamente.
 * 4. Emite un nuevo Access Token y un nuevo Refresh Token.
 */
@Injectable()
export class RefrescarTokenUseCase {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService
  ) {}

  /**
   * Metodo principal que ejecuta la lógica de refresco de tokens.
   * @param refreshToken El Refresh Token proporcionado por el cliente para obtener nuevos tokens.
   * @throws UnauthorizedException si el Refresh Token es inválido, expirado, revocado o si el usuario no es válido.
   * @returns Un objeto que contiene el nuevo Access Token y el nuevo Refresh Token.
   */
  async execute(refreshToken: string): Promise<ResultadoRefrescarToken> {
    if (!refreshToken) throw new UnauthorizedException('Refresh token no proporcionado.');

    let payload: any; //Variable para almacenar el payload decodificado del Refresh Token
    try {
      //Decodificar y verificar el Refresh Token usando la clave secreta correspondiente
      payload = this.jwtService.verify(refreshToken, {
        secret: obtenerSecretoJwt('REFRESH'),
      });
    } catch {
      throw new UnauthorizedException('Refresh token inválido o expirado.');
    }

    // AUTH-F3: sin `jti` no existe búsqueda directa posible; se rechaza antes de consultar la base
    if (!payload.jti) throw new UnauthorizedException('Sesión cerrada o token revocado.');

    //Validar que el usuario asociado al token exista y esté activo
    const userId = payload.sub || payload.id;
    if (!userId) throw new UnauthorizedException('Refresh token inválido o expirado.');

    //Buscar el usuario en la base de datos usando Prisma
    const user = await this.prisma.usuarios.findUnique({
      where: { id: userId },
      include: {
        empleados: {
          select: {
            nombre: true,
            apellido: true,
            nro_documento: true,
            activo: true,
            deleted_at: true,
            estado_laboral: true,
          },
        },
      },
    });

    // Validar que el usuario exista y esté activo
    if (!user?.activo || user.deleted_at !== null) {
      throw new UnauthorizedException('Usuario no encontrado o inactivo.');
    }

    // BUG-3: Bloquear refresco si el colaborador fue cesado o despedido
    if (
      user.empleados &&
      (user.empleados.activo === false ||
        user.empleados.deleted_at !== null ||
        ['CESADO', 'DESPEDIDO'].includes(user.empleados.estado_laboral ?? ''))
    ) {
      throw new UnauthorizedException('El vínculo laboral del colaborador ya no se encuentra activo.');
    }
    
    // Localizar el Refresh Token activo en la base de datos para verificar que no haya sido revocado o usado
    const tokenActivo = await this.localizarTokenActivo(user.id, payload.jti, refreshToken);
    if (!tokenActivo) 
      throw new UnauthorizedException('Sesión cerrada o token revocado.');
    

    // Construir el nuevo payload para los tokens JWT
    const nuevoPayload = construirPayloadJwt(user);
    const nuevoAccessJti = IdentityGenerator.generateId() || crypto.randomUUID();
    const nuevoRefreshJti = IdentityGenerator.generateId() || crypto.randomUUID();

    // Generar nuevos tokens JWT (Access y Refresh) de forma concurrente para optimizar el tiempo de respuesta
    const [newAccessToken, newRefreshToken] = await Promise.all([
      this.jwtService.signAsync(nuevoPayload, {
        jwtid: nuevoAccessJti,
        secret: obtenerSecretoJwt('ACCESS'),
        expiresIn: '15m',
      }),

      // Generar el nuevo Refresh Token con un tiempo de expiración de 7 días
      this.jwtService.signAsync(nuevoPayload, {
        jwtid: nuevoRefreshJti,
        secret: obtenerSecretoJwt('REFRESH'),
        expiresIn: '7d',
      }),
    ]);

    // Hashear el nuevo Refresh Token con SHA-256 antes de almacenarlo para localizarlo en O(1) (AUTH-F3)
    const hashedRT = hashearRefreshToken(newRefreshToken);

    // Iniciar una transacción para marcar el Refresh Token anterior como usado y almacenar el nuevo Refresh Token en la base de datos
    await this.prisma.$transaction(async (tx) => {
      const consumido = await tx.tokens_seguridad.updateMany({
        where: { id: tokenActivo.id, usado: false, expira_en: { gt: new Date() } },
        data: { usado: true },
      });

      // Validar que exactamente un token haya sido marcado como usado; si no, lanzar una excepción
      if (consumido.count !== 1) 
        throw new UnauthorizedException('El refresh token ya fue utilizado.');
      
      // Almacenar el nuevo Refresh Token en la base de datos con su hash y metadatos asociados
      await tx.tokens_seguridad.create({
        data: {
          id: nuevoRefreshJti,
          usuario_id: user.id,
          token_hash: hashedRT,
          proposito: 'REFRESH_TOKEN',
          expira_en: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          usado: false,
        },
      });
    });

    return {
      accessToken: newAccessToken,
      newRefreshToken,
    };
  }

  /**
   * Metodo privado que localiza un Refresh Token activo en la base de datos (AUTH-F3).
   * Busca una sola fila por el `jti` (clave primaria indexada) y compara su hash SHA-256
   * en tiempo constante. Si no hay `jti`, el token no existe o su hash no coincide,
   * se rechaza sin recorrer los demás tokens del usuario.
   * @param usuarioId El ID del usuario asociado al token.
   * @param jti El JWT ID del Refresh Token, si está disponible.
   * @param refreshToken El Refresh Token proporcionado por el cliente.
   * @returns El token activo encontrado o undefined si no se encuentra ninguno válido.
   */
  private async localizarTokenActivo( usuarioId: string, jti: string, refreshToken: string ): Promise<{ id: string; token_hash: string } | undefined> {
    // Búsqueda O(1) por la clave primaria; el hash SHA-256 descarta tokens ajenos o manipulados
    const directo = await this.prisma.tokens_seguridad.findUnique({ where: { id: jti } });

    if (
      !directo ||
      directo.usuario_id !== usuarioId ||
      directo.proposito !== 'REFRESH_TOKEN' ||
      directo.usado ||
      directo.expira_en <= new Date()
    )
      return undefined;

    return coincideHashRefreshToken(directo.token_hash, refreshToken) ? directo : undefined;
  }
}
