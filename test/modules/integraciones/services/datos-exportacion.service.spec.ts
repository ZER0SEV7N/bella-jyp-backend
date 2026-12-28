import { DatosExportacionService } from '@/modules/integraciones/services/datos-exportacion.service';
import { CryptoUtil } from '@/common/utils/crypto.util';

// Prueba aislada: Arrange prepara mocks; Act ejecuta; Assert verifica el comportamiento.
describe('DatosExportacionService', () => {
  const prisma = {
    integracionTrabajo: { findUnique: jest.fn() },
    historial_planillas: { findUnique: jest.fn() },
    incidencias_mes: { findUnique: jest.fn() },
  };
  const caso = new DatosExportacionService(prisma as never);

  beforeAll(() => {
    process.env.FINANCIAL_DATA_ENCRYPTION_KEY =
      'cifrado-exclusivo-pruebas-exportacion-2026';
  });

  beforeEach(() => jest.clearAllMocks());

  it('Debe garantizar que no entrega datos a un ejecutor sin concesión', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    prisma.integracionTrabajo.findUnique.mockResolvedValue({
      estado: 'PROCESANDO',
      ejecucion_id: 'titular',
    });
    // Act: ejecutar una única operación del componente.
    const r = caso.pagina('job', 0, 'otro');
    // Assert: comprobar resultado, efectos y reglas de negocio.
    await expect(r).rejects.toThrow('concesión');
    expect(prisma.historial_planillas.findUnique).not.toHaveBeenCalled();
  });

  it('Debe terminar una página vacía sin consultar planillas ajenas', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    prisma.integracionTrabajo.findUnique.mockResolvedValue({
      estado: 'PROCESANDO',
      ejecucion_id: 'titular',
      planilla_ids: [],
    });
    // Act: ejecutar una única operación del componente.
    const r = await caso.pagina('job', 0, 'titular');
    // Assert: comprobar resultado, efectos y reglas de negocio.
    expect(r).toEqual({ filas: [], siguiente: null });
  });

  it('Debe descifrar el CUSPP antes de entregar la fila de exportación', async () => {
    // Arrange: CUSPP cifrado en la ficha financiera, como lo guarda FIN-F1.
    const planillaId = '018f4a7c-0000-7000-8000-000000000101';
    const empleadoId = '018f4a7c-0000-7000-8000-000000000202';
    const actualizado = new Date('2026-11-01T00:00:00.000Z');
    prisma.integracionTrabajo.findUnique.mockResolvedValue({
      estado: 'PROCESANDO',
      ejecucion_id: 'titular',
      planilla_ids: [planillaId],
      creado_en: new Date('2026-12-01T00:00:00.000Z'),
    });
    prisma.historial_planillas.findUnique.mockResolvedValue({
      id: planillaId,
      empleado_id: empleadoId,
      periodo: '2026-09',
      estado: 'CONGELADO',
      incidencia_version: 1,
      snapshot_calculo: {
        empresa: {
          nombreEmpresa: 'EMPRESA DEMO',
          ruc: '20000000001',
          direccion: 'Domicilio ficticio',
        },
        cabecera: {
          nombre_completo: 'Ana Pérez',
          nro_documento: '12345678',
          area: 'Producción',
          cargo: 'Operaria',
          dias_laborados: 30,
          asignacion_familiar: false,
          regimen_pension: 'AFP',
        },
        resultado: { neto_a_pagar: '1000.00' },
        entrada: { regimen: 'AFP' },
      },
      empleados: {
        id: empleadoId,
        nombre: 'Ana',
        apellido: 'Pérez',
        apellido_paterno: 'Pérez',
        apellido_materno: 'Gómez',
        nro_documento: '12345678',
        email: 'ana.perez@example.com',
        fecha_inicio: new Date('2026-01-01T00:00:00.000Z'),
        fecha_cese: null,
        updated_at: actualizado,
        tipo_documento: { tipo_documento: 'DNI' },
        dato_financiero: {
          cuspp: CryptoUtil.encrypt('123456ABCDEF'),
          nro_cuenta_sueldo: CryptoUtil.encrypt('12345678901234567890'),
          cci_sueldo: CryptoUtil.encrypt('00212345678901234567'),
          tipo_cuenta_sueldo: 'AHORROS',
          banco_sueldo: { nombre: 'BCP' },
          updated_at: actualizado,
        },
      },
    });
    prisma.incidencias_mes.findUnique.mockResolvedValue({
      version: 1,
      minutos_extras_25: 0,
      minutos_extras_35: 0,
      detalle: {
        dias: [{ minutos_trabajados: 480, minutos_extra_observados: 0 }],
      },
    });

    // Act
    const pagina = await caso.pagina('job', 0, 'titular');

    // Assert: el CUSPP viaja en claro y los demás montos conservan su valor.
    expect(pagina.filas).toHaveLength(1);
    expect(pagina.filas[0].cuspp).toBe('123456ABCDEF');
    expect(pagina.filas[0].cuenta).toBe('12345678901234567890');
    expect(pagina.filas[0].cci).toBe('00212345678901234567');
    expect(pagina.filas[0].tipo_cuenta_sueldo).toBe('AHORROS');
    expect(pagina.filas[0].apellido_paterno).toBe('Pérez');
    expect(pagina.filas[0].apellido_materno).toBe('Gómez');
    expect(pagina.filas[0].minutos_ordinarios).toBe(480);
  });

  it('Debe conservar un CUSPP en texto plano para bases antiguas', async () => {
    // Arrange: valor legado sin prefijo de cifrado.
    const planillaId = '018f4a7c-0000-7000-8000-000000000101';
    const empleadoId = '018f4a7c-0000-7000-8000-000000000202';
    const actualizado = new Date('2026-11-01T00:00:00.000Z');
    prisma.integracionTrabajo.findUnique.mockResolvedValue({
      estado: 'PROCESANDO',
      ejecucion_id: 'titular',
      planilla_ids: [planillaId],
      creado_en: new Date('2026-12-01T00:00:00.000Z'),
    });
    prisma.historial_planillas.findUnique.mockResolvedValue({
      id: planillaId,
      empleado_id: empleadoId,
      periodo: '2026-09',
      estado: 'CONGELADO',
      incidencia_version: 1,
      snapshot_calculo: {
        empresa: {
          nombreEmpresa: 'EMPRESA DEMO',
          ruc: '20000000001',
          direccion: 'Domicilio ficticio',
        },
        cabecera: {
          nombre_completo: 'Ana Pérez',
          nro_documento: '12345678',
          area: 'Producción',
          cargo: 'Operaria',
          dias_laborados: 30,
          asignacion_familiar: false,
          regimen_pension: 'AFP',
        },
        resultado: { neto_a_pagar: '1000.00' },
        entrada: { regimen: 'AFP' },
      },
      empleados: {
        id: empleadoId,
        nombre: 'Ana',
        apellido: 'Pérez',
        nro_documento: '12345678',
        email: 'ana.perez@example.com',
        fecha_inicio: new Date('2026-01-01T00:00:00.000Z'),
        fecha_cese: null,
        updated_at: actualizado,
        tipo_documento: { tipo_documento: 'DNI' },
        dato_financiero: {
          cuspp: '123456ABCDEF',
          nro_cuenta_sueldo: null,
          cci_sueldo: null,
          banco_sueldo: null,
          updated_at: actualizado,
        },
      },
    });
    prisma.incidencias_mes.findUnique.mockResolvedValue({
      version: 1,
      minutos_extras_25: 0,
      minutos_extras_35: 0,
      detalle: {
        dias: [{ minutos_trabajados: 480, minutos_extra_observados: 0 }],
      },
    });

    // Act
    const pagina = await caso.pagina('job', 0, 'titular');

    // Assert
    expect(pagina.filas[0].cuspp).toBe('123456ABCDEF');
    expect(pagina.filas[0].cuenta).toBeNull();
  });
});
