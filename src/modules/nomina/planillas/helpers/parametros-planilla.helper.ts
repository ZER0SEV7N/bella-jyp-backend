//src/modules/nomina/planillas/helpers/parametros-planilla.helper.ts
import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { EntradaPlanilla } from '../domain/planilla.types';
import { seleccionarVigenciaLegal } from '../../domain/vigencia-legal';

const CODIGOS = ['RMV', 'UIT', 'ESSALUD_PCT', 'ONP_PCT', 'VIDA_LEY_PCT'] as const; //Los códigos de parámetros legales que deben tener una sola vigencia para un periodo determinado.

type ParametroLegal = Awaited<
  ReturnType<Prisma.TransactionClient['parametro_legal']['findMany']>
>[number];

/**
 * Función asíncrona para cargar los parámetros legales de la planilla de un período.
 * Verifica que exista una sola vigencia activa de cada parámetro para la fecha de referencia.
 * Si todavía no se publicaron los valores del nuevo ejercicio, reutiliza de forma controlada
 * el último valor conocido con inicio no posterior a la referencia para evitar que la planilla
 * de enero falle el primer día del año.
 * @param tx - Cliente de transacción de Prisma.
 * @param referencia - Fecha de referencia para determinar la vigencia de los parámetros legales.
 * @param periodo - Periodo en formato 'YYYY-MM' para el cual se están cargando los parámetros legales.
 * @returns - Un objeto que contiene los parámetros legales y sus valores correspondientes para el periodo.
 */
export async function cargarParametrosPlanilla(
  tx: Prisma.TransactionClient,
  referencia: Date,
  periodo: string
) {
  //Traer todas las vigencias iniciadas hasta la referencia para poder aplicar el respaldo controlado.
  const registros = await tx.parametro_legal.findMany({
    where: {
      codigo: { in: [...CODIGOS] },
      vigente_desde: { lte: referencia },
    },
    orderBy: [{ codigo: 'asc' }, { vigente_desde: 'desc' }],
  });

  const parametros: ParametroLegal[] = [];
  for (const codigo of CODIGOS) {
    const delCodigo = registros.filter((p) => p.codigo === codigo);
    const seleccion = seleccionarVigenciaLegal(
      delCodigo,
      (p) => p.vigente_desde,
      (p) => p.vigente_hasta,
      referencia
    );
    if (seleccion.superpuestas || !seleccion.seleccionado)
      throw new ConflictException(
        `Debe existir una sola vigencia de ${codigo} para ${periodo}.`
      );
    parametros.push(seleccion.seleccionado);
  }

  const valores = Object.fromEntries(
    parametros.map((p) => [p.codigo, p.valor.toString()])
  ) as EntradaPlanilla['parametros'];

  return { parametros, valores };
}
