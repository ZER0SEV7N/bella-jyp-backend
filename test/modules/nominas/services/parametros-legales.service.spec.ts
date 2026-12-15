import { ParametrosLegalesService } from '@/modules/nomina/services/parametros-legales.service';

// Prueba aislada: Arrange prepara mocks; Act ejecuta; Assert verifica el comportamiento.
describe('ParametrosLegalesService', () => {
  const prisma = {
      parametro_legal: { findMany: jest.fn() },
      comisiones_afp: { findMany: jest.fn() },
    },
    redis = {
      get: jest.fn(),
      set: jest.fn(),
      scan: jest.fn(),
      del: jest.fn(),
    };
  const caso = new ParametrosLegalesService(prisma as never, redis as never);
  const fecha = new Date('2026-09-01');
  beforeEach(() => jest.resetAllMocks());
  it('Debe usar el decimal de caché sin consultar PostgreSQL', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    redis.get.mockResolvedValue('0.09');
    // Act: ejecutar una única operación del componente.
    const r = await caso.obtenerDecimal(' essalud_pct ', fecha);
    // Assert: comprobar resultado, efectos y reglas de negocio.
    expect(r.toString()).toBe('0.09');
    expect(prisma.parametro_legal.findMany).not.toHaveBeenCalled();
  });
  it('Debe continuar con PostgreSQL si Redis está caído', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    redis.get.mockRejectedValue(new Error('sin Redis'));
    prisma.parametro_legal.findMany.mockResolvedValue([
      {
        valor: '0.13',
        vigente_desde: new Date('2026-01-01'),
        vigente_hasta: new Date('2026-12-31'),
      },
    ]);
    // Act: ejecutar una única operación del componente.
    const r = await caso.obtenerValor('ONP_PCT', fecha);
    // Assert: comprobar resultado, efectos y reglas de negocio.
    expect(r).toBe(0.13);
    expect(redis.set).toHaveBeenCalledWith(
      'payroll:config:ONP_PCT:2026-09-01',
      '0.13',
      'EX',
      86400
    );
  });
  it('Debe rechazar vigencias superpuestas', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    redis.get.mockResolvedValue(null);
    prisma.parametro_legal.findMany.mockResolvedValue([
      {
        valor: '1',
        vigente_desde: new Date('2026-01-01'),
        vigente_hasta: null,
      },
      {
        valor: '2',
        vigente_desde: new Date('2026-06-01'),
        vigente_hasta: null,
      },
    ]);
    // Act: ejecutar una única operación del componente.
    const r = caso.obtenerDecimal('UIT', fecha);
    // Assert: comprobar resultado, efectos y reglas de negocio.
    await expect(r).rejects.toThrow('superpuestas');
  });
  it('Debe informar la falta de configuración', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    redis.get.mockResolvedValue(null);
    prisma.parametro_legal.findMany.mockResolvedValue([]);
    // Act: ejecutar una única operación del componente.
    const r = caso.obtenerDecimal('VIDA_LEY_PCT', fecha);
    // Assert: comprobar resultado, efectos y reglas de negocio.
    await expect(r).rejects.toThrow('No existe');
  });
  it('Debe usar el último valor conocido como respaldo si venció el parámetro', async () => {
    // Arrange: la UIT 2026 venció el 31-12-2026 y aún no hay valor 2027 publicado.
    redis.get.mockResolvedValue(null);
    prisma.parametro_legal.findMany.mockResolvedValue([
      {
        valor: '5500',
        vigente_desde: new Date('2026-01-01'),
        vigente_hasta: new Date('2026-12-31'),
      },
    ]);
    // Act: consultar el valor para enero 2027.
    const r = await caso.obtenerDecimal('UIT', new Date('2027-01-15'));
    // Assert: responde con el último valor conocido y no lo cachea para la fecha futura.
    expect(r.toString()).toBe('5500');
    expect(redis.set).not.toHaveBeenCalled();
  });
  it('Debe emitir alerta cuando un parámetro legal o una comisión AFP vence en menos de 30 días', async () => {
    // Arrange: UIT vence el 31-12-2026 (16 días) y una comisión vence el 10-01-2027 (26 días).
    const referencias = new Date('2026-12-15');
    prisma.parametro_legal.findMany.mockResolvedValue([
      {
        codigo: 'UIT',
        nombre: 'Unidad Impositiva Tributaria',
        vigente_hasta: new Date('2026-12-31'),
      },
    ]);
    prisma.comisiones_afp.findMany.mockResolvedValue([
      {
        afp_id: 'afp-integra',
        periodo_final: new Date('2027-01-10'),
        tipo_afp: { nombre: 'AFP Integra' },
      },
    ]);
    // Act: consultar alertas con 30 días de umbral.
    const r = await caso.obtenerAlertasVencimiento(30, referencias);
    // Assert: devuelve la bandera activa y ambos vencimientos ordenados por urgencia.
    expect(r.tiene_alertas).toBe(true);
    expect(r.fecha_referencia).toBe('2026-12-15');
    expect(r.dias_umbral).toBe(30);
    expect(r.alertas).toEqual([
      {
        tipo: 'PARAMETRO_LEGAL',
        codigo: 'UIT',
        nombre: 'Unidad Impositiva Tributaria',
        vigente_hasta: '2026-12-31',
        dias_restantes: 16,
      },
      {
        tipo: 'COMISION_AFP',
        codigo: 'afp-integra',
        nombre: 'AFP Integra',
        vigente_hasta: '2027-01-10',
        dias_restantes: 26,
      },
    ]);
    expect(prisma.parametro_legal.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          vigente_hasta: {
            gte: new Date('2026-12-15'),
            lt: new Date('2027-01-14'),
          },
        },
      })
    );
  });
  it('Debe informar que no hay alertas cuando no existen vencimientos próximos', async () => {
    // Arrange: ambas consultas devuelven listas vacías.
    prisma.parametro_legal.findMany.mockResolvedValue([]);
    prisma.comisiones_afp.findMany.mockResolvedValue([]);
    // Act: consultar alertas con la fecha por defecto del servicio.
    const r = await caso.obtenerAlertasVencimiento(30, new Date('2026-12-15'));
    // Assert: la bandera queda desactivada y no se listan alertas.
    expect(r.tiene_alertas).toBe(false);
    expect(r.alertas).toEqual([]);
  });
  it('Debe invalidar todas las páginas de caché', async () => {
    // Arrange: preparar el escenario y los datos ficticios.
    redis.scan
      .mockResolvedValueOnce(['8', ['clave1']])
      .mockResolvedValueOnce(['0', ['clave2']]);
    // Act: ejecutar una única operación del componente.
    await caso.invalidarCache(' onp_pct ');
    // Assert: comprobar resultado, efectos y reglas de negocio.
    expect(redis.del.mock.calls).toEqual([['clave1'], ['clave2']]);
  });
});
