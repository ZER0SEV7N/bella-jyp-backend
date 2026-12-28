//src/modules/RRHH/organizacion/use-cases/empleado/helper/validacionesEmpleado.ts
import { NotFoundException, BadRequestException, HttpException } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ReniecAdapter } from '../../../services/reniec.adapter';
import { verificarAreaActiva, verificarCargoActivo, verificarCargoArea, verificarJornadaActiva } from '@/modules/RRHH/common/verificacciones-rrhh.helper';

/**
 * Interfaz que define los IDs de las referencias de un empleado.
 * Esta interfaz se utiliza para validar las entidades relacionadas con un empleado,
 * como área, cargo, tipo de documento, estado del empleado y jornada laboral.
 */
export interface ReferenciasEmpleadoIds {
  area_id?: string;
  cargo_id?: string;
  documento_id?: string;
  estado_empleado_id?: string;
  jornada_id?: string | null;
}

/**
 * Valida que las entidades relacionadas con un empleado existan y estén activas en la base de datos.
 * @param prisma - Instancia del servicio Prisma para acceder a la base de datos.
 * @param ids - Objeto que contiene los IDs de las entidades a validar.
 * @param idsActuales - Objeto que contiene los IDs actuales de las entidades del empleado (opcional).
 * @throws NotFoundException si alguna de las entidades no existe o está inactiva.
 */
export async function validarEntidadesEmpleado(
  prisma: PrismaService,
  ids: ReferenciasEmpleadoIds,
  idsActuales?: { area_id?: string; cargo_id?: string; jornada_id?: string | null }
): Promise<void> {
  //Validaciones de área, cargo y jornada laboral utilizando funciones auxiliares.
  const promesas: Promise<any>[] = [
    verificarAreaActiva(prisma, ids.area_id, idsActuales?.area_id),
    verificarCargoActivo(prisma, ids.cargo_id, idsActuales?.cargo_id),
    verificarJornadaActiva(prisma, ids.jornada_id, idsActuales?.jornada_id),
  ];

  //EMP-F6: si la edición envía solo cargo o solo área, se completa el otro valor con el actual en BD.
  if (ids.area_id !== undefined || ids.cargo_id !== undefined) {
    const areaEfectiva = ids.area_id ?? idsActuales?.area_id;
    const cargoEfectivo = ids.cargo_id ?? idsActuales?.cargo_id;
    promesas.push(verificarCargoArea(prisma, cargoEfectivo, areaEfectiva));
  }

  //Validación de tipo de documento y estado del empleado directamente con consultas a la base de datos.
  if (ids.documento_id)
    promesas.push(
      prisma.tipo_documento.findUnique({ where: { id: ids.documento_id } }).then((tipoDoc) => {
        if (!tipoDoc)
          throw new NotFoundException({ title: 'Tipo de Documento Inválido', detail: 'El tipo de documento especificado no existe.' });
      })
    );

  //Ejecutar todas las promesas de validación en paralelo y esperar a que todas se completen.
  await Promise.all(promesas);
}

/**
 * Valida que un número de documento sea único en la base de datos, excluyendo un empleado específico si se proporciona su ID.
 * @param prisma - Instancia del servicio Prisma para acceder a la base de datos.
 * @param nroDocumento - Número de documento a validar.
 * @param empleadoIdExcluir - ID del empleado a excluir de la validación (opcional).
 * @throws BadRequestException si el número de documento ya está registrado para otro empleado.
 */
export async function encontrarIdentidad(
  reniecAdapter: ReniecAdapter,
  nroDocumento: string,
  nombre?: string | null,
  apellido?: string | null
): Promise<{ nombre: string | null; apellido: string | null }> {
  //Limpiar los valores de nombre y apellido, eliminando espacios en blanco y asignando null si están vacíos.
  const nombreLimpio = nombre?.trim() || null;
  const apellidoLimpio = apellido?.trim() || null;
  const documentoLimpio = nroDocumento?.trim() ?? '';

  //Solo se consulta RENIEC con un DNI de exactamente 8 dígitos numéricos. Si ya hay nombre y
  //apellido, o el documento no cumple el formato, se devuelve lo proporcionado sin llamar al proveedor.
  if ((nombreLimpio && apellidoLimpio) || !/^\d{8}$/.test(documentoLimpio)) return { nombre: nombreLimpio, apellido: apellidoLimpio };

  //Si no se proporcionan nombre y apellido, se consulta a RENIEC para obtener la información del ciudadano.
  try {
    const ciudadano = await reniecAdapter.consultarDni(documentoLimpio);
    return {
      nombre: ciudadano.nombre,
      apellido: `${ciudadano.apellido_paterno} ${ciudadano.apellido_materno}`.trim(),
    };
  } catch (error) {
    //Los errores del adaptador (404, 503, 504) ya explican qué pasó; no se ocultan como un 400 genérico.
    if (error instanceof HttpException) throw error;
    throw new BadRequestException({
      title: 'Fallo de Verificación de Identidad',
      detail: 'No se pudo auto-completar los datos mediante RENIEC. Por favor, ingrese el nombre y apellido manualmente.',
    });
  }
}
