import {
  CAMPOS_PLAME_BASE,
  CAMPOS_PLAME_EXCLUIDOS,
  lineaJornadaPlame,
  lineasRemuneracionPlame,
  nombrePlame,
} from '@/modules/integraciones/domain/plame';
import { calcularPlanilla } from '@/modules/nomina/planillas/domain/calcular-planilla';
import {
  filaExportacion,
  configuracionExportacion,
} from '../../../fixtures/exportacion.fixture';
describe('SUNAT Anexo 3: estructuras 14 y 18', () => {
  it('Debe declarar las horas reales y no multiplica treinta días por ocho', () => {
    // Arrange: 22 jornadas de ocho horas y 90 minutos de sobretiempo.
    const fila = { ...filaExportacion(), minutos_sobretiempo: 90 };
    // Act: serializar estructura 14.
    const r = lineaJornadaPlame(fila);
    // Assert: seis campos y cociente/residuo en horas/minutos.
    expect(r).toBe('01|09900001|176|0|1|30');
    expect(nombrePlame('2026-09', '20000000001', 'jor')).toBe(
      '060120260920000000001.jor'
    );
  });
  it('Debe requerir confirmación de los montos efectivamente pagados', () => {
    // Arrange: solo se cerró el cálculo, sin confirmación de pago.
    const config = {
      ...configuracionExportacion(),
      confirmar_montos_pagados: false,
    };
    // Act: intentar generar remuneraciones.
    const operar = () => lineasRemuneracionPlame(filaExportacion(), config);
    // Assert: cierre y pago no se consideran equivalentes.
    expect(operar).toThrow('Confirme');
  });
  it('Debe garantizar que no exporta ONP o EsSalud en conceptos que SUNAT excluye de rem', () => {
    // Arrange: conceptos que el aplicativo calcula con sus bases.
    const fila = filaExportacion();
    fila.resultado.aporte_onp = '195';
    fila.resultado.aporte_essalud = '135';
    // Act: generar líneas importables.
    const r = lineasRemuneracionPlame(fila, configuracionExportacion());
    // Assert: código básico correcto y ausencia de los códigos excluidos.
    expect(r).toContain('01|09900001|0121|1500.00|1500.00');
    expect(r.some((x) => /\|(0607|0804)\|/.test(x))).toBe(false);
  });
  it('Debe declarar el crédito EPS y el SCTR público en PLAME', () => {
    // Arrange: planilla con EPS y ambos SCTR públicos.
    const fila = filaExportacion();
    fila.resultado.credito_eps = '33.75';
    fila.resultado.aporte_sctr_salud = '9.45';
    fila.resultado.aporte_sctr_pension = '5.25';
    fila.resultado.sctr_salud_condicion = 'PUBLICO';
    fila.resultado.sctr_pension_condicion = 'PUBLICO';
    // Act: generar las líneas de remuneraciones.
    const r = lineasRemuneracionPlame(fila, configuracionExportacion());
    // Assert: se usan las casillas 602, 0810 y 0814.
    expect(r).toContain('01|09900001|0602|33.75|33.75');
    expect(r).toContain('01|09900001|0810|9.45|9.45');
    expect(r).toContain('01|09900001|0814|5.25|5.25');
  });

  it('Debe omitir del PLAME el SCTR privado que se paga por factura', () => {
    // Arrange: planilla con ambos SCTR privados.
    const fila = filaExportacion();
    fila.resultado.aporte_sctr_salud = '9.45';
    fila.resultado.aporte_sctr_pension = '5.25';
    fila.resultado.sctr_salud_condicion = 'PRIVADO';
    fila.resultado.sctr_pension_condicion = 'PRIVADO';
    // Act: generar las líneas de remuneraciones.
    const r = lineasRemuneracionPlame(fila, configuracionExportacion());
    // Assert: no se declaran montos SCTR privados.
    expect(r.some((x) => /\|(0810|0814)\|/.test(x))).toBe(false);
  });

  it('Debe declarar el pago por trabajo en descanso en la casilla 0107', () => {
    // Arrange: pago triple por un día de descanso trabajado sin sustituto (D6).
    const fila = filaExportacion();
    fila.resultado.pago_descanso = '100.00';

    // Act
    const r = lineasRemuneracionPlame(fila, configuracionExportacion());

    // Assert: Tabla 22, «Trabajo en día feriado o día de descanso».
    expect(r).toContain('01|09900001|0107|100.00|100.00');
  });

  it('Debe dar destino en el .rem a todo concepto remunerativo calculado por el motor', () => {
    // Arrange: planilla real con descanso trabajado y una hora extra.
    const resultado = calcularPlanilla({
      periodo: '2026-09',
      empleado_id: '019a0000-0001-7000-8000-000000000001',
      sueldo_basico: '1500',
      asignacion_familiar: false,
      dias_vinculo: 30,
      dias_remunerables: 30,
      faltas: 0,
      dias_sin_goce: 0,
      minutos_tardanza: 0,
      minutos_salida_anticipada: 0,
      minutos_sin_goce: 0,
      minutos_extras_25: 60,
      minutos_extras_35: 0,
      minutos_nocturnos: 0,
      dias_descanso_pagados: 1,
      horas_diarias: '8',
      regimen: 'AFP',
      tipo_comision: 'FLUJO',
      regimen_salud: 'ESSALUD_REGULAR',
      eps_adicional: '0',
      afp: {
        aporte: '10',
        prima: '1.37',
        flujo: '1.55',
        flujo_mixta: '0',
        tope_seguro: '12732.70',
      },
      parametros: {
        RMV: '1130',
        UIT: '5500',
        ESSALUD_PCT: '0.09',
        ONP_PCT: '0.13',
        VIDA_LEY_PCT: '0.001',
      },
      ingresos_previos: '0',
      retenciones_hasta_corte: '0',
      gratificaciones_previas: '0',
      meses_gratificacion: 0,
      adelantos_desembolsados: '0',
      bono_extraordinario: '0',
      descuento_autorizado: '0',
      descuento_dso: null,
    });
    const config = configuracionExportacion();
    const fila = {
      ...filaExportacion(),
      resultado: resultado as unknown as Record<string, string | number | null>,
    };

    // Act
    const lineas = lineasRemuneracionPlame(fila, config);
    const codigosExportados = new Set(
      lineas.map((linea) => linea.split('|')[2])
    );
    const codigos = { ...CAMPOS_PLAME_BASE, ...(config.conceptos_plame ?? {}) };
    const noEsConcepto = new Set([
      'dias_laborados',
      'tasa_afp_aplicada',
      'total_ingresos',
      'total_descuentos',
      'neto_a_pagar',
      'base_essalud',
      'base_previsional',
      'version_motor',
      'sctr_salud_condicion',
      'sctr_pension_condicion',
      'sctr_salud_entidad',
      'sctr_pension_entidad',
    ]);

    // Assert: ningún importe distinto de cero se queda sin línea en el .rem.
    for (const [campo, valor] of Object.entries(resultado)) {
      if (noEsConcepto.has(campo) || CAMPOS_PLAME_EXCLUIDOS.has(campo))
        continue;
      if (!(Number(valor) > 0)) continue;

      const codigo = codigos[campo];
      if (!codigo) throw new Error(`${campo} no tiene destino en el .rem`);
      expect(codigosExportados).toContain(codigo);
    }
    expect(codigosExportados).toContain('0107');
    expect(codigosExportados).toContain('0105');
  });

  it('Debe garantizar que no asigna un código arbitrario a un bono ambiguo', () => {
    // Arrange: bono sin clasificación expresa.
    const fila = filaExportacion();
    fila.resultado.bono_extraordinario = '50';
    // Act: intentar generar remuneraciones.
    const operar = () =>
      lineasRemuneracionPlame(fila, configuracionExportacion());
    // Assert: se requiere el código contable acordado.
    expect(operar).toThrow('clasificación');
  });

  it('Debe exigir código Tabla 22 para bonos fijos y variables regulares con monto (INT-F7)', () => {
    // Arrange: conceptos del motor con importe y sin clasificación.
    const fila = filaExportacion();
    fila.resultado.bonos_fijos = '120.00';
    fila.resultado.variables_regulares = '80.00';

    // Act y Assert: ambos exigen clasificación expresa por separado.
    expect(() =>
      lineasRemuneracionPlame(fila, configuracionExportacion())
    ).toThrow('bonos_fijos requiere clasificación');
    const soloBonos = {
      ...fila,
      resultado: { ...fila.resultado, variables_regulares: '0' },
    };
    expect(() =>
      lineasRemuneracionPlame(soloBonos, configuracionExportacion())
    ).toThrow('bonos_fijos requiere clasificación');
    const soloVariables = {
      ...fila,
      resultado: { ...fila.resultado, bonos_fijos: '0' },
    };
    expect(() =>
      lineasRemuneracionPlame(soloVariables, configuracionExportacion())
    ).toThrow('variables_regulares requiere clasificación');
  });

  it('Debe declarar bonos fijos y variables regulares con sus códigos configurados (INT-F7)', () => {
    // Arrange: configuración con claves extendidas aceptada por el contrato local.
    const fila = filaExportacion();
    fila.resultado.bonos_fijos = '120.00';
    fila.resultado.variables_regulares = '80.00';
    const config = {
      ...configuracionExportacion(),
      conceptos_plame: { bonos_fijos: '0122', variables_regulares: '0123' },
    };

    // Act
    const lineas = lineasRemuneracionPlame(fila, config as never);

    // Assert
    expect(lineas).toContain('01|09900001|0122|120.00|120.00');
    expect(lineas).toContain('01|09900001|0123|80.00|80.00');
  });
});
