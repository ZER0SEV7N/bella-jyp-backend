//src/modules/nomina/planillas/use-case/obtenerPlanilla.useCase.ts
import { PrismaService } from '@/common/prisma/prisma.service';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { historial_planillas } from '@prisma/client';
import type { ColaboradorPlanillaDto } from '@jyp/shared-contracts';
import { construirColaboradorPlanilla } from '../../helpers/colaborador-planilla.helper';

type PlanillaDetallePublico = Omit<
    historial_planillas,
    'snapshot_calculo' | 'fuente_hash'
> & { colaborador: ColaboradorPlanillaDto };

/**
 * Caso de uso para obtener el detalle de una planilla de un colaborador (PLA-M2).
 * Valida que la planilla exista, construye el objeto explícito `colaborador` y omite
 * los campos internos `snapshot_calculo`, `fuente_hash` y la relación de empleado.
 * El modo interno (`incluirInternos = true`) se reserva para la generación de boletas.
 * @requires - PrismaService para acceder a la base de datos y consultar la planilla.
 */
@Injectable()
export class ObtenerPlanillaUseCase {
    constructor(private readonly prisma: PrismaService) {}

    /**
     * Ejecuta el caso de uso para obtener el detalle público de una planilla.
     * @param id - Identificador de la planilla a obtener.
     * @returns - Promesa con el detalle de la planilla y el objeto `colaborador` explícito.
     * @throws NotFoundException si la planilla no existe o fue eliminada.
     */
    async execute(id: string, incluirInternos?: false): Promise<PlanillaDetallePublico>;
    /**
     * Obtiene el registro completo de la planilla para consumidores internos (boleta PDF).
     * @param id - Identificador de la planilla a obtener.
     * @param incluirInternos - Debe ser true para conservar snapshot_calculo y fuente_hash.
     * @returns - Promesa con la fila completa de historial_planillas.
     * @throws NotFoundException si la planilla no existe o fue eliminada.
     */
    async execute(id: string, incluirInternos: true): Promise<historial_planillas>;
    async execute(
        id: string,
        incluirInternos?: boolean
    ): Promise<PlanillaDetallePublico | historial_planillas>;
    async execute(
        id: string,
        incluirInternos = false
    ): Promise<PlanillaDetallePublico | historial_planillas> {
        if (incluirInternos) return this.buscarCompleta(id);

        const planilla = await this.prisma.historial_planillas.findUnique({
            where: { id, deleted_at: null },
            include: {
                empleados: {
                    select: {
                        nombre: true,
                        apellido: true,
                        nro_documento: true,
                        asig_familiar: true,
                        cargo: { select: { nombre: true } },
                        area: { select: { nombre: true } },
                        dato_financiero: {
                            select: { regimen_pension: { select: { nombre: true } } },
                        },
                    },
                },
            },
        });
        if (!planilla) throw new NotFoundException('La planilla no existe.');

        const {
            snapshot_calculo: snapshot,
            fuente_hash: _fuenteHash,
            empleados,
            ...resto
        } = planilla;

        return {
            ...resto,
            colaborador: construirColaboradorPlanilla(snapshot, empleados),
        };
    }

    private async buscarCompleta(id: string): Promise<historial_planillas> {
        const planilla = await this.prisma.historial_planillas.findUnique({
            where: { id, deleted_at: null },
        });
        if (!planilla) throw new NotFoundException('La planilla no existe.');
        return planilla;
    }
}
