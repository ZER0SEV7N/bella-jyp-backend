//src/modules/asistencia/services/generacion-masiva-asistencia.service.ts
import { ServerTime } from '@/common/utils/server-time';
import { mapConLimite } from '@/common/utils/concurrencia.util';
import { GenerarIncidenciaEmpleadoUseCase } from '../use-cases/Incidencias/generarIncidenciaEmpleado.useCase';
import { criterioVigenciaEnPeriodo } from '../helpers/criterio-vigencia.helper';
import type { ActorOperacion } from '@/common/utils/actor-operacion.util';
import { PrismaService } from '@/common/prisma/prisma.service';
import type { GenerarIncidenciasPeriodoDto } from '@jyp/shared-contracts';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

/**
 * Tope de generaciones simultáneas del cierre de asistencia (ASI-F7).
 * Se mantiene por debajo de `DB_POOL_MAX / 2` para no agotar el pool con el lote de 25–50
 * colaboradores que envía el frontend.
 */
export const CONCURRENCIA_ASISTENCIA_DEFECTO = 6;

/**
 * Servicio para la generación masiva de incidencias de asistencia.
 * Este servicio selecciona colaboradores cuyo vínculo se cruza con el período y genera sus incidencias.
 * Cada colaborador se procesa en su propia transacción, con concurrencia acotada; un error en un lote
 * general se devuelve en el detalle sin tumbar al resto.
 * @requires - PrismaService para acceder a la base de datos y realizar operaciones de lectura y escritura.
 * @requires - GenerarIncidenciaEmpleadoUseCase para generar las incidencias de asistencia de cada empleado.
 */
@Injectable()
export class GeneracionMasivaAsistenciaService {
    constructor(private readonly prisma: PrismaService, private readonly asistencia: GenerarIncidenciaEmpleadoUseCase) {}

    /**
     * Metodo de ejecución principal del caso de uso.
     * Procesa los empleados activos y genera las incidencias de asistencia para el período especificado.
     * @param dto - Dto que contiene el período y los filtros opcionales para empleados y áreas.
     * @returns Un objeto con el resumen del procesamiento, incluyendo el número de empleados procesados y los detalles de cada uno.
     * @throws BadRequestException - Si el DTO es inválido.
     * @throws NotFoundException - Si no se encuentran empleados activos para procesar.
     * @throws InternalServerErrorException - Si ocurre un error inesperado durante el procesamiento.
     */
    async generar(dto: GenerarIncidenciasPeriodoDto, actor: ActorOperacion) {
        //Se valida el período proporcionado en el DTO y se asegura que no sea un período futuro.
        if (dto.periodo > ServerTime.obtenerPeriodoActual) 
            throw new BadRequestException('No se puede generar un período futuro.');

        //La vigencia del vínculo (fecha_inicio/fecha_cese) determina la selección, no el indicador
        //activo actual: un cesado a mitad de mes se incluye para calcular sus días trabajados (ASI-F6).
        const empleados = await this.prisma.empleados.findMany({
            where: {
                ...criterioVigenciaEnPeriodo(dto.periodo),
                ...(dto.empleado_id ? { id: dto.empleado_id } : {}),
                ...(dto.area_id ? { area_id: dto.area_id } : {}),
            },
            select: { id: true },
            orderBy: { id: 'asc' },
            take: dto.limite + 1,
            ...(dto.cursor ? { cursor: { id: dto.cursor }, skip: 1 } : {})
        });

        //Si no se encuentran empleados activos para procesar, se lanza una excepción NotFoundException.
        if (!empleados.length) 
            throw new NotFoundException('No se encontraron colaboradores para el período solicitado.');

        //Se procesa cada empleado en el lote, generando las incidencias de asistencia y registrando los resultados.
        const lote = empleados.slice(0, dto.limite);
        //Se procesan los empleados del lote con un tope de concurrencia, conservando el orden de los resultados.
        //Un conflicto (409) o error de negocio de un colaborador queda en su detalle y el resto continúa.
        const resultados = await mapConLimite(lote, CONCURRENCIA_ASISTENCIA_DEFECTO, async (empleado) => {
            try {
                const resumen = await this.asistencia.execute(empleado.id, dto.periodo, actor);
                return { empleado_id: empleado.id, id: resumen.id, estado: resumen.estado };
            } catch (error) {
                if (dto.empleado_id) throw error;
                return { empleado_id: empleado.id, error: mensajeErrorIncidencia(error) };
            }
        });

        //Se devuelve un objeto con el resumen del procesamiento, incluyendo el número de empleados procesados, los errores encontrados y el cursor para la siguiente página.
        return {
            periodo: dto.periodo,
            total_procesados: resultados.filter((r) => !r.error).length,
            errores: resultados.filter((r) => r.error).length,
            siguiente_cursor: empleados.length > dto.limite ? lote.at(-1)!.id : null,
            detalle: resultados
        };
    }
}

/**
 * Funcion auxiliar para obtener el mensaje de error de una excepción durante la generación de incidencias.
 * @param error - La excepción capturada durante el procesamiento de un empleado.
 * @returns - El mensaje de error si es una instancia de Error, o un mensaje genérico si no lo es.
 */
function mensajeErrorIncidencia(error: unknown): string { return error instanceof Error ? error.message : 'No fue posible calcular la incidencia.'; }