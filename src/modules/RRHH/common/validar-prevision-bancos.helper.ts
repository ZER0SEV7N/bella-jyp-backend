//src/modules/RRHH/common/validar-prevision-bancos.helper.ts
import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@/common/prisma/prisma.service';

/**
 * Datos financieros mínimos para validar el régimen de pensión, la AFP y los bancos.
 */
export interface DatosPrevisionBancos {
  id_regimen?: string | null;
  id_tipo_afp?: string | null;
  id_banco_sueldo?: string | null;
  id_banco_cts?: string | null;
  cuspp?: string | null;
  tipo_comision?: string | null;
}

/**
 * Entidades resueltas para validar la ficha financiera.
 */
interface EntidadesPrevisionBancos {
  regimen: { id: string; nombre: string; es_afp: boolean } | null;
  tipoAfp: { id: string; id_regimen: string } | null;
  bancoSueldo: { id: string } | null;
  bancoCts: { id: string } | null;
}

/**
 * Carga en paralelo el régimen, la AFP y los bancos solicitados.
 */
async function cargarEntidades(
  prisma: PrismaService,
  dto: DatosPrevisionBancos
): Promise<EntidadesPrevisionBancos> {
  const [regimen, tipoAfp, bancoSueldo, bancoCts] = await Promise.all([
    dto.id_regimen
      ? prisma.regimen_pension.findUnique({ where: { id: dto.id_regimen } })
      : null,
    dto.id_tipo_afp
      ? prisma.tipo_afp.findUnique({ where: { id: dto.id_tipo_afp } })
      : null,
    dto.id_banco_sueldo
      ? prisma.bancos.findUnique({ where: { id: dto.id_banco_sueldo } })
      : null,
    dto.id_banco_cts
      ? prisma.bancos.findUnique({ where: { id: dto.id_banco_cts } })
      : null,
  ]);
  return { regimen, tipoAfp, bancoSueldo, bancoCts };
}

/**
 * Valida que cada entidad solicitada exista.
 */
function validarExistencias(
  dto: DatosPrevisionBancos,
  entidades: EntidadesPrevisionBancos
): void {
  if (!entidades.regimen)
    throw new NotFoundException(
      'El régimen de pensión especificado no existe.'
    );
  if (dto.id_tipo_afp && !entidades.tipoAfp)
    throw new NotFoundException('El tipo de AFP especificado no existe.');
  if (dto.id_banco_sueldo && !entidades.bancoSueldo)
    throw new NotFoundException('El banco para sueldo no existe.');
  if (dto.id_banco_cts && !entidades.bancoCts)
    throw new NotFoundException('El banco para CTS no existe.');
}

/**
 * Valida que el régimen AFP tenga todos sus datos y que la AFP corresponda al régimen.
 */
function validarAfp(
  dto: DatosPrevisionBancos,
  afiliacion: Date | null,
  entidades: EntidadesPrevisionBancos
): void {
  if (!entidades.regimen) return;

  const esAfp = entidades.regimen.es_afp;
  const datosCompletos =
    entidades.tipoAfp && dto.cuspp && dto.tipo_comision && afiliacion;

  if (esAfp && !datosCompletos) {
    //COM-M1: identificar por campo cada dato AFP faltante para que el frontend los marque.
    const errores: Record<string, string[]> = {};
    if (!entidades.tipoAfp) errores.id_tipo_afp = ['Seleccione una AFP.'];
    if (!dto.cuspp) errores.cuspp = ['Ingrese el CUSPP.'];
    if (!dto.tipo_comision)
      errores.tipo_comision = ['Seleccione el tipo de comisión.'];
    if (!afiliacion)
      errores.afp_fecha_filiacion = ['Registre la fecha de afiliación AFP.'];
    throw new BadRequestException({
      title: 'Datos AFP incompletos',
      detail:
        'AFP requiere administradora, CUSPP, comisión y fecha de afiliación en el legajo.',
      errores,
    });
  }

  if (
    entidades.tipoAfp &&
    entidades.tipoAfp.id_regimen !== entidades.regimen.id
  )
    throw new BadRequestException({
      title: 'AFP inválida',
      message: 'La AFP no corresponde al régimen pensionario.',
      detail: 'La AFP no corresponde al régimen pensionario.',
      campo: 'id_tipo_afp',
    });
}

/**
 * Valida el régimen de pensión, la AFP y los bancos de una ficha financiera.
 *
 * @param prisma Cliente de Prisma.
 * @param dto Datos financieros con las referencias a validar.
 * @param afiliacion Fecha de afiliación a la AFP, si existe.
 * @throws NotFoundException si alguna entidad no existe.
 * @throws BadRequestException si la AFP requiere datos adicionales o no corresponde al régimen.
 */
export async function validarPrevisionYBancos(
  prisma: PrismaService,
  dto: DatosPrevisionBancos,
  afiliacion: Date | null
): Promise<void> {
  const entidades = await cargarEntidades(prisma, dto);
  validarExistencias(dto, entidades);
  validarAfp(dto, afiliacion, entidades);
}
