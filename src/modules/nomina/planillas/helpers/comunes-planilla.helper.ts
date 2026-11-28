//src/modules/nomina/planillas/helpers/comunes-planilla.helper.ts
import { ServerTime } from '@/common/utils/server-time';
import { mapearDescansosCalendario } from '@/modules/asistencia/helpers/asistencia-contexto.helper';
import type { ContextoAsistencia } from '@/modules/asistencia/domain/asistencia.types';
import { Prisma } from '@prisma/client';
import { cargarParametrosPlanilla } from './parametros-planilla.helper';

/** Fila de comisión AFP tal como la devuelve el delegate de Prisma. */
export type ComisionAfp = Awaited<
  ReturnType<Prisma.TransactionClient['comisiones_afp']['findMany']>
>[number];

/** Datos del período que son idénticos para todos los colaboradores del lote. */
export type ComunesPlanilla = {
  parametros: Awaited<ReturnType<typeof cargarParametrosPlanilla>>['parametros'];
  valores: Awaited<ReturnType<typeof cargarParametrosPlanilla>>['valores'];
  comisiones: ComisionAfp[];
  descansos: ContextoAsistencia['descansos'];
};

/**
 * Carga una sola vez por lote los parámetros legales, las comisiones AFP y el calendario
 * del período. El uso individual de `prepararPlanilla` sigue cargando sus propios datos.
 *
 * @param cliente - Cliente Prisma (transaccional o el servicio principal).
 * @param periodo - Período en formato 'YYYY-MM'.
 */
export async function cargarComunesPlanilla(
  cliente: Prisma.TransactionClient,
  periodo: string
): Promise<ComunesPlanilla> {
  const { year, month } = ServerTime.validarPeriodo(periodo);
  const referencia = new Date(Date.UTC(year, month, 0));
  const { parametros, valores } = await cargarParametrosPlanilla(
    cliente,
    referencia,
    periodo
  );

  const [comisiones, calendario] = await Promise.all([
    cliente.comisiones_afp.findMany({ orderBy: { id: 'asc' } }),
    cliente.asistencia_calendario.findMany({
      where: {
        activo: true,
        fecha: {
          gte: ServerTime.desdeFechaSimple(`${periodo}-01`),
          lte: new Date(Date.UTC(year, month, 0)),
        },
      },
      orderBy: { fecha: 'asc' },
    }),
  ]);

  return {
    parametros,
    valores,
    comisiones,
    descansos: mapearDescansosCalendario(calendario),
  };
}
