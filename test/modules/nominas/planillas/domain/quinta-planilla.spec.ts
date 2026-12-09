import { corteRetencionesQuinta } from '@/modules/nomina/planillas/domain/calcular-planilla';
import { calcularGratificacion } from '@/modules/nomina/planillas/domain/beneficios-planilla';
import { Dinero } from '@/modules/nomina/planillas/domain/dinero-planilla';
import { calcularQuinta } from '@/modules/nomina/planillas/domain/quinta-planilla';
import {
    calcularRemuneracion,
    validarEntradaPlanilla,
} from '@/modules/nomina/planillas/domain/remuneracion-planilla';
import { entrada } from '../../../../fixtures/motores.fixture';

describe('quinta - Reglas aisladas del motor', () => {
    it('Los cortes de quinta categoría son los del tramo y no cambian cada mes', () => {
        // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
        // Act: ejecutar la regla.
        const resultado1 = corteRetencionesQuinta(6);
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado1).toEqual({ hastaMes: 4, divisor: 8 });
        // Act: ejecutar la regla.
        const resultado2 = corteRetencionesQuinta(10);
        // Assert: comprobar el resultado esperado del escenario.
        expect(resultado2).toEqual({ hastaMes: 8, divisor: 4 });
    });

    it('Debe excluir la bonificación extraordinaria de la proyección de quinta', () => {
        // Arrange: julio con ingresos previos que superan la deducción de 7 UIT.
        const e = {
            ...entrada(),
            periodo: '2026-07',
            meses_gratificacion: 6,
            ingresos_previos: '60000',
        };
        const validada = validarEntradaPlanilla(e);
        const remuneracion = calcularRemuneracion(e, validada);
        const beneficio = calcularGratificacion(
            e,
            7,
            validada.sueldo,
            remuneracion.familiarMensual
        );
        const conBonoAlto = {
            ...beneficio,
            bonificacion: new Dinero('99999'),
        };
        // Act: proyectar la quinta con y sin una bonificación extraordinaria distinta.
        const sinBonoAlto = calcularQuinta(e, validada, remuneracion, beneficio);
        const conBonoDistinto = calcularQuinta(e, validada, remuneracion, conBonoAlto);
        // Assert: el bono no altera la retención y la gratificación sí genera impuesto.
        expect(conBonoDistinto.toFixed(4)).toBe(sinBonoAlto.toFixed(4));
        expect(sinBonoAlto.gt(0)).toBe(true);
    });
});
