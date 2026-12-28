//src/modules/nomina/planillas/helpers/preparar-entrada-planilla.helper.ts
import { VERSION_MOTOR_PLANILLA } from '../domain/calcular-planilla';
import type { EntradaPlanilla } from '../domain/planilla.types';
import type {
  RegimenLaboral,
  SaludMicroempresa,
} from '../domain/regimenes-laborales/regimen-laboral.types';
import { sumarHistorial } from './historial-planilla.helper';
import {
  horasDiariasPlanilla,
  parametrosJornadaPlanilla,
} from './jornada-planilla.helper';
import type { cargarFuentesPlanilla } from './fuentes-planilla.helper';
import type { cargarHistorialPlanilla } from './historial-planilla.helper';
import type { cargarPensionPlanilla } from './pension-planilla.helper';
import type { cargarNovedadesPlanilla } from './novedades-planilla.helper';
import type { cargarParametrosPlanilla } from './parametros-planilla.helper';
import type { ConfiguracionEmpresaResuelta } from '@/modules/core/empresa/helpers/configuracion-empresa.helper';

type FuentesPlanilla = Awaited<ReturnType<typeof cargarFuentesPlanilla>>;

/**
 * Fila histórica de una planilla cerrada.
 */
type HistorialPlanilla = Awaited<
  ReturnType<typeof cargarHistorialPlanilla>
>['cerradas'][number];

/**
 * Comisión AFP vigente que usa el motor.
 */
type ComisionPlanilla = Awaited<
  ReturnType<typeof cargarPensionPlanilla>
>['comisiones'][number];

/**
 * Monto decimal que devuelven los helpers de planilla.
 */
type MontoPlanilla = Awaited<
  ReturnType<typeof cargarHistorialPlanilla>
>['ingresos'];

/**
 * Parámetro legal vigente del período.
 */
type ParametroPlanilla = Awaited<
  ReturnType<typeof cargarParametrosPlanilla>
>['parametros'][number];

/**
 * Novedad aprobada que participa del cálculo.
 */
type NovedadPlanilla = Awaited<
  ReturnType<typeof cargarNovedadesPlanilla>
>['aprobadas'][number];

/**
 * Desembolso de adelanto entregado en el período.
 */
type PagoPlanilla = Awaited<
  ReturnType<typeof cargarNovedadesPlanilla>
>['pagos'][number];

/**
 * Convierte las coberturas SCTR de la ficha financiera al formato del motor.
 */
function datosSctrEntrada(financiero: FuentesPlanilla['financiero']) {
  return {
    sctr_salud: financiero.sctr_salud ?? false,
    sctr_salud_condicion:
      (financiero.sctr_salud_condicion as 'PUBLICO' | 'PRIVADO' | null) ?? null,
    sctr_salud_entidad: financiero.sctr_salud_entidad ?? null,
    sctr_salud_tasa: financiero.sctr_salud_tasa?.toString() ?? '0',
    sctr_pension: financiero.sctr_pension ?? false,
    sctr_pension_condicion:
      (financiero.sctr_pension_condicion as 'PUBLICO' | 'PRIVADO' | null) ??
      null,
    sctr_pension_entidad: financiero.sctr_pension_entidad ?? null,
    sctr_pension_tasa: financiero.sctr_pension_tasa?.toString() ?? '0',
  };
}

/**
 * Convierte la comisión AFP vigente al bloque que consume el motor.
 */
function datosAfpEntrada(
  comision: ComisionPlanilla | undefined
): EntradaPlanilla['afp'] {
  if (!comision) return null;

  return {
    aporte: comision.aporte_obligatorio.toString(),
    prima: comision.prima_seguro.toString(),
    flujo: comision.comision_sobre_ra.toString(),
    flujo_mixta: comision.comision_flujo_mixta?.toString() ?? null,
    tope_seguro: comision.remuneracion_maxima_asegurable?.toString() ?? null,
  };
}

/**
 * Datos ya cargados que alimentan la entrada del motor.
 */
interface DatosEntradaPlanilla {
  periodo: string;
  empleadoId: string;
  empleado: FuentesPlanilla['empleado'];
  financiero: FuentesPlanilla['financiero'];
  incidencia: FuentesPlanilla['incidencia'];
  contexto: FuentesPlanilla['contexto'];
  valores: EntradaPlanilla['parametros'];
  esOnp: boolean;
  comision: ComisionPlanilla | undefined;
  mesesGratificacion: number;
  ingresos: MontoPlanilla;
  retenciones: MontoPlanilla;
  cerradas: HistorialPlanilla[];
  adelantos: MontoPlanilla;
  bono: MontoPlanilla;
  autorizado: MontoPlanilla;
  dso: MontoPlanilla | null;
  regimenLaboral: RegimenLaboral;
  saludMicroempresa: SaludMicroempresa;
}

/**
 * Ensambla la entrada completa del motor de planilla.
 */
export function construirEntradaPlanilla(
  datos: DatosEntradaPlanilla
): EntradaPlanilla {
  const {
    periodo,
    empleadoId,
    empleado,
    financiero,
    incidencia,
    contexto,
    valores,
    esOnp,
    comision,
    mesesGratificacion,
    ingresos,
    retenciones,
    cerradas,
    adelantos,
    bono,
    autorizado,
    dso,
    regimenLaboral,
    saludMicroempresa,
  } = datos;

  return {
    periodo,
    empleado_id: empleadoId,
    sueldo_basico: financiero.sueldo_basico.toString(),
    asignacion_familiar: empleado.asig_familiar,
    dias_vinculo: incidencia.dias_vinculo,
    dias_remunerables: incidencia.dias_trabajados,
    faltas: incidencia.faltas,
    dias_sin_goce: incidencia.dias_sin_goce,
    minutos_tardanza: incidencia.minutos_tardanza,
    minutos_salida_anticipada: incidencia.minutos_salida_anticipada,
    minutos_sin_goce: incidencia.minutos_sin_goce,
    minutos_extras_25: incidencia.minutos_extras_25,
    minutos_extras_35: incidencia.minutos_extras_35,
    minutos_nocturnos: incidencia.minutos_nocturnos ?? 0,
    dias_descanso_pagados: incidencia.dias_descanso_pagados ?? 0,
    //Sin fuente configurable todavía: los conceptos fijos/variables regulares se integran al motor cuando exista su registro.
    bonos_fijos: '0',
    variables_regulares: '0',
    regimen_laboral: regimenLaboral,
    salud_microempresa: saludMicroempresa,
    horas_diarias: horasDiariasPlanilla(contexto),
    ...parametrosJornadaPlanilla(contexto),
    horas_ordinarias_semanales_empresa: String(
      process.env.EMPRESA_HORAS_SEMANA_ORDINARIA ?? '48'
    ),
    regimen: esOnp ? 'ONP' : 'AFP',
    tipo_comision: financiero.tipo_comision,
    regimen_salud: financiero.regimen_salud,
    eps_adicional: financiero.eps_costo_adicional?.toString() ?? '0',
    ...datosSctrEntrada(financiero),
    afp: datosAfpEntrada(comision),
    parametros: valores,
    ingresos_previos: ingresos.toString(),
    retenciones_hasta_corte: retenciones.toString(),
    gratificaciones_previas: sumarHistorial(
      cerradas,
      'total_ingresos'
    ).toString(),
    meses_gratificacion: mesesGratificacion,
    adelantos_desembolsados: adelantos.toString(),
    bono_extraordinario: bono.toString(),
    descuento_autorizado: autorizado.toString(),
    descuento_dso: dso?.toString() ?? null,
  };
}

/**
 * Construye la cabecera que acompaña a la boleta y al snapshot.
 */
export function construirCabeceraPlanilla(
  empleado: FuentesPlanilla['empleado'],
  incidencia: FuentesPlanilla['incidencia'],
  pension: string
) {
  return {
    nombre_completo:
      `${empleado.nombre ?? ''} ${empleado.apellido ?? ''}`.trim(),
    nro_documento: empleado.nro_documento,
    cargo: empleado.cargo.nombre,
    area: empleado.area.nombre,
    asignacion_familiar: empleado.asig_familiar,
    dias_laborados: incidencia.dias_trabajados,
    regimen_pension: pension,
  };
}

/**
 * Construye los datos de la empresa usando la configuración persistida y, si algún dato falta,
 * el respaldo de las variables de entorno.
 */
export function construirEmpresaPlanilla(
  regimenLaboral: RegimenLaboral,
  saludMicroempresa: SaludMicroempresa,
  configuracion?: Pick<
    ConfiguracionEmpresaResuelta,
    'razon_social' | 'ruc' | 'direccion'
  > | null
) {
  return {
    nombreEmpresa:
      configuracion?.razon_social ?? process.env.EMPRESA_NOMBRE ?? null,
    ruc: configuracion?.ruc ?? process.env.EMPRESA_RUC ?? null,
    direccion:
      configuracion?.direccion ?? process.env.EMPRESA_DIRECCION ?? null,
    regimen_laboral: regimenLaboral,
    salud_microempresa: saludMicroempresa,
  };
}

/**
 * Datos que participan en la huella de verificación de la planilla.
 */
interface DatosFuentesPlanilla {
  entrada: EntradaPlanilla;
  cabecera: ReturnType<typeof construirCabeceraPlanilla>;
  empresa: ReturnType<typeof construirEmpresaPlanilla>;
  incidencia: FuentesPlanilla['incidencia'];
  parametros: ParametroPlanilla[];
  comisiones: Array<{ id: string }>;
  pagos: PagoPlanilla[];
  aprobadas: NovedadPlanilla[];
  regimenLaboral: RegimenLaboral;
  saludMicroempresa: SaludMicroempresa;
}

/**
 * Construye la huella de todas las fuentes que afectan el cálculo.
 */
export function construirFuentesPlanilla(datos: DatosFuentesPlanilla) {
  return {
    entrada: datos.entrada,
    cabecera: datos.cabecera,
    empresa: datos.empresa,
    incidencia_version: datos.incidencia.version,
    asistencia_hash: datos.incidencia.fuente_hash,
    parametros: datos.parametros.map((p) => ({
      id: p.id,
      valor: p.valor.toString(),
    })),
    comisiones: datos.comisiones.map((c) => c.id),
    desembolsos: datos.pagos.map((p) => p.id),
    novedades: datos.aprobadas.map((n) => ({
      id: n.id,
      version: n.version,
      tipo: n.tipo,
      monto: n.monto.toString(),
    })),
    version_motor: VERSION_MOTOR_PLANILLA,
    regimen_laboral: datos.regimenLaboral,
    salud_microempresa: datos.saludMicroempresa,
  };
}
