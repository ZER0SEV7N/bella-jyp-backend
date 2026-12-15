//src/modules/nomina/planillas/helpers/pension-planilla.helper.ts
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ComisionAfp } from './comunes-planilla.helper';
import type { cargarFuentesPlanilla } from './fuentes-planilla.helper';
import { seleccionarVigenciaLegal } from '../../domain/vigencia-legal';

/**
 * Función asíncrona para cargar la información de pensión de un empleado en la planilla.
 * Verifica las pensiones y comisiones vigentes según el régimen previsional del empleado.
 * Si no hay comisión publicada para el nuevo período, aplica el último período vigente conocido
 * como respaldo controlado para no bloquear la planilla del nuevo ejercicio.
 * @param tx - Cliente de transacción de Prisma.
 * @param financiero - Información financiera del empleado obtenida de cargarFuentesPlanilla.
 * @param referencia - Fecha de referencia para determinar la vigencia de las comisiones.
 * @param comisionesPrevias - Comisiones precargadas por lote; si se omiten se consultan en la BD.
 * @returns - Un objeto que contiene el tipo de pensión, si es ONP y las comisiones vigentes.
 */
export async function cargarPensionPlanilla(
  tx: Prisma.TransactionClient,
  financiero: Awaited<ReturnType<typeof cargarFuentesPlanilla>>['financiero'],
  referencia: Date,
  comisionesPrevias?: ComisionAfp[]
) {
  //Obtener el régimen previsional del empleado y verificar su validez
  const pension = financiero.regimen_pension.nombre.trim().toUpperCase();

  //Verificar si el régimen previsional es ONP o AFP/SPP y cargar las comisiones correspondientes
  const esOnp = pension === 'ONP';
  if (!esOnp && !['AFP', 'SPP', 'SPP / AFP'].includes(pension))
    throw new BadRequestException('El régimen previsional no está soportado.');
  if (!esOnp && !financiero.id_tipo_afp)
    throw new ConflictException('Se requiere una sola comisión AFP vigente para el período.');

  //Cargar las comisiones iniciadas hasta la referencia; el lote reutiliza su caché en memoria.
  const candidatas = esOnp
    ? []
    : comisionesPrevias
      ? comisionesPrevias.filter((c) => c.afp_id === financiero.id_tipo_afp)
      : await tx.comisiones_afp.findMany({
          where: {
            afp_id: financiero.id_tipo_afp,
            periodo_inicio: { lte: referencia },
          },
          orderBy: [{ periodo_inicio: 'desc' }, { id: 'desc' }],
        });

  const seleccion = seleccionarVigenciaLegal(
    candidatas,
    (c) => c.periodo_inicio,
    (c) => c.periodo_final,
    referencia
  );

  //Verificar que exista una sola comisión vigente para el régimen AFP/SPP
  if (!esOnp && (seleccion.superpuestas || !seleccion.seleccionado))
    throw new ConflictException('Se requiere una sola comisión AFP vigente para el período.');

  //Retornar la información de pensión, si es ONP y las comisiones vigentes
  return {
    pension,
    esOnp,
    comisiones: seleccion.seleccionado ? [seleccion.seleccionado] : [],
  };
}
