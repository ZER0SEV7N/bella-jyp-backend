//src/modules/RRHH/datoFinanciero/use-case/agregarDatoFinanciero.useCase.ts
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import type { CrearDatoFinancieroDto } from '@jyp/shared-contracts';
import { CryptoUtil } from '@/common/utils/crypto.util';
import { IdentityGenerator } from '@/common/utils/uuid.util';
import { sanitizarTexto } from '@/common/utils/transformacion.util';
import { validarSueldoCargo } from './helper/validacionesDatoFinanciero.helper';

/**
 * Caso de uso para registar los datos financieros de un empleado.
 * Encripta los datos sensibles antes de almacenarlos en la base de datos.
 * Valida la existencia y estado del empleado, banco y régimen de pensión.
 * Retorna el registro creado o lanza excepciones en caso de errores.
 */
@Injectable()
export class AgregarDatoFinancieroUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ejecuta el caso de uso para agregar datos financieros de un empleado (COM-F3).
   * @param dto - Objeto que contiene los datos financieros a registrar.
   * @returns El registro de datos financieros creado.
   * @throws {NotFoundException} Si el empleado, cargo, banco o régimen no existen o no son válidos.
   * @throws {ConflictException} Si el empleado ya cuenta con datos financieros activos.
   * @throws {BadRequestException} Si el sueldo está fuera del rango del cargo o faltan datos de AFP.
   * @throws {InternalServerErrorException} Si ocurre un error al intentar crear el registro.
   */
  async execute(dto: CrearDatoFinancieroDto) {
    //Validar existencia de empleado
    const empleado = await this.prisma.empleados.findUnique({
      where: { id: dto.empleado_id, deleted_at: null },
    });

    if (!empleado)
      throw new NotFoundException({
        title: 'Empleado no encontrado',
        detail: 'El colaborador no existe o ha sido dado de baja.',
      });

    // 2. Validar que no exista dato financiero duplicado
    const datoExistente = await this.prisma.dato_financiero.findFirst({
      where: { empleado_id: dto.empleado_id, deleted_at: null },
    });

    if (datoExistente)
      throw new ConflictException({
        title: 'Dato Financiero Existente',
        detail: 'El empleado ya cuenta con una ficha financiera activa.',
      });

    await this.validarPrevisionYBancos(dto, empleado.afp_fecha_filiacion);

    try {
      // 4. Encriptación simétrica AES-256-GCM para cuentas, CCIs y CUSPP (FIN-F1)
      const cusppEncrypted = CryptoUtil.encryptOptional(sanitizarTexto(dto.cuspp));
      const nroCuentaSueldoEncrypted = CryptoUtil.encryptOptional(
        dto.nro_cuenta_sueldo
      );
      const cciSueldoEncrypted = CryptoUtil.encryptOptional(dto.cci_sueldo);
      const nroCuentaCtsEncrypted = CryptoUtil.encryptOptional(
        dto.nro_cuenta_cts
      );
      const cciCtsEncrypted = CryptoUtil.encryptOptional(dto.cci_cts);
      await validarSueldoCargo(
        this.prisma,
        empleado.cargo_id,
        dto.sueldo_basico
      );
      const nuevoDatoFinanciero = await this.prisma.dato_financiero.create({
        data: {
          id: IdentityGenerator.generateId(),
          empleado_id: dto.empleado_id,
          id_regimen: dto.id_regimen,
          id_tipo_afp: dto.id_tipo_afp ?? null,
          sueldo_basico: dto.sueldo_basico,
          cuspp: cusppEncrypted,
          tipo_comision: sanitizarTexto(dto.tipo_comision),

          // Sueldo
          id_banco_sueldo: dto.id_banco_sueldo ?? null,
          tipo_cuenta_sueldo: dto.tipo_cuenta_sueldo,
          nro_cuenta_sueldo: nroCuentaSueldoEncrypted,
          cci_sueldo: cciSueldoEncrypted,

          // CTS
          id_banco_cts: dto.id_banco_cts ?? null,
          tipo_cuenta_cts: dto.tipo_cuenta_cts,
          nro_cuenta_cts: nroCuentaCtsEncrypted,
          cci_cts: cciCtsEncrypted,

          // Régimen de Salud / EPS
          regimen_salud: dto.regimen_salud,
          eps_nombre: sanitizarTexto(dto.eps_nombre),
          eps_plan: sanitizarTexto(dto.eps_plan),
          eps_costo_adicional: dto.eps_costo_adicional ?? 0,

          // SCTR Salud / Pensión
          sctr_salud: dto.sctr_salud ?? false,
          sctr_salud_condicion: dto.sctr_salud_condicion ?? null,
          sctr_salud_entidad: sanitizarTexto(dto.sctr_salud_entidad),
          sctr_salud_tasa: dto.sctr_salud_tasa ?? 0,
          sctr_pension: dto.sctr_pension ?? false,
          sctr_pension_condicion: dto.sctr_pension_condicion ?? null,
          sctr_pension_entidad: sanitizarTexto(dto.sctr_pension_entidad),
          sctr_pension_tasa: dto.sctr_pension_tasa ?? 0,
        },
      });

      return {
        id: nuevoDatoFinanciero.id,
        empleado_id: nuevoDatoFinanciero.empleado_id,
        mensaje: 'Datos financieros del colaborador registrados exitosamente.',
      };
    } catch (error) {
      if (error instanceof HttpException) throw error;

      throw new InternalServerErrorException({
        title: 'Error al Registrar Datos Financieros',
        detail:
          error instanceof Error
            ? error.message
            : 'Fallo interno al registrar la información financiera.',
      });
    }
  }

  /**
   * Metodo asincronico privado para validar la existencia de entidades foráneas de previsión y bancarias.
   * @param dto Objeto que contiene los datos financieros a registrar.
   * @param afiliacion Fecha de afiliación del empleado a la AFP, puede ser null si no aplica.
   * @throws NotFoundException si alguna de las entidades no existe en la base de datos.
   * @throws BadRequestException si la AFP requiere información adicional que no se ha proporcionado.
   */
  private async validarPrevisionYBancos(
    dto: CrearDatoFinancieroDto,
    afiliacion: Date | null
  ): Promise<void> {
    //Validar existencia de régimen, AFP y bancos de forma concurrente
    const [regimen, tipoAfp, bancoSueldo, bancoCts] = await Promise.all([
      //Validar régimen de pensión
      this.prisma.regimen_pension.findUnique({ where: { id: dto.id_regimen } }),
      //Validar tipo de AFP solo si se proporciona
      dto.id_tipo_afp
        ? this.prisma.tipo_afp.findUnique({ where: { id: dto.id_tipo_afp } })
        : null,
      dto.id_banco_sueldo
        ? this.prisma.bancos.findUnique({ where: { id: dto.id_banco_sueldo } })
        : null,
      dto.id_banco_cts
        ? this.prisma.bancos.findUnique({ where: { id: dto.id_banco_cts } })
        : null,
    ]);

    //Validar resultados de las consultas y lanzar excepciones si alguna entidad no existe
    if (!regimen)
      throw new NotFoundException(
        'El régimen de pensión especificado no existe.'
      );
    if (dto.id_tipo_afp && !tipoAfp)
      throw new NotFoundException('El tipo de AFP especificado no existe.');
    if (dto.id_banco_sueldo && !bancoSueldo)
      throw new NotFoundException('El banco para sueldo no existe.');
    if (dto.id_banco_cts && !bancoCts)
      throw new NotFoundException('El banco para CTS no existe.');

    //Validar que si el régimen es AFP, se proporcionen todos los datos requeridos
    const esAfp = /AFP|SPP/i.test(regimen.nombre);
    if (esAfp && (!tipoAfp || !dto.cuspp || !dto.tipo_comision || !afiliacion))
      throw new BadRequestException(
        'AFP requiere administradora, CUSPP, comisión y fecha de afiliación en el legajo.'
      );

    //Validar que la AFP proporcionada corresponda al régimen de pensión seleccionado
    if (tipoAfp && tipoAfp.id_regimen !== regimen.id)
      throw new BadRequestException(
        'La AFP no corresponde al régimen pensionario.'
      );
  }
}
