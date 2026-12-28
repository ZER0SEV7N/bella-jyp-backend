import { Prisma } from '@prisma/client';
import {
  construirCabeceraPlanilla,
  construirEmpresaPlanilla,
  construirEntradaPlanilla,
  construirFuentesPlanilla,
} from '@/modules/nomina/planillas/helpers/preparar-entrada-planilla.helper';
import { horario } from '../../../../fixtures/motores.fixture';

describe('preparar-entrada-planilla.helper', () => {
  const parametros = {
    RMV: '1230',
    UIT: '5500',
    ESSALUD_PCT: '0.09',
    ONP_PCT: '0.13',
    VIDA_LEY_PCT: '0.0053',
  };
  const empleado = {
    nombre: 'Ana',
    apellido: 'Ramos',
    nro_documento: '09900001',
    asig_familiar: true,
    cargo: { nombre: 'Analista' },
    area: { nombre: 'Tecnología' },
  };
  const financiero = {
    sueldo_basico: new Prisma.Decimal(1500),
    tipo_comision: 'FLUJO',
    regimen_salud: 'ESSALUD_REGULAR',
    eps_costo_adicional: new Prisma.Decimal(0),
    sctr_salud: true,
    sctr_salud_condicion: 'PUBLICO',
    sctr_salud_entidad: 'ESSALUD',
    sctr_salud_tasa: new Prisma.Decimal('0.015'),
    sctr_pension: true,
    sctr_pension_condicion: 'PRIVADO',
    sctr_pension_entidad: 'RIMAC',
    sctr_pension_tasa: new Prisma.Decimal('0.01'),
  };
  const incidencia = {
    dias_vinculo: 30,
    dias_trabajados: 28,
    faltas: 1,
    dias_sin_goce: 1,
    minutos_tardanza: 10,
    minutos_salida_anticipada: 5,
    minutos_sin_goce: 15,
    minutos_extras_25: 60,
    minutos_extras_35: 30,
    minutos_nocturnos: null,
    dias_descanso_pagados: null,
    version: 3,
    fuente_hash: 'huella-asistencia',
  };
  const contexto = {
    periodo: '2026-09',
    jornadas: [{ desde: '2026-09-01', horario, minutos_semana: 2400, id: 'j' }],
  };
  const comision = {
    aporte_obligatorio: new Prisma.Decimal('0.1'),
    prima_seguro: new Prisma.Decimal('0.017'),
    comision_sobre_ra: new Prisma.Decimal('0.012'),
    comision_flujo_mixta: null,
    remuneracion_maxima_asegurable: new Prisma.Decimal(12000),
  };
  const datosEntrada = {
    periodo: '2026-09',
    empleadoId: 'empleado-1',
    empleado,
    financiero,
    incidencia,
    contexto,
    valores: parametros,
    esOnp: false,
    comision,
    mesesGratificacion: 0,
    ingresos: new Prisma.Decimal(100),
    retenciones: new Prisma.Decimal(20),
    cerradas: [],
    adelantos: new Prisma.Decimal(50),
    bono: new Prisma.Decimal(0),
    autorizado: new Prisma.Decimal(0),
    dso: new Prisma.Decimal(75),
    regimenLaboral: 'GENERAL',
    saludMicroempresa: 'SIS_MYPE',
  };

  describe('construirEntradaPlanilla', () => {
    it('Debe ensamblar la entrada con jornada, SCTR y comisión AFP', () => {
      // Arrange: colaborador AFP con jornada uniforme de ocho horas.
      // Act: construir la entrada del motor.
      const entrada = construirEntradaPlanilla(datosEntrada as never);

      // Assert: convierte decimales y conserva los datos del período.
      expect(entrada).toMatchObject({
        periodo: '2026-09',
        empleado_id: 'empleado-1',
        sueldo_basico: '1500',
        asignacion_familiar: true,
        horas_diarias: '8',
        horas_semanales_pactadas: '40',
        dias_laborables_semana: 5,
        regimen: 'AFP',
        tipo_comision: 'FLUJO',
        regimen_salud: 'ESSALUD_REGULAR',
        eps_adicional: '0',
        sctr_salud: true,
        sctr_salud_condicion: 'PUBLICO',
        sctr_salud_tasa: '0.015',
        sctr_pension: true,
        sctr_pension_condicion: 'PRIVADO',
        sctr_pension_tasa: '0.01',
        descuento_dso: '75',
        meses_gratificacion: 0,
      });
      expect(entrada.afp).toEqual({
        aporte: '0.1',
        prima: '0.017',
        flujo: '0.012',
        flujo_mixta: null,
        tope_seguro: '12000',
      });
      expect(entrada.parametros).toEqual(parametros);
    });

    it('Debe usar ONP y valores neutros cuando faltan SCTR, comisión y DSO', () => {
      // Arrange: régimen ONP sin comisión AFP ni descuentos opcionales.
      const datos = {
        ...datosEntrada,
        esOnp: true,
        comision: undefined,
        dso: null,
        financiero: {
          ...financiero,
          sctr_salud: undefined,
          sctr_pension: undefined,
          sctr_salud_tasa: undefined,
          sctr_pension_tasa: undefined,
        },
      };

      // Act: construir la entrada del motor.
      const entrada = construirEntradaPlanilla(datos as never);

      // Assert: no inventa aportes AFP ni SCTR.
      expect(entrada.regimen).toBe('ONP');
      expect(entrada.afp).toBeNull();
      expect(entrada.sctr_salud).toBe(false);
      expect(entrada.sctr_pension).toBe(false);
      expect(entrada.sctr_salud_tasa).toBe('0');
      expect(entrada.sctr_pension_tasa).toBe('0');
      expect(entrada.descuento_dso).toBeNull();
      expect(entrada.minutos_nocturnos).toBe(0);
      expect(entrada.dias_descanso_pagados).toBe(0);
    });
  });

  describe('construirCabeceraPlanilla', () => {
    it('Debe unir nombre y apellido sin espacios sobrantes', () => {
      // Arrange: empleado con apellido presente.
      // Act: construir la cabecera de la boleta.
      const cabecera = construirCabeceraPlanilla(
        empleado as never,
        incidencia as never,
        'AFP'
      );

      // Assert: resume los datos visibles de la boleta.
      expect(cabecera).toEqual({
        nombre_completo: 'Ana Ramos',
        nro_documento: '09900001',
        cargo: 'Analista',
        area: 'Tecnología',
        asignacion_familiar: true,
        dias_laborados: 28,
        regimen_pension: 'AFP',
      });
    });
  });

  describe('construirEmpresaPlanilla', () => {
    it('Debe leer los datos de la empresa desde el entorno', () => {
      // Arrange: variables de entorno configuradas para la empresa.
      const anterior = { ...process.env };
      process.env.EMPRESA_NOMBRE = 'JyP SAC';
      process.env.EMPRESA_RUC = '20123456789';
      process.env.EMPRESA_DIRECCION = 'Lima';

      try {
        // Act: construir los datos de la empresa.
        const empresa = construirEmpresaPlanilla('GENERAL', 'SIS_MYPE');

        // Assert: refleja la configuración y el régimen solicitado.
        expect(empresa).toEqual({
          nombreEmpresa: 'JyP SAC',
          ruc: '20123456789',
          direccion: 'Lima',
          regimen_laboral: 'GENERAL',
          salud_microempresa: 'SIS_MYPE',
        });
      } finally {
        process.env = anterior;
      }
    });

    it('Debe priorizar la configuración recibida de la empresa sobre el entorno', () => {
      // Arrange: configuración persistida y variables de entorno distintas.
      const anterior = { ...process.env };
      process.env.EMPRESA_NOMBRE = 'ENTORNO SAC';
      process.env.EMPRESA_RUC = '20111111111';
      process.env.EMPRESA_DIRECCION = 'Otra dirección';

      try {
        // Act
        const empresa = construirEmpresaPlanilla('MICROEMPRESA', 'SIS_MYPE', {
          razon_social: 'J&P PERIFERICOS SAC',
          ruc: '20545122520',
          direccion: 'Jr. Emilio Fernández 160',
        });

        // Assert
        expect(empresa).toEqual({
          nombreEmpresa: 'J&P PERIFERICOS SAC',
          ruc: '20545122520',
          direccion: 'Jr. Emilio Fernández 160',
          regimen_laboral: 'MICROEMPRESA',
          salud_microempresa: 'SIS_MYPE',
        });
      } finally {
        process.env = anterior;
      }
    });

    it('Debe devolver null cuando la empresa no está configurada', () => {
      // Arrange: variables de entorno ausentes.
      const anterior = { ...process.env };
      delete process.env.EMPRESA_NOMBRE;
      delete process.env.EMPRESA_RUC;
      delete process.env.EMPRESA_DIRECCION;

      try {
        // Act: construir los datos de la empresa.
        const empresa = construirEmpresaPlanilla('MICROEMPRESA', 'SIS_MYPE');

        // Assert: no inventa datos de la empresa.
        expect(empresa.nombreEmpresa).toBeNull();
        expect(empresa.ruc).toBeNull();
        expect(empresa.direccion).toBeNull();
      } finally {
        process.env = anterior;
      }
    });
  });

  describe('construirFuentesPlanilla', () => {
    it('Debe serializar las fuentes que participan en la huella', () => {
      // Arrange: parámetros, comisiones, desembolsos y novedades con decimales.
      const entrada = construirEntradaPlanilla(datosEntrada as never);
      const cabecera = construirCabeceraPlanilla(
        empleado as never,
        incidencia as never,
        'AFP'
      );
      const empresa = construirEmpresaPlanilla('GENERAL', 'SIS_MYPE');
      const datos = {
        entrada,
        cabecera,
        empresa,
        incidencia,
        parametros: [{ id: 'param-1', valor: new Prisma.Decimal(1230) }],
        comisiones: [{ id: 'comision-1' }],
        pagos: [{ id: 'pago-1' }],
        aprobadas: [
          {
            id: 'novedad-1',
            version: 2,
            tipo: 'DSO',
            monto: new Prisma.Decimal(75),
          },
        ],
        regimenLaboral: 'GENERAL',
        saludMicroempresa: 'SIS_MYPE',
      };

      // Act: construir la huella de fuentes.
      const fuentes = construirFuentesPlanilla(datos as never);

      // Assert: normaliza todos los valores a texto estable.
      expect(fuentes.parametros).toEqual([{ id: 'param-1', valor: '1230' }]);
      expect(fuentes.comisiones).toEqual(['comision-1']);
      expect(fuentes.desembolsos).toEqual(['pago-1']);
      expect(fuentes.novedades).toEqual([
        { id: 'novedad-1', version: 2, tipo: 'DSO', monto: '75' },
      ]);
      expect(fuentes.incidencia_version).toBe(3);
      expect(fuentes.asistencia_hash).toBe('huella-asistencia');
      expect(fuentes.regimen_laboral).toBe('GENERAL');
      expect(fuentes.salud_microempresa).toBe('SIS_MYPE');
    });
  });
});
