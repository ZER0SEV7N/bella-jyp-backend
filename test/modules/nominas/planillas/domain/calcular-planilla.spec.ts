import { calcularPlanilla } from '@/modules/nomina/planillas/domain/calcular-planilla';
import { entrada } from '../../../../fixtures/motores.fixture';

describe('planilla - Reglas aisladas del motor', () => {
    it('Planilla ONP: un sueldo de 1500 da un neto de 1305 sin otros conceptos', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        // Act: calcular con las entradas preparadas.
        const r = calcularPlanilla(entrada());
        // Act: ejecutar la regla.
        const resultado1 = r.descuento_onp;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado1).toBe('195.0000');
        // Act: ejecutar la regla.
        const resultado2 = r.neto_a_pagar;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado2).toBe('1305.0000');
    });

    it('La falta se descuenta una sola vez', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        const e = entrada();
        e.faltas = 1;
        e.dias_remunerables = 29;
        e.descuento_dso = '0';
        // Act: calcular con las entradas preparadas.
        const r = calcularPlanilla(e);
        // Act: ejecutar la regla.
        const resultado1 = r.descuento_faltas;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado1).toBe('50.0000');
        // Act: ejecutar la regla.
        const resultado2 = r.descuento_onp;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado2).toBe('188.5000');
        // Act: ejecutar la regla.
        const resultado3 = r.neto_a_pagar;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado3).toBe('1261.5000');
    });

    it('El sueldo se proporciona a los días del vínculo', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        const e = entrada();
        e.dias_vinculo = 15;
        e.dias_remunerables = 15;
        // Act: ejecutar la regla.
        const resultado1 = calcularPlanilla(e).sueldo_base;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado1).toBe('750.0000');
    });

    it('Los minutos de sobretiempo no se redondean antes del importe', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        const e = entrada();
        e.minutos_extras_25 = 14;
        // Act: ejecutar la regla.
        const resultado1 = calcularPlanilla(e).horas_extras_25;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado1).toBe('1.8229');
    });

    it('La prima AFP respeta el tope asegurable y la comisión mixta no usa el saldo anual', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        const e = entrada();
        e.regimen = 'AFP';
        e.tipo_comision = 'MIXTA';
        e.afp = {
            aporte: '10',
            prima: '1.37',
            flujo: '1.69',
            flujo_mixta: '0',
            tope_seguro: '1000',
        };
        // Act: calcular con las entradas preparadas.
        const r = calcularPlanilla(e);
        // Act: ejecutar la regla.
        const resultado1 = r.descuento_afp_fondo;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado1).toBe('150.0000');
        // Act: ejecutar la regla.
        const resultado2 = r.descuento_afp_seguro;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado2).toBe('13.7000');
        // Act: ejecutar la regla.
        const resultado3 = r.descuento_afp_comision;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado3).toBe('0.0000');
    });

    it('La comisión mixta sin componente configurado falla explícitamente', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        const e = entrada();
        e.regimen = 'AFP';
        e.tipo_comision = 'MIXTA';
        e.afp = {
            aporte: '10',
            prima: '1.37',
            flujo: '1.69',
            flujo_mixta: null,
            tope_seguro: '12000',
        };
        // Act: ejecutar la regla al invocar la función diferida.
        const resultado1 = () => calcularPlanilla(e);
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado1).toThrow(/componente/);
    });

    it('Un resultado imposible no se guarda como neto negativo', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        const e = entrada();
        e.adelantos_desembolsados = '5000';
        // Act: ejecutar la regla al invocar la función diferida.
        const resultado1 = () => calcularPlanilla(e);
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado1).toThrow(/negativo/);
    });

    it('El ausentismo exige una determinación contable del descanso semanal', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        const e = entrada();
        e.faltas = 1;
        e.dias_remunerables = 29;
        // Act: ejecutar la regla al invocar la función diferida.
        const resultado1 = () => calcularPlanilla(e);
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado1).toThrow(/descanso semanal/);
    });

    it('El descanso semanal aprobado se descuenta una sola vez y reduce la base previsional', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        const e = entrada();
        e.faltas = 1;
        e.dias_remunerables = 29;
        e.descuento_dso = '10';
        // Act: calcular con las entradas preparadas.
        const r = calcularPlanilla(e);
        // Act: ejecutar la regla.
        const resultado1 = r.descuento_dso;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado1).toBe('10.0000');
        // Act: ejecutar la regla.
        const resultado2 = r.descuento_onp;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado2).toBe('187.2000');
        // Act: ejecutar la regla.
        const resultado3 = r.neto_a_pagar;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado3).toBe('1252.8000');
    });

    it('El bono extraordinario aprobado integra la base previsional sin proyectarse cada mes', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        const e = entrada();
        e.bono_extraordinario = '100';
        // Act: calcular con las entradas preparadas.
        const r = calcularPlanilla(e);
        // Act: ejecutar la regla.
        const resultado1 = r.descuento_onp;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado1).toBe('208.0000');
        // Act: ejecutar la regla.
        const resultado2 = r.neto_a_pagar;
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado2).toBe('1392.0000');
    });

    it('El descuento autorizado no reduce la base pensionable', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        const e = entrada();
        e.descuento_autorizado = '50';
        // Act: calcular con las entradas preparadas.
        const r = calcularPlanilla(e);
        // Assert: comprobar el resultado esperado del escenario.
        expect(r.descuento_onp).toBe('195.0000');
        expect(r.neto_a_pagar).toBe('1255.0000');
    });

    it('Debe aplicar el piso nocturno de RMV + 35 % en la boleta', () => {
        // Arrange: sueldo 1500, 8 horas nocturnas y RMV de 1230.
        const e = entrada();
        e.minutos_nocturnos = 480;
        // Act: calcular con la entrada preparada.
        const r = calcularPlanilla(e);
        // Assert: el recargo cubre la diferencia hasta el piso.
        expect(r.recargo_nocturno).toBe('0.8500');
    });

    it('Debe componer la base de sobretiempo con fijos, variables y nocturno', () => {
        // Arrange: conceptos fijos y variables regulares, además de una hora extra nocturna.
        const e = entrada();
        e.bonos_fijos = '300';
        e.variables_regulares = '200';
        e.minutos_nocturnos = 480;
        e.minutos_extras_25 = 120;
        // Act: calcular con la entrada preparada.
        const r = calcularPlanilla(e);
        // Assert: la base incluye los conceptos remunerativos y el recargo nocturno.
        expect(r.recargo_nocturno).toBe('0.8500');
        expect(r.horas_extras_25).toBe('20.8422');
        expect(r.base_previsional).toBe('2021.6922');
    });

    it('Debe excluir el pago ocasional y las horas extras previas de la base de sobretiempo', () => {
        // Arrange: mismo escenario con un bono extraordinario ocasional.
        const sinBono = entrada();
        sinBono.minutos_nocturnos = 480;
        sinBono.minutos_extras_25 = 120;
        const conBono = { ...sinBono, bono_extraordinario: '1000' };
        // Act: calcular ambos escenarios.
        const a = calcularPlanilla(sinBono);
        const b = calcularPlanilla(conBono);
        // Assert: el bono ocasional no altera la base de la hora extra.
        expect(a.horas_extras_25).toBe(b.horas_extras_25);
        expect(b.horas_extras_25).toBe('15.6339');
    });

    it('La microempresa no paga asignación familiar y usa SIS de S/ 15', () => {
        // Arrange: régimen microempresa con SIS y una bandera de asignación familiar.
        const e = entrada();
        e.regimen_laboral = 'MICROEMPRESA';
        e.salud_microempresa = 'SIS_MYPE';
        e.asignacion_familiar = true;
        // Act: calcular con la entrada preparada.
        const r = calcularPlanilla(e);
        // Assert: no hay asignación familiar y el aporte de salud es el fijo MYPE.
        expect(r.asignacion_familia).toBe('0.0000');
        expect(r.aporte_essalud).toBe('15.0000');
    });

    it('La pequeña empresa no paga asignación familiar y mantiene EsSalud', () => {
        // Arrange: régimen pequeña empresa con asignación familiar solicitada.
        const e = entrada();
        e.regimen_laboral = 'PEQUENA_EMPRESA';
        e.asignacion_familiar = true;
        // Act: calcular con la entrada preparada.
        const r = calcularPlanilla(e);
        // Assert: no se paga asignación familiar y el aporte patronal sigue al 9 %.
        expect(r.asignacion_familia).toBe('0.0000');
        expect(r.aporte_essalud).toBe('135.0000');
    });

    it.each([
        ['GENERAL', '1500.0000'],
        ['PEQUENA_EMPRESA', '750.0000'],
        ['MICROEMPRESA', '0.0000'],
    ])('Debe aplicar el factor de gratificación de %s', (regimen, esperado) => {
        // Arrange: julio con seis meses computables.
        const e = entrada();
        e.periodo = '2026-07';
        e.meses_gratificacion = 6;
        e.regimen_laboral = regimen;
        // Act: calcular con la entrada preparada.
        const r = calcularPlanilla(e);
        // Assert: el factor del régimen se aplica a la gratificación.
        expect(r.gratificacion).toBe(esperado);
    });

    it.each([
        ['GENERAL', '135.0000'],
        ['PEQUENA_EMPRESA', '67.5000'],
        ['MICROEMPRESA', '0.0000'],
    ])('Debe calcular la bonificación extraordinaria de %s en julio', (regimen, esperado) => {
        // Arrange: julio con seis meses computables y sin asignación familiar.
        const e = entrada();
        e.periodo = '2026-07';
        e.meses_gratificacion = 6;
        e.regimen_laboral = regimen;
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: el bono equivale al 9 % de la gratificación del régimen.
        expect(r.bonif_extraordinaria).toBe(esperado);
    });

    it('Debe mantener la bonificación extraordinaria fuera de la base previsional', () => {
        // Arrange: julio del régimen general con gratificación y bono.
        const e = entrada();
        e.periodo = '2026-07';
        e.meses_gratificacion = 6;
        e.regimen_laboral = 'GENERAL';
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: el ONP se calcula solo sobre la remuneración mensual.
        expect(r.gratificacion).toBe('1500.0000');
        expect(r.bonif_extraordinaria).toBe('135.0000');
        expect(r.descuento_onp).toBe('195.0000');
    });

    it('Debe aplicar el piso de una RMV a EsSalud cuando el ingreso del mes es parcial', () => {
        // Arrange: ingreso a mitad de mes que devenga menos de una RMV.
        const e = entrada();
        e.sueldo_basico = '1230';
        e.dias_vinculo = 10;
        e.dias_remunerables = 10;
        e.parametros = { ...e.parametros, RMV: '1230' };
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: la base se eleva a 1 RMV y el aporte mínimo es 110.70.
        expect(r.base_previsional).toBe('410.0000');
        expect(r.base_essalud).toBe('1230.0000');
        expect(r.aporte_essalud).toBe('110.7000');
    });

    it('Debe prorratear la asignación familiar por los días de vínculo', () => {
        // Arrange: quince días de vínculo con asignación familiar y RMV de 1230.
        const e = entrada();
        e.sueldo_basico = '1500';
        e.dias_vinculo = 15;
        e.dias_remunerables = 15;
        e.asignacion_familiar = true;
        e.parametros = { ...e.parametros, RMV: '1230' };
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: la asignación mensual de 123 se reduce a la mitad y el piso de EsSalud se mantiene.
        expect(r.asignacion_familia).toBe('61.5000');
        expect(r.base_previsional).toBe('811.5000');
        expect(r.base_essalud).toBe('1230.0000');
        expect(r.aporte_essalud).toBe('110.7000');
    });

    it('No debe aplicar el piso de EsSalud a la microempresa con SIS', () => {
        // Arrange: microempresa con SIS e ingreso parcial.
        const e = entrada();
        e.sueldo_basico = '1230';
        e.dias_vinculo = 10;
        e.dias_remunerables = 10;
        e.regimen_laboral = 'MICROEMPRESA';
        e.salud_microempresa = 'SIS_MYPE';
        e.parametros = { ...e.parametros, RMV: '1230' };
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: la base informativa no se eleva y el aporte sigue siendo el fijo MYPE.
        expect(r.base_essalud).toBe('410.0000');
        expect(r.aporte_essalud).toBe('15.0000');
    });

    it('Debe aplicar el piso de EsSalud a la microempresa que opta por EsSalud', () => {
        // Arrange: microempresa con cobertura EsSalud e ingreso parcial.
        const e = entrada();
        e.sueldo_basico = '1230';
        e.dias_vinculo = 10;
        e.dias_remunerables = 10;
        e.regimen_laboral = 'MICROEMPRESA';
        e.salud_microempresa = 'ESSALUD';
        e.parametros = { ...e.parametros, RMV: '1230' };
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: la base se eleva a 1 RMV y el aporte es el 9 %.
        expect(r.base_essalud).toBe('1230.0000');
        expect(r.aporte_essalud).toBe('110.7000');
    });

    it('Debe aceptar la RMV proporcional de 12 horas semanales', () => {
        // Arrange: jornada parcial de 12 h en cinco días y RMV de 1230.
        const e = entrada();
        e.sueldo_basico = '307.5';
        e.horas_semanales_pactadas = '12';
        e.horas_ordinarias_semanales_empresa = '48';
        e.dias_laborables_semana = 5;
        e.parametros = { ...e.parametros, RMV: '1230' };
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: el sueldo pactado es válido y EsSalud conserva su piso de 1 RMV.
        expect(r.sueldo_base).toBe('307.5000');
        expect(r.base_essalud).toBe('1230.0000');
        expect(r.aporte_essalud).toBe('110.7000');
    });

    it('Debe rechazar un sueldo menor a la RMV proporcional de la jornada', () => {
        // Arrange: 12 h semanales con un sueldo inferior al proporcional.
        const e = entrada();
        e.sueldo_basico = '307.49';
        e.horas_semanales_pactadas = '12';
        e.horas_ordinarias_semanales_empresa = '48';
        e.dias_laborables_semana = 5;
        e.parametros = { ...e.parametros, RMV: '1230' };
        // Act y Assert: la validación exige la RMV proporcional.
        expect(() => calcularPlanilla(e)).toThrow(/RMV proporcional/);
    });

    it('Debe exigir la RMV completa cuando el promedio alcanza cuatro horas diarias', () => {
        // Arrange: 24 h semanales en seis días con un sueldo apenas menor a la RMV.
        const e = entrada();
        e.sueldo_basico = '1229.99';
        e.horas_semanales_pactadas = '24';
        e.horas_ordinarias_semanales_empresa = '48';
        e.dias_laborables_semana = 6;
        e.parametros = { ...e.parametros, RMV: '1230' };
        // Act y Assert: el umbral de 4 h/día activa la RMV completa.
        expect(() => calcularPlanilla(e)).toThrow(/RMV proporcional/);

        // Arrange: el mismo escenario con la RMV completa.
        e.sueldo_basico = '1230';
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: el sueldo completo es aceptado.
        expect(r.sueldo_base).toBe('1230.0000');
    });

    it('Debe pagar la asignación familiar completa en jornada parcial', () => {
        // Arrange: jornada parcial de 12 h con asignación familiar.
        const e = entrada();
        e.sueldo_basico = '307.5';
        e.asignacion_familiar = true;
        e.horas_semanales_pactadas = '12';
        e.horas_ordinarias_semanales_empresa = '48';
        e.dias_laborables_semana = 5;
        e.parametros = { ...e.parametros, RMV: '1230' };
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: la asignación no se reduce por la jornada parcial.
        expect(r.asignacion_familia).toBe('123.0000');
        expect(r.base_essalud).toBe('1230.0000');
    });

    it('Debe calcular la gratificación sobre la remuneración pactada en jornada parcial', () => {
        // Arrange: julio con seis meses computables y jornada parcial de 12 h.
        const e = entrada();
        e.periodo = '2026-07';
        e.meses_gratificacion = 6;
        e.sueldo_basico = '307.5';
        e.horas_semanales_pactadas = '12';
        e.horas_ordinarias_semanales_empresa = '48';
        e.dias_laborables_semana = 5;
        e.parametros = { ...e.parametros, RMV: '1230' };
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: la gratificación usa el sueldo pactado y su bonificación del 9 %.
        expect(r.gratificacion).toBe('307.5000');
        expect(r.bonif_extraordinaria).toBe('27.6750');
    });

    it('Debe dividir el aporte de salud en EsSalud y Crédito EPS', () => {
        // Arrange: régimen EsSalud + EPS sin copago.
        const e = entrada();
        e.regimen_salud = 'ESSALUD_Y_EPS';
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: el 9 % se reparte 6.75 % / 2.25 % y no altera el neto.
        expect(r.base_essalud).toBe('1500.0000');
        expect(r.aporte_essalud).toBe('101.2500');
        expect(r.credito_eps).toBe('33.7500');
        expect(r.descuento_eps).toBe('0.0000');
        expect(r.neto_a_pagar).toBe('1305.0000');
    });

    it('Debe descontar el copago EPS del neto del trabajador', () => {
        // Arrange: EPS con plan adicional de S/ 45.50.
        const e = entrada();
        e.regimen_salud = 'ESSALUD_Y_EPS';
        e.eps_adicional = '45.5';
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: el copago integra los descuentos y reduce el neto.
        expect(r.descuento_eps).toBe('45.5000');
        expect(r.total_descuentos).toBe('240.5000');
        expect(r.neto_a_pagar).toBe('1259.5000');
    });

    it.each([
        ['PUBLICO', 'EsSalud', 'ONP'],
        ['PRIVADO', 'Rímac', 'Mapfre'],
    ])('Debe calcular SCTR %s como costo del empleador junto a EPS', (condicion, entidadSalud, entidadPension) => {
        // Arrange: EPS y ambos SCTR activos sobre la misma base.
        const e = entrada();
        e.regimen_salud = 'ESSALUD_Y_EPS';
        e.sctr_salud = true;
        e.sctr_salud_condicion = condicion as 'PUBLICO' | 'PRIVADO';
        e.sctr_salud_entidad = entidadSalud;
        e.sctr_salud_tasa = '0.63';
        e.sctr_pension = true;
        e.sctr_pension_condicion = condicion as 'PUBLICO' | 'PRIVADO';
        e.sctr_pension_entidad = entidadPension;
        e.sctr_pension_tasa = '0.35';
        // Act: calcular la planilla del período.
        const r = calcularPlanilla(e);
        // Assert: los aportes SCTR se informan sin descontarse al trabajador.
        expect(r.aporte_essalud).toBe('101.2500');
        expect(r.credito_eps).toBe('33.7500');
        expect(r.aporte_sctr_salud).toBe('9.4500');
        expect(r.aporte_sctr_pension).toBe('5.2500');
        expect(r.sctr_salud_condicion).toBe(condicion);
        expect(r.sctr_pension_condicion).toBe(condicion);
        expect(r.total_descuentos).toBe('195.0000');
        expect(r.neto_a_pagar).toBe('1305.0000');
    });

    it('El descanso trabajado sin sustituto paga dos días adicionales e integra la base previsional', () => {
        // Arrange: sueldo de 1500 (50 diario) y un descanso trabajado sin sustituto.
        const e = entrada();
        e.dias_descanso_pagados = 1;
        // Act: calcular con la entrada preparada.
        const r = calcularPlanilla(e);
        // Assert: 50 × 1 × 2 = 100 adicionales y ONP sobre 1600.
        expect(r.pago_descanso).toBe('100.0000');
        expect(r.descuento_onp).toBe('208.0000');
        expect(r.neto_a_pagar).toBe('1392.0000');
    });

    it('El descanso con sustituto no genera pago adicional', () => {
        // Arrange: el conteo de días pagados queda en cero.
        const e = entrada();
        e.dias_descanso_pagados = 0;
        // Act: calcular con la entrada preparada.
        const r = calcularPlanilla(e);
        // Assert: no se agrega el concepto.
        expect(r.pago_descanso).toBe('0.0000');
        expect(r.neto_a_pagar).toBe('1305.0000');
    });
});
