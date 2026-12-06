//src/modules/core/audit/config/tablas-asistencia.config.ts
import type { TablaAuditoriaConfig } from './auditoria-tipos.config';
import {
  OPCIONES_DIA, booleano, fecha, fechaHora, hora, numero, oculto, opcion, referencia, texto,
} from './auditoria-campos.config';

export const TABLAS_AUDITORIA_ASISTENCIA: Record<string, TablaAuditoriaConfig> = {
  asistencia_marcacion: {
    moduloEtiqueta: 'Asistencia',
    afectado: { tipo: 'empleado', origen: 'campo', campo: 'empleado_id' },
    campos: {
      empleado_id: referencia('Empleado', 'empleado'),
      tipo_marcacion: opcion('Tipo de marcación', {
        ENTRADA: 'Entrada',
        SALIDA: 'Salida',
        SALIDA_ALMUERZO: 'Salida a almuerzo',
        ENTRADA_ALMUERZO: 'Regreso de almuerzo',
      }),
      fecha_hora: fechaHora('Fecha y hora'),
      metodo: texto('Método de registro'),
      motivo: texto('Motivo'),
      usuario_id: referencia('Registrado por', 'usuario'),
      importacion_id: oculto('Importación'),
    },
    resumen: {
      CREACION: 'Registró una marcación ({tipo_marcacion}) de {afectado}',
      EDICION: 'Editó una marcación de {afectado}: {campos}',
      ELIMINACION: 'Eliminó una marcación de {afectado}',
    },
  },
  asistencia_jornada: {
    moduloEtiqueta: 'Asistencia',
    afectado: { tipo: 'empleado', origen: 'campo', campo: 'empleado_id' },
    campos: {
      empleado_id: referencia('Empleado', 'empleado'),
      desde: fecha('Vigente desde'),
      jornada_id: referencia('Jornada', 'jornada'),
      politica_tolerancia: opcion('Política de tolerancia', {
        COMPLETA: 'Completa',
        EXCESO: 'Solo el exceso',
      }),
      horario: {
        etiqueta: 'Horario semanal',
        tipo: 'lista',
        elemento: {
          clave: 'dia',
          etiquetas: OPCIONES_DIA,
          campos: {
            laborable: booleano('Día laborable'),
            modalidad: opcion('Modalidad', {
              PRESENCIAL: 'Presencial',
              REMOTO: 'Remoto',
              HIBRIDO: 'Híbrido',
            }),
            entrada: hora('Hora de entrada'),
            salida: hora('Hora de salida'),
            inicio_descanso: hora('Inicio del descanso'),
            fin_descanso: hora('Fin del descanso'),
          },
        },
      },
      tolerancia_minutos: numero('Tolerancia (minutos)'),
      minutos_semana: numero('Minutos por semana'),
      motivo: texto('Motivo'),
      usuario_id: referencia('Registrado por', 'usuario'),
    },
    resumen: {
      CREACION: 'Asignó una jornada a {afectado} desde el {desde}',
      EDICION: 'Editó la jornada asignada a {afectado}: {campos}',
      ELIMINACION: 'Eliminó una jornada asignada a {afectado}',
    },
  },
  asistencia_decision: {
    moduloEtiqueta: 'Asistencia',
    afectado: { tipo: 'empleado', origen: 'campo', campo: 'empleado_id' },
    campos: {
      empleado_id: referencia('Empleado', 'empleado'),
      fecha: fecha('Fecha'),
      tipo: opcion('Tipo de decisión', { SOBRETIEMPO: 'Sobretiempo' }),
      datos: { etiqueta: 'Datos de la decisión', tipo: 'lista' },
      motivo: texto('Motivo'),
      usuario_id: referencia('Registrado por', 'usuario'),
    },
    resumen: {
      CREACION: 'Registró una decisión de asistencia de {afectado} del {fecha}',
      EDICION: 'Editó una decisión de asistencia de {afectado}: {campos}',
      ELIMINACION: 'Eliminó una decisión de asistencia de {afectado}',
    },
  },
  asistencia_calendario: {
    moduloEtiqueta: 'Asistencia',
    afectado: { tipo: 'empresa', origen: 'ninguno' },
    campos: {
      fecha: fecha('Fecha'),
      nombre: texto('Nombre'),
      motivo: texto('Motivo'),
      activo: booleano('Activo'),
      usuario_id: referencia('Registrado por', 'usuario'),
    },
    resumen: {
      CREACION: 'Agregó el día {nombre} ({fecha}) al calendario laboral',
      EDICION: 'Editó el día {nombre} del calendario laboral: {campos}',
      BAJA: 'Quitó el día {nombre} del calendario laboral',
      REACTIVACION: 'Reactivó el día {nombre} del calendario laboral',
      ELIMINACION: 'Eliminó el día {nombre} del calendario laboral',
    },
  },
  incidencias_mes: {
    moduloEtiqueta: 'Asistencia',
    afectado: { tipo: 'empleado', origen: 'campo', campo: 'empleado_id' },
    campos: {
      empleado_id: referencia('Empleado', 'empleado'),
      periodo: texto('Período'),
      dias_trabajados: numero('Días trabajados'),
      faltas: numero('Faltas'),
      minutos_tardanza: numero('Minutos de tardanza'),
      dias_vinculo: numero('Días de vínculo'),
      dias_sin_goce: numero('Días sin goce'),
      minutos_sin_goce: numero('Minutos sin goce'),
      minutos_salida_anticipada: numero('Minutos de salida anticipada'),
      minutos_extras_25: numero('Minutos extras al 25 %'),
      minutos_extras_35: numero('Minutos extras al 35 %'),
      pendientes: numero('Marcaciones pendientes'),
      completo: booleano('Resumen completo'),
      vigente: booleano('Resumen vigente'),
      motivo_revision: texto('Motivo de revisión'),
      aprobado_por: referencia('Aprobado por', 'usuario'),
      aprobado_en: fechaHora('Fecha de aprobación'),
      horas_extras_25: numero('Horas extras al 25 %'),
      horas_extras_35: numero('Horas extras al 35 %'),
      estado: opcion('Estado', {
        PENDIENTE: 'Pendiente',
        APROBADO: 'Aprobado',
        RECHAZADO: 'Rechazado',
      }),
      detalle: {
        etiqueta: 'Detalle diario',
        tipo: 'lista',
        ruta: 'dias',
        elemento: {
          clave: 'fecha',
          formatoClave: 'fecha',
          campos: {
            estado: opcion('Estado', {
              ASISTENCIA_REGISTRADA: 'Asistió',
              MARCACION_INCOMPLETA: 'Marcación incompleta',
              FALTA_INJUSTIFICADA: 'Falta injustificada',
              AUSENCIA_SIN_GOCE: 'Ausencia sin goce',
              AUSENCIA_PENDIENTE: 'Ausencia por verificar',
              JUSTIFICADA: 'Justificada',
              PENDIENTE: 'Pendiente',
              NO_EVALUADO: 'Sin evaluar',
              DESCANSO_SEMANAL: 'Descanso semanal',
              FERIADO_O_DESCANSO_ACORDADO: 'Feriado o descanso',
              FUERA_DE_VINCULO: 'Fuera del vínculo',
            }),
            modalidad: opcion('Modalidad', {
              PRESENCIAL: 'Presencial',
              REMOTO: 'Remoto',
              HIBRIDO: 'Híbrido',
            }),
            minutos_trabajados: numero('Min. trabajados'),
            minutos_tardanza: numero('Min. tardanza'),
            minutos_salida_anticipada: numero('Min. salida anticipada'),
            minutos_extra_25: numero('Min. extra 25 %'),
            minutos_extra_35: numero('Min. extra 35 %'),
            falta: numero('Falta'),
            sin_goce: numero('Sin goce'),
            alertas: { etiqueta: 'Alertas', tipo: 'lista' },
            marcas: { etiqueta: 'Marcas', tipo: 'lista', oculto: true },
            solicitudes: {
              etiqueta: 'Solicitudes',
              tipo: 'lista',
              oculto: true,
            },
            minutos_programados: {
              etiqueta: 'Minutos programados',
              tipo: 'numero',
              oculto: true,
            },
            minutos_extra_observados: {
              etiqueta: 'Minutos extra observados',
              tipo: 'numero',
              oculto: true,
            },
          },
        },
      },
    },
    resumen: {
      CREACION:
        'Generó el resumen de asistencia de {afectado} del período {periodo}',
      EDICION:
        'Actualizó el resumen de asistencia de {afectado} ({periodo}): {campos}',
      ELIMINACION:
        'Eliminó el resumen de asistencia de {afectado} del período {periodo}',
    },
  },
};
