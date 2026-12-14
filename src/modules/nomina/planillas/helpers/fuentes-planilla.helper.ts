//src/modules/nomina/planillas/helpers/fuentes-planilla.helper.ts
import { ServerTime } from '@/common/utils/server-time';
import {
  cargarContextoAsistencia,
  huellaAsistencia,
} from '@/modules/asistencia/helpers/asistencia-contexto.helper';
import { bloquearEmpleado } from '@/common/utils/transaccion-auditada.util';
import type { ContextoAsistencia } from '@/modules/asistencia/domain/asistencia.types';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

/**
 * Carga las fuentes de datos necesarias para el cálculo de la planilla de un empleado en un período.
 * Valida el período, la planilla abierta, la asistencia aprobada/vigente/completa y los datos
 * financieros. Cada rechazo lleva un `codigo` estable para las observaciones del cálculo (PLA-M13).
 *
 * @param tx Cliente de transacción de Prisma.
 * @param empleadoId Identificador del colaborador.
 * @param periodo Período en formato `YYYY-MM`.
 * @param descansos Descansos precargados por el lote; si se omiten se consultan en la BD.
 * @returns Incidencia, empleado, datos financieros y contexto de asistencia.
 */
export async function cargarFuentesPlanilla(
  tx: Prisma.TransactionClient,
  empleadoId: string,
  periodo: string,
  descansos?: ContextoAsistencia['descansos']
) {
  ServerTime.validarPeriodo(periodo);

  if (periodo > ServerTime.obtenerPeriodoActual)
    throw new BadRequestException({
      codigo: 'PERIODO_FUTURO',
      title: 'Período futuro',
      detail: 'No se puede liquidar un período futuro.',
    });

  //Bloquea al empleado para evitar modificaciones concurrentes durante la carga de fuentes.
  await bloquearEmpleado(tx, empleadoId);

  const existente = await tx.historial_planillas.findUnique({
    where: { empleado_id_periodo: { empleado_id: empleadoId, periodo } },
    select: { estado: true },
  });

  if (existente && existente.estado !== 'ABIERTO')
    throw new ConflictException({
      codigo: 'PLANILLA_NO_ABIERTA',
      title: 'Planilla no abierta',
      detail: `La planilla está ${existente.estado} y no admite un nuevo cálculo.`,
    });

  const incidencia = await tx.incidencias_mes.findUnique({
    where: { empleado_id_periodo: { empleado_id: empleadoId, periodo } },
  });

  validarIncidenciaCalculable(incidencia);

  //La huella confirma que la asistencia aprobada sigue correspondiendo a sus fuentes.
  const contexto = await cargarContextoAsistencia(
    tx,
    empleadoId,
    periodo,
    new Date(),
    descansos
  );
  if (huellaAsistencia(contexto) !== incidencia.fuente_hash)
    throw new ConflictException({
      codigo: 'ASISTENCIA_DESACTUALIZADA',
      title: 'Asistencia desactualizada',
      detail:
        'La asistencia aprobada no corresponde a sus fuentes actuales. Vuelva a generar el cierre mensual.',
    });

  const empleado = await tx.empleados.findUnique({
    where: { id: empleadoId },
    select: {
      id: true,
      nombre: true,
      apellido: true,
      nro_documento: true,
      asig_familiar: true,
      fecha_inicio: true,
      fecha_cese: true,
      cargo: { select: { nombre: true } },
      area: { select: { nombre: true } },
    },
  });

  const financiero = await tx.dato_financiero.findUnique({
    where: { empleado_id: empleadoId, deleted_at: null },
    include: { regimen_pension: true },
  });

  if (!financiero || !empleado)
    throw new NotFoundException({
      codigo: 'DATOS_FINANCIEROS_FALTANTES',
      title: 'Datos financieros faltantes',
      detail: 'El colaborador necesita datos financieros registrados.',
    });

  if (empleado.fecha_cese?.toISOString().slice(0, 7) === periodo)
    throw new BadRequestException({
      codigo: 'MES_DE_CESE',
      title: 'Mes de cese',
      detail:
        'El mes de cese requiere liquidación y regularización de beneficios. Este motor mensual todavía no liquida ceses.',
    });

  return { incidencia, empleado, financiero, contexto };
}

/**
 * Incidencia mínima que necesita el cálculo de planilla.
 */
interface IncidenciaCalculable {
  estado: string;
  vigente: boolean;
  completo: boolean;
  pendientes: number;
  fuente_hash: string | null;
  version: number;
}

/**
 * Valida que la incidencia mensual esté aprobada, vigente, completa y sin pendientes.
 * Cada causa responde un código distinto para que el informe no agrupe varias en un texto.
 *
 * @param incidencia Fila de `incidencias_mes` del colaborador.
 * @throws ConflictException si la asistencia no cumple una condición concreta.
 */
function validarIncidenciaCalculable(
  incidencia: IncidenciaCalculable | null
): asserts incidencia is IncidenciaCalculable {
  if (!incidencia || incidencia.estado !== 'APROBADO')
    throw new ConflictException({
      codigo: 'ASISTENCIA_NO_APROBADA',
      title: 'Asistencia no aprobada',
      detail:
        'Se requiere una asistencia calculada y aprobada para el período.',
    });

  if (!incidencia.vigente)
    throw new ConflictException({
      codigo: 'ASISTENCIA_DESACTUALIZADA',
      title: 'Asistencia desactualizada',
      detail:
        'La asistencia aprobada no está vigente. Vuelva a generar el cierre mensual.',
    });

  if (!incidencia.completo)
    throw new ConflictException({
      codigo: 'ASISTENCIA_INCOMPLETA',
      title: 'Asistencia incompleta',
      detail:
        'La asistencia aprobada está incompleta. Complete el cierre mensual antes de calcular.',
    });

  if (incidencia.pendientes > 0)
    throw new ConflictException({
      codigo: 'ASISTENCIA_CON_PENDIENTES',
      title: 'Asistencia con pendientes',
      detail:
        'La asistencia aprobada tiene días por resolver. Cierre las incidencias antes de calcular.',
    });
}
