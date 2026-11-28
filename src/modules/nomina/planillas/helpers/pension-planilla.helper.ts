//src/modules/nomina/planillas/helpers/pension-planilla.helper.ts
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ComisionAfp } from './comunes-planilla.helper';
import type { cargarFuentesPlanilla } from './fuentes-planilla.helper';

/**
 * Funcion Asincronica para cargar la información de pensión de un empleado en la planilla.
 * Verifica las pensiones y comisiones vigentes según el régimen previsional del empleado.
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
    
    //Cargar las comisiones vigentes según el régimen previsional y la fecha de referencia.
    //Con el caché del lote se aplica el mismo filtro en memoria para evitar una consulta por colaborador.
    const comisiones = esOnp ? [] : comisionesPrevias
        ? comisionesPrevias
            .filter((c) => c.afp_id === financiero.id_tipo_afp &&
                c.periodo_inicio <= referencia &&
                (!c.periodo_final || c.periodo_final >= referencia))
            .sort((a, b) => a.id.localeCompare(b.id))
        : await tx.comisiones_afp.findMany({
            where: {
                afp_id: financiero.id_tipo_afp,
                periodo_inicio: { lte: referencia },
                OR: [{ periodo_final: null }, { periodo_final: { gte: referencia } }]
            },
            orderBy: { id: 'asc' }
        });

    //Verificar que exista una sola comisión vigente para el régimen AFP/SPP
    if (!esOnp && (!financiero.id_tipo_afp || comisiones.length !== 1))
        throw new ConflictException('Se requiere una sola comisión AFP vigente para el período.');

    //Retornar la información de pensión, si es ONP y las comisiones vigentes
    return { pension, esOnp, comisiones };
}
