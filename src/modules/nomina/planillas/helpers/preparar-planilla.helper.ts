//src/modules/nomina/planillas/helpers/preparar-planilla.helper.ts
import { ServerTime } from '@/common/utils/server-time';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import type { ComunesPlanilla } from './comunes-planilla.helper';
import type {
  RegimenLaboral,
  SaludMicroempresa,
} from '../domain/regimenes-laborales/regimen-laboral.types';
import { cargarFuentesPlanilla } from './fuentes-planilla.helper';
import { obtenerMesesGratificacion } from './gratificacion-planilla.helper';
import { cargarHistorialPlanilla } from './historial-planilla.helper';
import { cargarNovedadesPlanilla } from './novedades-planilla.helper';
import { cargarParametrosPlanilla } from './parametros-planilla.helper';
import { cargarPensionPlanilla } from './pension-planilla.helper';
import { obtenerConfiguracionEmpresa } from '@/modules/core/empresa/helpers/configuracion-empresa.helper';
import {
  construirCabeceraPlanilla,
  construirEntradaPlanilla,
  construirEmpresaPlanilla,
  construirFuentesPlanilla,
} from './preparar-entrada-planilla.helper';

export {
  horasDiariasPlanilla,
  parametrosJornadaPlanilla,
} from './jornada-planilla.helper';

/**
 * Helper para la preparación de la planilla de un empleado para un periodo determinado.
 * Este helper carga todas las fuentes de datos necesarias, calcula los valores de la planilla y genera un hash de verificación.
 * Su objetivo es garantizar que la planilla se pueda congelar y verificar posteriormente, asegurando la integridad de los datos.
 */

//Cada dato que afecta el resultado participa en la huella y se vuelve a verificar al congelar.
const huella = (datos: unknown) =>
  createHash('sha256').update(JSON.stringify(datos)).digest('hex');

/**
 * Prepara la planilla de un empleado para un periodo determinado.
 * @param tx - Cliente de transacción de Prisma.
 * @param empleadoId - ID del empleado.
 * @param periodo - Periodo en formato 'YYYY-MM'.
 * @param comunes - Datos del período precargados por el lote; el uso individual los carga por su cuenta.
 * @returns Un objeto con la entrada de la planilla, cabecera, empresa, versión de incidencia y huella.
 */
export async function prepararPlanilla(
  tx: Prisma.TransactionClient,
  empleadoId: string,
  periodo: string,
  comunes?: ComunesPlanilla
) {
  //Validar el periodo y obtener el año y mes correspondientes
  const { year, month } = ServerTime.validarPeriodo(periodo);

  //Cargar todas las fuentes de datos necesarias para la preparación de la planilla
  const { incidencia, empleado, financiero, contexto } =
    await cargarFuentesPlanilla(tx, empleadoId, periodo, comunes?.descansos);

  //Obtener la fecha de referencia para la carga de parámetros y pensión
  const referencia = new Date(Date.UTC(year, month, 0));

  //Cargar los parámetros de la planilla, pensión y comisiones, historial de ingresos y retenciones, y novedades.
  //Los datos comunes del período se reutilizan cuando el lote ya los cargó una sola vez.
  const { parametros, valores } =
    comunes ?? (await cargarParametrosPlanilla(tx, referencia, periodo));
  const { pension, esOnp, comisiones } = await cargarPensionPlanilla(
    tx,
    financiero,
    referencia,
    comunes?.comisiones
  );
  const { cerradas, ingresos, retenciones } = await cargarHistorialPlanilla(
    tx,
    empleadoId,
    periodo,
    empleado.fecha_inicio
  );
  const { pagos, aprobadas, adelantos, bono, autorizado, dso } =
    await cargarNovedadesPlanilla(tx, empleadoId, periodo);

  //Seleccionar la primera comisión si existe
  const comision = comisiones[0];

  //Calcular los meses de gratificación y preparar la entrada de la planilla
  const mesesGratificacion = obtenerMesesGratificacion(
    periodo,
    empleado,
    incidencia,
    cerradas
  );

  //La configuración editable de la empresa (PLA-M7) tiene prioridad sobre las variables de entorno.
  const configuracionEmpresa = await obtenerConfiguracionEmpresa(tx);

  //Preparar la entrada de la planilla con todos los datos necesarios
  const regimenLaboral =
    configuracionEmpresa.regimen_laboral as RegimenLaboral;
  const saludMicroempresa = (process.env.EMPRESA_SALUD_MICROEMPRESA ??
    'SIS_MYPE') as SaludMicroempresa;
  const entrada = construirEntradaPlanilla({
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
  });

  const cabecera = construirCabeceraPlanilla(empleado, incidencia, pension);
  const empresa = construirEmpresaPlanilla(
    regimenLaboral,
    saludMicroempresa,
    configuracionEmpresa
  );
  const fuentes = construirFuentesPlanilla({
    entrada,
    cabecera,
    empresa,
    incidencia,
    parametros,
    comisiones,
    pagos,
    aprobadas,
    regimenLaboral,
    saludMicroempresa,
  });

  return {
    entrada,
    cabecera,
    empresa,
    incidencia_version: incidencia.version,
    hash: huella(fuentes),
  };
}
