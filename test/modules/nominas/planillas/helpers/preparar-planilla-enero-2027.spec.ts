import { calcularPlanilla } from '@/modules/nomina/planillas/domain/calcular-planilla';
import { prepararPlanilla } from '@/modules/nomina/planillas/helpers/preparar-planilla.helper';
import { cargarFuentesPlanilla } from '@/modules/nomina/planillas/helpers/fuentes-planilla.helper';
import { cargarHistorialPlanilla } from '@/modules/nomina/planillas/helpers/historial-planilla.helper';
import { cargarNovedadesPlanilla } from '@/modules/nomina/planillas/helpers/novedades-planilla.helper';

jest.mock('@/modules/nomina/planillas/helpers/fuentes-planilla.helper', () => ({
  cargarFuentesPlanilla: jest.fn(),
}));
jest.mock(
  '@/modules/nomina/planillas/helpers/historial-planilla.helper',
  () => ({
    cargarHistorialPlanilla: jest.fn(),
    sumarHistorial: jest.fn(() => '0'),
  })
);
jest.mock(
  '@/modules/nomina/planillas/helpers/novedades-planilla.helper',
  () => ({
    cargarNovedadesPlanilla: jest.fn(),
  })
);
jest.mock(
  '@/modules/nomina/planillas/helpers/gratificacion-planilla.helper',
  () => ({
    obtenerMesesGratificacion: jest.fn(() => []),
  })
);

describe('prepararPlanilla - enero 2027 con parámetros abiertos (4.10)', () => {
  const decimal = (valor: string) => ({ toString: () => valor });
  const parametrosAbiertos = [
    { id: 'p-rmv', codigo: 'RMV', valor: decimal('1230'), vigente_desde: new Date('2026-10-01'), vigente_hasta: null },
    { id: 'p-uit', codigo: 'UIT', valor: decimal('5500'), vigente_desde: new Date('2026-01-01'), vigente_hasta: null },
    { id: 'p-essalud', codigo: 'ESSALUD_PCT', valor: decimal('0.09'), vigente_desde: new Date('2026-01-01'), vigente_hasta: null },
    { id: 'p-onp', codigo: 'ONP_PCT', valor: decimal('0.13'), vigente_desde: new Date('2026-01-01'), vigente_hasta: null },
    { id: 'p-vida', codigo: 'VIDA_LEY_PCT', valor: decimal('0.0125'), vigente_desde: new Date('2026-01-01'), vigente_hasta: null },
  ];
  const tx = {
    parametro_legal: {
      findMany: jest.fn().mockResolvedValue(parametrosAbiertos),
    },
  } as never;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(cargarFuentesPlanilla).mockResolvedValue({
      incidencia: {
        dias_vinculo: 30,
        dias_trabajados: 30,
        faltas: 0,
        dias_sin_goce: 0,
        minutos_tardanza: 0,
        minutos_salida_anticipada: 0,
        minutos_sin_goce: 0,
        minutos_extras_25: 0,
        minutos_extras_35: 0,
        version: 1,
        fuente_hash: 'hash-asistencia',
      },
      empleado: {
        nombre: 'Ana',
        apellido: 'Pérez',
        nro_documento: '12345678',
        asig_familiar: false,
        cargo: { nombre: 'Operaria' },
        area: { nombre: 'Producción' },
      },
      financiero: {
        sueldo_basico: decimal('1500'),
        tipo_comision: null,
        regimen_salud: 'ESSALUD_REGULAR',
        eps_costo_adicional: null,
        id_tipo_afp: null,
        regimen_pension: { nombre: 'ONP', es_afp: false },
      },
      contexto: {
        periodo: '2027-01',
        jornadas: [
          {
            desde: '2026-01-01',
            horario: [
              { dia: 'LUN', laborable: true, entrada: '08:00', salida: '17:00', inicio_descanso: '12:00', fin_descanso: '13:00' },
              { dia: 'MAR', laborable: true, entrada: '08:00', salida: '17:00', inicio_descanso: '12:00', fin_descanso: '13:00' },
              { dia: 'MIE', laborable: true, entrada: '08:00', salida: '17:00', inicio_descanso: '12:00', fin_descanso: '13:00' },
              { dia: 'JUE', laborable: true, entrada: '08:00', salida: '17:00', inicio_descanso: '12:00', fin_descanso: '13:00' },
              { dia: 'VIE', laborable: true, entrada: '08:00', salida: '17:00', inicio_descanso: '12:00', fin_descanso: '13:00' },
            ],
          },
        ],
      },
    } as never);
    jest.mocked(cargarHistorialPlanilla).mockResolvedValue({
      cerradas: [],
      ingresos: decimal('0'),
      retenciones: decimal('0'),
    } as never);
    jest.mocked(cargarNovedadesPlanilla).mockResolvedValue({
      pagos: [],
      aprobadas: [],
      adelantos: decimal('0'),
      bono: decimal('0'),
      autorizado: decimal('0'),
      dso: null,
    } as never);
  });

  it('Debe preparar y calcular la planilla de enero 2027 con parámetros vigentes abiertos', async () => {
    // Arrange: el cliente simula parámetros legales vigentes sin fecha de cierre.
    // Act: preparar la planilla de enero 2027 y ejecutar el motor de cálculo.
    const preparado = await prepararPlanilla(tx, 'empleado', '2027-01');
    const calculado = calcularPlanilla(preparado.entrada);

    // Assert: no falla por vencimiento de parámetros y aplica los valores abiertos.
    expect(preparado.entrada.periodo).toBe('2027-01');
    expect(preparado.entrada.parametros).toEqual({
      RMV: '1230',
      UIT: '5500',
      ESSALUD_PCT: '0.09',
      ONP_PCT: '0.13',
      VIDA_LEY_PCT: '0.0125',
    });
    expect(calculado.sueldo_base).toBe('1500.0000');
    expect(calculado.descuento_onp).toBe('195.0000');
  });
});
