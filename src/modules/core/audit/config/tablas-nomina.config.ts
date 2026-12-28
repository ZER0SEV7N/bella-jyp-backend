//src/modules/core/audit/config/tablas-nomina.config.ts
import type { TablaAuditoriaConfig } from './auditoria-tipos.config';
import {
  fechaHora,
  moneda,
  numero,
  oculto,
  opcion,
  referencia,
  texto,
} from './auditoria-campos.config';

/**
 * Estados de una planilla, con el nombre que usa el contador.
 */
const OPCIONES_ESTADO_PLANILLA = {
  ABIERTO: 'Abierta',
  CONGELADO: 'Validada',
  DECLARADO: 'Declarada',
  EN_REVISION: 'En revisión',
};

/**
 * Tipos de novedad remunerativa que acepta el motor.
 */
const OPCIONES_TIPO_NOVEDAD = {
  BONO_EXTRAORDINARIO_REMUNERATIVO: 'Bono extraordinario remunerativo',
  DESCUENTO_AUTORIZADO: 'Descuento autorizado',
  DESCUENTO_DSO: 'Descuento por descanso semanal',
};

/**
 * Tipos de exportación que produce el módulo de integraciones.
 */
const OPCIONES_TIPO_EXPORTACION = {
  PLAME: 'PLAME',
  AFPNET: 'AFPNet',
  BCP_HABERES: 'BCP Haberes',
  BBVA_HABERES: 'BBVA Haberes',
  INTERBANK_HABERES: 'Interbank Haberes',
  COSTOS: 'Costos',
  BOLETAS: 'Boletas',
};

/**
 * Estados del trabajo de exportación hacia n8n.
 */
const OPCIONES_ESTADO_EXPORTACION = {
  PENDIENTE: 'Pendiente',
  PROCESANDO: 'Procesando',
  COMPLETADO: 'Completado',
  PARCIAL: 'Parcial',
  FALLIDO: 'Fallido',
};

/**
 * Etiquetas de los montos de `historial_planillas` (AUD-M3).
 */
const MONTOS_PLANILLA: Record<string, string> = {
  sueldo_base: 'Sueldo base',
  asignacion_familia: 'Asignación familiar',
  horas_extras_25: 'Horas extras 25 %',
  horas_extras_35: 'Horas extras 35 %',
  recargo_nocturno: 'Recargo nocturno',
  pago_descanso: 'Pago por descanso trabajado',
  bonos_fijos: 'Bonos fijos',
  variables_regulares: 'Variables regulares',
  gratificacion: 'Gratificación',
  bonif_extraordinaria: 'Bonificación extraordinaria',
  bono_extraordinario: 'Bono extraordinario',
  descuento_faltas: 'Descuento por faltas',
  descuento_tardanzas: 'Descuento por tardanzas',
  descuento_sin_goce: 'Descuento sin goce',
  descuento_dso: 'Descuento por descanso semanal',
  descuento_autorizado: 'Descuento autorizado',
  descuento_onp: 'Descuento ONP',
  descuento_afp_fondo: 'Descuento AFP fondo',
  descuento_afp_seguro: 'Descuento AFP seguro',
  descuento_afp_comision: 'Descuento AFP comisión',
  descuento_quinta: 'Descuento quinta categoría',
  descuento_adelanto: 'Descuento por adelanto',
  descuento_eps: 'Descuento EPS',
  aporte_essalud: 'Aporte EsSalud',
  credito_eps: 'Crédito EPS',
  aporte_sctr_salud: 'Aporte SCTR Salud',
  aporte_sctr_pension: 'Aporte SCTR Pensión',
  aporte_vida_ley: 'Aporte Vida Ley',
  total_ingresos: 'Total de ingresos',
  total_descuentos: 'Total de descuentos',
  neto_a_pagar: 'Neto a pagar',
  base_essalud: 'Base EsSalud',
  base_previsional: 'Base previsional',
};

const CAMPOS_MONTOS_PLANILLA = Object.fromEntries(
  Object.entries(MONTOS_PLANILLA).map(([campo, etiqueta]) => [
    campo,
    moneda(etiqueta),
  ])
);

/**
 * Tablas del dominio de nómina que el contador puede auditar (AUD-M3).
 */
export const TABLAS_AUDITORIA_NOMINA: Record<string, TablaAuditoriaConfig> = {
  historial_planillas: {
    moduloEtiqueta: 'Planillas',
    afectado: { tipo: 'empleado', origen: 'campo', campo: 'empleado_id' },
    campos: {
      empleado_id: referencia('Empleado', 'empleado'),
      periodo: texto('Período'),
      dias_laborados: numero('Días laborados'),
      incidencia_version: oculto('Versión de asistencia'),
      fuente_hash: oculto('Huella de las fuentes'),
      snapshot_calculo: oculto('Instantánea del cálculo'),
      validado_por: referencia('Validado por', 'usuario'),
      validado_en: fechaHora('Fecha de validación'),
      declarado_por: referencia('Declarado por', 'usuario'),
      declarado_en: fechaHora('Fecha de declaración'),
      ...CAMPOS_MONTOS_PLANILLA,
      tasa_afp_aplicada: numero('Tasa AFP aplicada'),
      sctr_salud_condicion: opcion('Condición SCTR Salud', {
        PUBLICO: 'Público',
        PRIVADO: 'Privado',
      }),
      sctr_pension_condicion: opcion('Condición SCTR Pensión', {
        PUBLICO: 'Público',
        PRIVADO: 'Privado',
      }),
      sctr_salud_entidad: texto('Entidad SCTR Salud'),
      sctr_pension_entidad: texto('Entidad SCTR Pensión'),
      estado: opcion('Estado de la planilla', OPCIONES_ESTADO_PLANILLA),
      comentarios: texto('Comentarios'),
      activo: oculto('Activo'),
      deleted_at: fechaHora('Fecha de baja'),
    },
    resumen: {
      CREACION: 'Generó la planilla de {afectado} del período {periodo}',
      EDICION:
        'Actualizó la planilla de {afectado} del período {periodo}: {campos}',
      BAJA: 'Anuló la planilla de {afectado} del período {periodo}',
      REACTIVACION: 'Reactivó la planilla de {afectado} del período {periodo}',
      ELIMINACION: 'Eliminó la planilla de {afectado} del período {periodo}',
    },
    resumenPorEstado: {
      ABIERTO: 'Generó la planilla de {afectado} del período {periodo}',
      CONGELADO: 'Validó la planilla de {afectado} del período {periodo}',
      DECLARADO: 'Declaró la planilla de {afectado} del período {periodo}',
    },
  },
  novedad_planilla: {
    moduloEtiqueta: 'Novedades de planilla',
    afectado: { tipo: 'empleado', origen: 'campo', campo: 'empleado_id' },
    campos: {
      empleado_id: referencia('Empleado', 'empleado'),
      periodo: texto('Período'),
      tipo: opcion('Tipo de novedad', OPCIONES_TIPO_NOVEDAD),
      monto: moneda('Monto'),
      motivo: texto('Motivo'),
      referencia_evidencia: texto('Referencia de evidencia'),
      estado: opcion('Estado de la novedad', {
        PENDIENTE: 'Pendiente',
        APROBADO: 'Aprobada',
        RECHAZADO: 'Rechazada',
        ANULADO: 'Anulada',
      }),
      registrado_por: referencia('Registrado por', 'usuario'),
      resuelto_por: referencia('Resuelto por', 'usuario'),
      motivo_resolucion: texto('Motivo de la resolución'),
      version: oculto('Versión'),
    },
    resumen: {
      CREACION: 'Registró la novedad de {afectado} del período {periodo}',
      EDICION:
        'Actualizó la novedad de {afectado} del período {periodo}: {campos}',
      BAJA: 'Anuló la novedad de {afectado} del período {periodo}',
      REACTIVACION: 'Reactivó la novedad de {afectado} del período {periodo}',
      ELIMINACION: 'Eliminó la novedad de {afectado} del período {periodo}',
    },
    resumenPorEstado: {
      PENDIENTE: 'Registró la novedad de {afectado} del período {periodo}',
      APROBADO: 'Aprobó la novedad de {afectado} del período {periodo}',
      RECHAZADO: 'Rechazó la novedad de {afectado} del período {periodo}',
      ANULADO: 'Anuló la novedad de {afectado} del período {periodo}',
    },
  },
  adelanto_desembolso: {
    moduloEtiqueta: 'Desembolsos de adelantos',
    afectado: { tipo: 'empleado', origen: 'campo', campo: 'empleado_id' },
    campos: {
      solicitud_id: oculto('Solicitud'),
      empleado_id: referencia('Empleado', 'empleado'),
      monto: moneda('Monto entregado'),
      fecha: fechaHora('Fecha de entrega'),
      periodo_descuento: texto('Período de descuento'),
      referencia: texto('Referencia'),
      usuario_id: referencia('Registrado por', 'usuario'),
      anulado_en: fechaHora('Fecha de anulación'),
      anulado_por: referencia('Anulado por', 'usuario'),
      motivo_anulacion: texto('Motivo de anulación'),
    },
    resumen: {
      CREACION:
        'Registró la entrega del adelanto a {afectado} del período {periodo_descuento}',
      EDICION: 'Actualizó la entrega del adelanto a {afectado}: {campos}',
      BAJA: 'Anuló la entrega del adelanto a {afectado}',
      REACTIVACION: 'Reactivó la entrega del adelanto a {afectado}',
      ELIMINACION: 'Eliminó la entrega del adelanto a {afectado}',
    },
  },
  integracion_trabajo: {
    moduloEtiqueta: 'Exportaciones',
    afectado: { tipo: 'empresa', origen: 'ninguno' },
    campos: {
      clave: oculto('Clave de idempotencia'),
      tipo: opcion('Tipo de exportación', OPCIONES_TIPO_EXPORTACION),
      estado: opcion('Estado de la exportación', OPCIONES_ESTADO_EXPORTACION),
      periodo: texto('Período'),
      usuario_id: referencia('Solicitado por', 'usuario'),
      solicitud_cifrada: oculto('Solicitud cifrada'),
      planilla_ids: oculto('Planillas incluidas'),
      resultado: oculto('Resultado'),
      error: oculto('Error'),
      ejecucion_id: oculto('Identificador de ejecución'),
      intentos: numero('Intentos'),
      despachado_en: fechaHora('Fecha de despacho'),
      iniciado_en: fechaHora('Fecha de inicio'),
      finalizado_en: fechaHora('Fecha de finalización'),
      creado_en: fechaHora('Fecha de creación'),
      actualizado_en: fechaHora('Última actualización'),
    },
    resumen: {
      CREACION: 'Generó la exportación {tipo} del período {periodo}',
      EDICION:
        'Actualizó la exportación {tipo} del período {periodo}: {campos}',
      BAJA: 'Dio de baja la exportación {tipo} del período {periodo}',
      REACTIVACION: 'Reactivó la exportación {tipo} del período {periodo}',
      ELIMINACION: 'Eliminó la exportación {tipo} del período {periodo}',
    },
  },
};

/**
 * Lista fija de tablas auditables visibles para el rol CONTADOR (AUD-M3).
 * Reemplaza la regla anterior "sus logs y los de ASISTENTE": el contador ve la
 * actividad de nómina aunque la haya registrado RRHH o el cálculo masivo.
 */
export const TABLAS_PERMITIDAS_CONTADOR = [
  'historial_planillas',
  'novedad_planilla',
  'adelanto_desembolso',
  'integracion_trabajo',
  'dato_financiero',
  'incidencias_mes',
  'solicitud',
] as const;
