//src/modules/RRHH/dashboard/dashboard-semana.schema.ts
import { z } from 'zod';
import {
  DashboardRrhhQuerySchema,
  type DashboardRrhhQueryDto,
  type DashboardRrhhResponseDto,
} from '@jyp/shared-contracts';

/**
 * Extensión local del contrato de consulta del dashboard para EMP-M6.
 *
 * `@jyp/shared-contracts` ya publica `fecha_referencia` y `desplazamiento_semanas` en su
 * fuente; mientras el paquete Git instalado no se republique, esta extensión mantiene el
 * backend compilando y validando los parámetros. Al reinstalar la versión publicada,
 * la extensión revalida los mismos campos sin cambiar el comportamiento.
 */
export const DashboardSemanaQuerySchema = DashboardRrhhQuerySchema.extend({
  fecha_referencia: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use el formato AAAA-MM-DD.')
    .refine((valor) => {
      const fecha = new Date(`${valor}T00:00:00.000Z`);
      return (
        !Number.isNaN(fecha.getTime()) &&
        fecha.toISOString().slice(0, 10) === valor
      );
    }, 'La fecha no existe en el calendario.')
    .optional(),
  desplazamiento_semanas: z.coerce
    .number()
    .int('El desplazamiento de semanas debe ser un número entero.')
    .min(-520, 'El desplazamiento de semanas no puede ser menor que -520.')
    .max(520, 'El desplazamiento de semanas no puede ser mayor que 520.')
    .optional(),
});

/**
 * Consulta del dashboard con navegación semanal.
 */
export type DashboardSemanaQueryDto = DashboardRrhhQueryDto & {
  fecha_referencia?: string;
  desplazamiento_semanas?: number;
};

/**
 * Respuesta del dashboard con los límites de la semana consultada en `metadata`.
 * Se mantiene como intersección hasta que el paquete publicado incluya estos campos.
 */
export type DashboardSemanaResponseDto = Omit<
  DashboardRrhhResponseDto,
  'metadata'
> & {
  metadata: DashboardRrhhResponseDto['metadata'] & {
    semana_inicio: string;
    semana_fin: string;
  };
};
