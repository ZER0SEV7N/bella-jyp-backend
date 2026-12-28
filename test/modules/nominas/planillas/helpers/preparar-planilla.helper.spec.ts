import { prepararPlanilla } from '@/modules/nomina/planillas/helpers/preparar-planilla.helper';
import { cargarFuentesPlanilla } from '@/modules/nomina/planillas/helpers/fuentes-planilla.helper';
import { cargarParametrosPlanilla } from '@/modules/nomina/planillas/helpers/parametros-planilla.helper';
import { cargarPensionPlanilla } from '@/modules/nomina/planillas/helpers/pension-planilla.helper';
import { cargarHistorialPlanilla } from '@/modules/nomina/planillas/helpers/historial-planilla.helper';
import { cargarNovedadesPlanilla } from '@/modules/nomina/planillas/helpers/novedades-planilla.helper';

jest.mock('@/modules/nomina/planillas/helpers/fuentes-planilla.helper', () => ({
  cargarFuentesPlanilla: jest.fn(),
}));
jest.mock(
  '@/modules/nomina/planillas/helpers/parametros-planilla.helper',
  () => ({
    cargarParametrosPlanilla: jest.fn(),
  })
);
jest.mock('@/modules/nomina/planillas/helpers/pension-planilla.helper', () => ({
  cargarPensionPlanilla: jest.fn(),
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

describe('prepararPlanilla - reutilización de comunes', () => {
  const tx = {} as never;
  const decimal = (valor: string) => ({ toString: () => valor });
  const incidencia = {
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
  };
  const empleado = {
    nombre: 'Ana',
    apellido: 'Pérez',
    nro_documento: '12345678',
    asig_familiar: false,
    cargo: { nombre: 'Operaria' },
    area: { nombre: 'Producción' },
  };
  const financiero = {
    sueldo_basico: decimal('1000'),
    tipo_comision: 'FLUJO',
    regimen_salud: 'EPS',
    eps_costo_adicional: null,
  };
  const contexto = {
    periodo: '2026-09',
    jornadas: [
      {
        desde: '2026-01-01',
        horario: [
          {
            dia: 'LUN',
            laborable: true,
            entrada: '08:00',
            salida: '17:00',
            inicio_descanso: '12:00',
            fin_descanso: '13:00',
          },
        ],
      },
    ],
  };
  const comunes = {
    parametros: [{ id: 'p1', valor: decimal('1000') }],
    valores: { RMV: '1000' },
    comisiones: [{ id: 'c1' }],
    descansos: [{ fecha: '2026-09-01', nombre: 'Feriado' }],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(cargarFuentesPlanilla).mockResolvedValue({
      incidencia,
      empleado,
      financiero,
      contexto,
    } as never);
    jest.mocked(cargarParametrosPlanilla).mockResolvedValue({
      parametros: [],
      valores: {},
    } as never);
    jest.mocked(cargarPensionPlanilla).mockResolvedValue({
      pension: 'AFP',
      esOnp: false,
      comisiones: [],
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

  it('Debe reutilizar parámetros, comisiones y descansos precargados', async () => {
    // Arrange: el lote ya cargó los datos comunes del período.
    // Act: preparar la planilla con el caché compartido.
    await prepararPlanilla(tx, 'empleado', '2026-09', comunes as never);

    // Assert: no se consultan las fuentes comunes por colaborador.
    expect(cargarFuentesPlanilla).toHaveBeenCalledWith(
      tx,
      'empleado',
      '2026-09',
      comunes.descansos
    );
    expect(cargarParametrosPlanilla).not.toHaveBeenCalled();
    expect(cargarPensionPlanilla).toHaveBeenCalledWith(
      tx,
      financiero,
      expect.any(Date),
      comunes.comisiones
    );
  });

  it('Debe conservar la carga individual cuando no hay comunes', async () => {
    // Arrange: uso individual del caso de uso, sin caché de lote.
    // Act: preparar la planilla sin el cuarto argumento.
    await prepararPlanilla(tx, 'empleado', '2026-09');

    // Assert: se mantiene el comportamiento previo de carga completa.
    expect(cargarFuentesPlanilla).toHaveBeenCalledWith(
      tx,
      'empleado',
      '2026-09',
      undefined
    );
    expect(cargarParametrosPlanilla).toHaveBeenCalledWith(
      tx,
      expect.any(Date),
      '2026-09'
    );
    expect(cargarPensionPlanilla).toHaveBeenCalledWith(
      tx,
      financiero,
      expect.any(Date),
      undefined
    );
  });

  it('Debe cambiar la fuente_hash cuando cambia el régimen laboral de la empresa', async () => {
    // Arrange: dos configuraciones de empresa sobre las mismas fuentes.
    const anterior = process.env.EMPRESA_REGIMEN_LABORAL;
    try {
      process.env.EMPRESA_REGIMEN_LABORAL = 'GENERAL';
      const general = await prepararPlanilla(tx, 'empleado', '2026-09');
      process.env.EMPRESA_REGIMEN_LABORAL = 'MICROEMPRESA';
      const micro = await prepararPlanilla(tx, 'empleado', '2026-09');

      // Act y Assert: el régimen forma parte de la huella y del payload.
      // Assert: comprobar el resultado y las interacciones.
      expect(general.entrada.regimen_laboral).toBe('GENERAL');
      expect(micro.entrada.regimen_laboral).toBe('MICROEMPRESA');
      expect(general.hash).not.toBe(micro.hash);
    } finally {
      process.env.EMPRESA_REGIMEN_LABORAL = anterior;
    }
  });

  it('Debe tomar la configuración persistida de la empresa antes que las variables de entorno', async () => {
    // Arrange: la base define microempresa y datos propios mientras el entorno dice GENERAL.
    const anterior = { ...process.env };
    process.env.EMPRESA_REGIMEN_LABORAL = 'GENERAL';
    const txConConfiguracion = {
      configuracion_empresa: {
        findUnique: jest.fn().mockResolvedValue({
          id: '018f0000-0000-7000-8000-000000000001',
          razon_social: 'J&P PERIFERICOS SAC',
          ruc: '20545122520',
          direccion: 'Jr. Emilio Fernández 160',
          regimen_laboral: 'MICROEMPRESA',
          cuenta_cargo: null,
          updated_at: new Date('2026-12-28T15:00:00.000Z'),
        }),
      },
    };

    try {
      // Act
      const resultado = await prepararPlanilla(
        txConConfiguracion as never,
        'empleado',
        '2026-09'
      );

      // Assert
      expect(resultado.entrada.regimen_laboral).toBe('MICROEMPRESA');
      expect(resultado.empresa).toMatchObject({
        nombreEmpresa: 'J&P PERIFERICOS SAC',
        ruc: '20545122520',
        direccion: 'Jr. Emilio Fernández 160',
      });
    } finally {
      process.env = anterior;
    }
  });

  it('Debe cambiar la fuente_hash cuando cambian las horas semanales de la empresa', async () => {
    // Arrange: la jornada del colaborador es de 8 h en un día.
    const anterior = process.env.EMPRESA_HORAS_SEMANA_ORDINARIA;
    try {
      process.env.EMPRESA_HORAS_SEMANA_ORDINARIA = '48';
      const jornada48 = await prepararPlanilla(tx, 'empleado', '2026-09');
      process.env.EMPRESA_HORAS_SEMANA_ORDINARIA = '40';
      const jornada40 = await prepararPlanilla(tx, 'empleado', '2026-09');

      // Act y Assert: los parámetros de jornada viajan en la entrada y en la huella.
      // Assert: comprobar el resultado y las interacciones.
      expect(jornada48.entrada.horas_semanales_pactadas).toBe('8');
      expect(jornada48.entrada.dias_laborables_semana).toBe(1);
      expect(jornada48.entrada.horas_ordinarias_semanales_empresa).toBe('48');
      expect(jornada40.entrada.horas_ordinarias_semanales_empresa).toBe('40');
      expect(jornada48.hash).not.toBe(jornada40.hash);
    } finally {
      process.env.EMPRESA_HORAS_SEMANA_ORDINARIA = anterior;
    }
  });

  it('Debe cambiar la fuente_hash cuando cambia la cobertura SCTR', async () => {
    // Arrange: misma ficha financiera con y sin SCTR Salud público.
    const datos = financiero as unknown as Record<string, unknown>;
    const original = { ...datos };
    try {
      const sinSctr = await prepararPlanilla(tx, 'empleado', '2026-09');
      datos.sctr_salud = true;
      datos.sctr_salud_condicion = 'PUBLICO';
      datos.sctr_salud_entidad = 'EsSalud';
      datos.sctr_salud_tasa = decimal('0.63');
      const conSctr = await prepararPlanilla(tx, 'empleado', '2026-09');

      // Act y Assert: la cobertura SCTR integra el payload y la huella.
      // Assert: comprobar el resultado y las interacciones.
      expect(sinSctr.entrada.sctr_salud).toBe(false);
      expect(conSctr.entrada.sctr_salud).toBe(true);
      expect(conSctr.entrada.sctr_salud_tasa).toBe('0.63');
      expect(sinSctr.hash).not.toBe(conSctr.hash);
    } finally {
      for (const clave of Object.keys(datos)) delete datos[clave];
      Object.assign(datos, original);
    }
  });

  it('Debe tomar la primera jornada asignada dentro del mes cuando el alta es a mitad de período', async () => {
    // Arrange: el colaborador ingresó el 2026-09-15 y su primera jornada rige desde ese día.
    const horario = ['LUN', 'MAR', 'MIE', 'JUE', 'VIE'].map((dia) => ({
      dia,
      laborable: true,
      entrada: '08:00',
      salida: '17:00',
      inicio_descanso: '12:00',
      fin_descanso: '13:00',
    }));
    jest.mocked(cargarFuentesPlanilla).mockResolvedValue({
      incidencia,
      empleado,
      financiero,
      contexto: {
        periodo: '2026-09',
        jornadas: [
          {
            desde: '2026-09-15',
            horario,
            tolerancia_minutos: 10,
            politica_tolerancia: 'COMPLETA',
            minutos_semana: 2400,
          },
        ],
      },
    } as never);

    // Act: preparar la planilla del mes del ingreso.
    const resultado = await prepararPlanilla(tx, 'empleado', '2026-09');

    // Assert: no exige una jornada previa al día 1 y usa la primera del mes.
    expect(resultado.entrada.horas_semanales_pactadas).toBe('40');
    expect(resultado.entrada.dias_laborables_semana).toBe(5);
    expect(resultado.entrada.horas_diarias).toBe('8');
  });
});
