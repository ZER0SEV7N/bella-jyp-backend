//src/common/errors/errores-negocio.ts
import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Catálogo único de errores de negocio que hoy llegan como texto plano desde PostgreSQL
 * (triggers que lanzan `RAISE EXCEPTION ... ERRCODE 23514`) o desde reglas de dominio.
 *
 * Motivo (PLA-F7 / ASI-F6): sin esta traducción, un rechazo legítimo de la base de datos
 * se convertía en un `500 Internal Server Error`, ocultando la causa real al usuario.
 *
 * Regla de mantenimiento: cada marca debe ser un fragmento estable y sin tildes del mensaje
 * original. Si un trigger cambia su texto, se actualiza la marca en este archivo y su prueba.
 */
export interface ReglaErrorNegocio {
  /**
   * Fragmento (expresión regular) que identifica el error dentro del mensaje original.
   */
  readonly marca: RegExp;
  /**
   * Código HTTP con el que debe responder la API.
   */
  readonly status: number;
  /**
   * Código estable de negocio para el cliente (PLA-M3 / PLA-F11 / PLA-F8).
   */
  readonly codigo: string;
  /**
   * Título corto que verá el cliente.
   */
  readonly title: string;
  /**
   * Explicación accionable para el usuario.
   */
  readonly detail: string;
}

/**
 * Orden de evaluación: las reglas más específicas van primero para que un mensaje
 * que contenga varias marcas se traduzca con la intención más precisa.
 */
export const REGLAS_ERROR_NEGOCIO: readonly ReglaErrorNegocio[] = [
  {
    marca: /PLANILLA_SIN_VALIDADOR_ACTIVO/,
    status: HttpStatus.CONFLICT,
    codigo: 'VALIDADOR_INACTIVO',
    title: 'Validación sin contador activo',
    detail:
      'La planilla fue validada por un usuario que ya no es un contador activo. Vuelva a validarla con un contador activo.',
  },
  {
    marca: /PLANILLA_SIN_SNAPSHOT/,
    status: HttpStatus.CONFLICT,
    codigo: 'SNAPSHOT_FALTANTE',
    title: 'Planilla sin instantánea',
    detail:
      'La planilla no conserva la instantánea del cálculo. Vuelva a validarla antes de declararla.',
  },
  {
    marca: /PLANILLA_ASISTENCIA_MODIFICADA/,
    status: HttpStatus.CONFLICT,
    codigo: 'ASISTENCIA_MODIFICADA',
    title: 'Asistencia modificada',
    detail:
      'La asistencia aprobada del período cambió. Vuelva a generar y validar la planilla.',
  },
  {
    marca: /PLANILLA_SIN_DECLARANTE_ACTIVO/,
    status: HttpStatus.CONFLICT,
    codigo: 'DECLARANTE_INACTIVO',
    title: 'Declaración no autorizada',
    detail: 'La declaración requiere un contador activo.',
  },
  {
    marca: /PLANILLA_BLOQUEADA/,
    status: HttpStatus.CONFLICT,
    codigo: 'PLANILLA_BLOQUEADA',
    title: 'Planilla no modificable',
    detail:
      'La planilla del período ya está cerrada; no se pueden modificar sus datos, novedades ni desembolsos.',
  },
  {
    marca: /ASISTENCIA_BLOQUEADA/,
    status: HttpStatus.CONFLICT,
    codigo: 'ASISTENCIA_BLOQUEADA',
    title: 'Asistencia no modificable',
    detail:
      'La asistencia del período está aprobada o su planilla está cerrada. Registre una decisión o reabra la incidencia.',
  },
  {
    marca: /novedad ya est\S* resuelta/i,
    status: HttpStatus.CONFLICT,
    codigo: 'NOVEDAD_YA_RESUELTA',
    title: 'Novedad ya resuelta',
    detail:
      'La novedad ya fue aprobada, rechazada o anulada; consulte su historial.',
  },
  {
    marca: /novedad original se conserva/i,
    status: HttpStatus.CONFLICT,
    codigo: 'NOVEDAD_INMUTABLE',
    title: 'Novedad inmutable',
    detail:
      'La novedad original se conserva. Anule y registre una nueva si debe corregirla.',
  },
  {
    marca: /novedad corresponde a un contador activo/i,
    status: HttpStatus.FORBIDDEN,
    codigo: 'NOVEDAD_NO_AUTORIZADA',
    title: 'Resolución no autorizada',
    detail: 'Solo un contador activo puede resolver novedades de planilla.',
  },
  {
    marca: /desembolso debe corresponder al monto y colaborador/i,
    status: HttpStatus.CONFLICT,
    codigo: 'DESEMBOLSO_INCONSISTENTE',
    title: 'Desembolso inconsistente',
    detail:
      'El desembolso debe coincidir con el monto y el colaborador de un adelanto aprobado.',
  },
  {
    marca: /vigencias del par\S*metro/i,
    status: HttpStatus.CONFLICT,
    codigo: 'VIGENCIA_PARAMETRO',
    title: 'Vigencia superpuesta',
    detail:
      'Las vigencias del parámetro legal se superponen. Ajuste el rango de fechas.',
  },
  {
    marca: /vigencias AFP se superponen/i,
    status: HttpStatus.CONFLICT,
    codigo: 'VIGENCIA_AFP',
    title: 'Vigencia AFP superpuesta',
    detail:
      'Las vigencias de la comisión AFP se superponen. Ajuste el rango de fechas.',
  },
  {
    marca: /metro negativo o fechas invertidas/i,
    status: HttpStatus.BAD_REQUEST,
    codigo: 'PARAMETRO_INVALIDO',
    title: 'Parámetro legal inválido',
    detail:
      'El parámetro legal no admite valores negativos ni fechas invertidas.',
  },
  {
    marca: /Tasa, tope o vigencia AFP/i,
    status: HttpStatus.BAD_REQUEST,
    codigo: 'COMISION_AFP_INVALIDA',
    title: 'Comisión AFP inválida',
    detail: 'La tasa, el tope o la vigencia de la comisión AFP no son válidos.',
  },
  {
    marca: /solicitud de asistencia aprobada requiere ambas fechas/i,
    status: HttpStatus.BAD_REQUEST,
    codigo: 'SOLICITUD_FECHAS_INCOMPLETAS',
    title: 'Rango de fechas incompleto',
    detail:
      'Una solicitud de asistencia aprobada requiere fecha de inicio y de fin.',
  },
  {
    marca: /intervalo excede el alcance de un a\S*o/i,
    status: HttpStatus.BAD_REQUEST,
    codigo: 'SOLICITUD_RANGO_EXCESIVO',
    title: 'Rango de fechas excesivo',
    detail: 'El intervalo solicitado no puede superar un año.',
  },
];

/**
 * Devuelve el mensaje de un error desconocido sin asumir su forma.
 * Se usa para inspeccionar el texto crudo que devuelve Prisma o PostgreSQL.
 * @param error - Error capturado por el filtro global.
 * @returns Texto del error o cadena vacía si no se puede obtener.
 */
export function mensajeDeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return '';
}

/**
 * Traduce un mensaje técnico a una excepción HTTP de negocio.
 * @param mensaje - Texto original del error (por ejemplo, el de un trigger de PostgreSQL).
 * @returns La excepción HTTP equivalente o `null` si el mensaje no es un error de negocio conocido.
 */
export function traducirErrorNegocio(mensaje: string): HttpException | null {
  if (!mensaje) return null;

  const regla = REGLAS_ERROR_NEGOCIO.find(({ marca }) => marca.test(mensaje));
  if (!regla) return null;

  //Se responde con el cuerpo RFC 7807 completo para que el filtro global no tenga que reinterpretarlo.
  return new HttpException(
    {
      type: `https://api.jyp.com/errors/${regla.status}`,
      title: regla.title,
      status: regla.status,
      detail: regla.detail,
      codigo: regla.codigo,
    },
    regla.status
  );
}
