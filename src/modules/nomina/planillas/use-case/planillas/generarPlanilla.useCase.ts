//src/modules/nomina/planillas/use-case/generarPlanilla.useCase.ts
import { PrismaService } from '@/common/prisma/prisma.service';
import { IdentityGenerator } from '@/common/utils/uuid.util';
import {
  bloquearEmpleado,
  bloquearPeriodoCompartido,
  transaccionAuditada,
} from '@/common/utils/transaccion-auditada.util';
import { PayrollPoolService } from '@/workers/calculo-masivo/payroll-pool.service';
import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { VERSION_MOTOR_PLANILLA } from '../../domain/calcular-planilla';
import type { ComunesPlanilla } from '../../helpers/comunes-planilla.helper';
import { prepararPlanilla } from '../../helpers/preparar-planilla.helper';
import type { ActorOperacion } from '@/common/utils/actor-operacion.util';

/**
 * Caso de uso para generar una planilla de un empleado.
 * Lee las fuentes, calcula y guarda en una única transacción `ReadCommitted`: el período se toma
 * en modo compartido y el empleado con el mismo candado que asistencia, en ese orden, para no
 * interbloquear con las aprobaciones masivas ni calcular con datos viejos.
 * @requires - PrismaService para acceder a la base de datos y consultar la planilla.
 * @requires - PayrollPoolService para calcular la planilla utilizando un motor de cálculo externo.
 */
@Injectable()
export class GenerarPlanillaUseCase {
    constructor(
        private readonly prisma: PrismaService,
        private readonly piscina: PayrollPoolService
    ) {}

    /**
     * Ejecuta el caso de uso para generar una planilla de un empleado.
     * @param empleadoId - Identificador del empleado para el cual se generará la planilla.
     * @param periodo - Período para el cual se generará la planilla.
     * @param actor - Objeto que representa al actor que realiza la operación.
     * @param trabajoId - Identificador opcional del trabajo que solicita la generación.
     * @param comunes - Datos del período precargados por el lote; opcional para el uso individual.
     * @returns - Promesa que se resuelve con la planilla generada si la operación es exitosa.
     * @throws BadRequestException si ocurre un error de datos durante el cálculo de la planilla.
     * @throws ConflictException si la planilla cambió durante el cálculo o los reintentos se agotan.
     */
    async execute(
        empleadoId: string,
        periodo: string,
        actor: ActorOperacion,
        trabajoId?: string,
        comunes?: ComunesPlanilla
    ) {
        return transaccionAuditada(
            this.prisma,
            actor,
            async (tx) => {
                //Orden período → empleado, el mismo de `aprobacion-masiva`, para evitar interbloqueos.
                await bloquearPeriodoCompartido(tx, periodo);
                await bloquearEmpleado(tx, empleadoId);

                //Con los candados tomados, una sola lectura ve la asistencia ya confirmada.
                const actual = await prepararPlanilla(tx, empleadoId, periodo, comunes);

                const existente = await tx.historial_planillas.findUnique({
                    where: { empleado_id_periodo: { empleado_id: empleadoId, periodo } },
                });
                //La huella evita recalcular una planilla generada por este mismo trabajo.
                if (existente?.fuente_hash === actual.hash && existente.snapshot_calculo) return existente;

                //El cálculo ocurre dentro de la transacción; son milisegundos y mantiene las fuentes coherentes.
                let resultado: Awaited<ReturnType<PayrollPoolService['calcular']>>;
                try {
                    resultado = await this.piscina.calcular(actual.entrada);
                } catch (error) {
                    //Solo una regla del motor es un error de datos; una falla del hilo debe activar reintento técnico.
                    if (error instanceof RangeError) throw new BadRequestException(error.message);
                    throw error;
                }

                const { version_motor: _version, ...montos } = resultado;
                const snapshot = {
                    ...actual,
                    resultado,
                    version_motor: VERSION_MOTOR_PLANILLA,
                    generado_por: actor.id,
                    trabajo_id: trabajoId ?? null,
                };

                return tx.historial_planillas.upsert({
                    where: { empleado_id_periodo: { empleado_id: empleadoId, periodo } },
                    create: {
                        id: IdentityGenerator.generateId(),
                        empleado_id: empleadoId,
                        periodo,
                        ...montos,
                        estado: 'ABIERTO',
                        incidencia_version: actual.incidencia_version,
                        fuente_hash: actual.hash,
                        snapshot_calculo: snapshot as unknown as Prisma.InputJsonValue,
                    },
                    update: {
                        ...montos,
                        version: { increment: 1 },
                        incidencia_version: actual.incidencia_version,
                        fuente_hash: actual.hash,
                        snapshot_calculo: snapshot as unknown as Prisma.InputJsonValue,
                    },
                });
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
        );
    }
}
