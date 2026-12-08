//src/modules/nomina/planillas/domain/recargo-nocturno.ts
import Decimal from 'decimal.js';

/**
 * Calcula el recargo necesario para que la remuneración nocturna no quede por debajo
 * de la RMV vigente más 35 %, proporcional a los minutos nocturnos.
 *
 * @param baseDia Remuneración diaria ordinaria ya devengada.
 * @param horasDiarias Horas ordinarias de la jornada.
 * @param rmv RMV vigente.
 * @param minutosNocturnos Minutos trabajados en horario nocturno.
 * @returns Diferencia adicional a pagar; cero si la base ya supera el piso.
 */
export function calcularRecargoNocturno(
  baseDia: Decimal,
  horasDiarias: Decimal,
  rmv: Decimal,
  minutosNocturnos: number
): Decimal {
  if (!Number.isSafeInteger(minutosNocturnos) || minutosNocturnos < 0)
    throw new RangeError('Los minutos nocturnos deben ser enteros no negativos.');
  if (horasDiarias.lte(0))
    throw new RangeError('Las horas diarias deben ser mayores que cero.');
  if (minutosNocturnos === 0) return new Decimal(0);

  const pisoHora = rmv.mul('1.35').div(30).div(horasDiarias);
  const pisoMinuto = pisoHora.div(60).mul(minutosNocturnos);
  const pagado = baseDia.div(horasDiarias).div(60).mul(minutosNocturnos);
  return Decimal.max(0, pisoMinuto.sub(pagado));
}

/**
 * Base por minuto para el sobretiempo (D10): sueldo, asignación familiar,
 * bonos fijos permanentes, variables regulares y recargo nocturno.
 * No incluye pagos ocasionales, conceptos no remunerativos ni horas extras previas.
 */
export function calcularBaseMinutoHoraExtra(params: {
  sueldo: Decimal;
  familiar: Decimal;
  bonosFijos: Decimal;
  variablesRegulares: Decimal;
  recargoNocturno: Decimal;
  horasDiarias: Decimal;
}): Decimal {
  if (params.horasDiarias.lte(0))
    throw new RangeError('Las horas diarias deben ser mayores que cero.');

  return params.sueldo
    .add(params.familiar)
    .add(params.bonosFijos)
    .add(params.variablesRegulares)
    .add(params.recargoNocturno)
    .div(30)
    .div(params.horasDiarias)
    .div(60);
}
