import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RegistrarDesembolsoUseCase } from '@/modules/nomina/planillas/use-case/desembolso/registrarDesembolso.useCase';

jest.mock('@/common/utils/transaccion-auditada.util', () => ({
  transaccionAuditada: jest.fn((p, _a, fn) => fn(p)),
  bloquearEmpleado: jest.fn(),
}));

// Prueba aislada: Arrange prepara mocks; Act ejecuta; Assert verifica el comportamiento.
describe('RegistrarDesembolsoUseCase', () => {
  const actor = {
    id: '019a0000-0002-7000-8000-000000000003',
    ip: '127.0.0.1',
  };
  const prisma = {
    solicitud: { findUnique: jest.fn() },
    empleados: { findUnique: jest.fn() },
    adelanto_desembolso: { findUnique: jest.fn(), create: jest.fn() },
    historial_planillas: { findUnique: jest.fn() },
  };
  const caso = new RegistrarDesembolsoUseCase(prisma as never);
  const dto = {
    solicitud_id: 's',
    fecha: '2026-09-12',
    periodo_descuento: '2026-09',
    referencia: 'Constancia ficticia',
  };

  const solicitudAprobada = (overrides: Record<string, unknown> = {}) => ({
    id: 's',
    empleado_id: 'e',
    estado: 'APROBADA',
    tipo: 'ADELANTO_SUELDO',
    monto: new Prisma.Decimal(100),
    updated_at: new Date('2026-09-10T15:00:00.000Z'),
    empleados: { fecha_inicio: new Date('2026-01-01'), fecha_cese: null },
    ...overrides,
  });

  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-09-20T15:00:00.000Z'));
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.solicitud.findUnique.mockResolvedValue(solicitudAprobada());
    prisma.empleados.findUnique.mockResolvedValue({
      fecha_inicio: new Date('2026-01-01'),
      fecha_cese: null,
    });
    prisma.adelanto_desembolso.findUnique.mockResolvedValue(null);
    prisma.adelanto_desembolso.create.mockResolvedValue({ id: 'desembolso-1' });
    prisma.historial_planillas.findUnique.mockResolvedValue(null);
  });

  it('Debe registrar la entrega cuando cumple fecha aprobada, período y planilla abierta', async () => {
    // Arrange: la aprobación fue el 10-09 y la entrega se registra el 12-09 para descontar en 09.
    // Act
    const resultado = await caso.execute(dto, actor);

    // Assert
    expect(prisma.historial_planillas.findUnique).toHaveBeenCalledWith({
      where: { empleado_id_periodo: { empleado_id: 'e', periodo: '2026-09' } },
      select: { estado: true },
    });
    expect(prisma.adelanto_desembolso.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        solicitud_id: 's',
        empleado_id: 'e',
        periodo_descuento: '2026-09',
        referencia: 'Constancia ficticia',
        usuario_id: actor.id,
      }),
    });
    expect(resultado).toEqual({ id: 'desembolso-1' });
  });

  it('Debe aceptar un período de descuento exactamente 3 meses posterior al mes de entrega', async () => {
    // Arrange: entrega en septiembre y descuento en diciembre (tope permitido).
    // Act
    await expect(
      caso.execute({ ...dto, periodo_descuento: '2026-12' }, actor)
    ).resolves.toEqual({ id: 'desembolso-1' });

    // Assert
    expect(prisma.adelanto_desembolso.create).toHaveBeenCalled();
  });

  it('Debe rechazar una entrega con fecha anterior a la aprobación de la solicitud', async () => {
    // Arrange: aprobada el 10-09-2026 y entregada el 09-09-2026.
    // Act y Assert
    await expect(
      caso.execute({ ...dto, fecha: '2026-09-09' }, actor)
    ).rejects.toThrow(BadRequestException);
    expect(prisma.adelanto_desembolso.create).not.toHaveBeenCalled();
  });

  it('Debe rechazar una entrega con fecha futura respecto de hoy en Lima', async () => {
    // Arrange: hoy en Lima es 20-09-2026.
    // Act y Assert
    await expect(
      caso.execute({ ...dto, fecha: '2026-09-21' }, actor)
    ).rejects.toThrow('El desembolso no puede tener una fecha futura.');
    expect(prisma.solicitud.findUnique).not.toHaveBeenCalled();
  });

  it('Debe rechazar un período de descuento anterior al mes de entrega', async () => {
    // Arrange: entrega en septiembre y descuento en agosto.
    // Act y Assert
    await expect(
      caso.execute({ ...dto, periodo_descuento: '2026-08' }, actor)
    ).rejects.toThrow(
      'El período de descuento no puede ser anterior al mes de entrega.'
    );
    expect(prisma.adelanto_desembolso.create).not.toHaveBeenCalled();
  });

  it('Debe rechazar un período de descuento que exceda el tope de 3 meses', async () => {
    // Arrange: entrega en septiembre y descuento en enero del siguiente año (4 meses).
    // Act y Assert
    await expect(
      caso.execute({ ...dto, periodo_descuento: '2027-01' }, actor)
    ).rejects.toThrow('no puede exceder 3 meses');
    expect(prisma.adelanto_desembolso.create).not.toHaveBeenCalled();
  });

  it('Debe rechazar un período de descuento posterior al mes de cese del colaborador', async () => {
    // Arrange: el colaborador cesó en octubre 2026 y se intenta descontar en noviembre.
    prisma.solicitud.findUnique.mockResolvedValue(
      solicitudAprobada({
        empleados: {
          fecha_inicio: new Date('2026-01-01'),
          fecha_cese: new Date('2026-10-15'),
        },
      })
    );

    // Act y Assert
    await expect(
      caso.execute({ ...dto, periodo_descuento: '2026-11' }, actor)
    ).rejects.toThrow(
      'El período de descuento no puede ser posterior al mes de cese del colaborador.'
    );
    expect(prisma.adelanto_desembolso.create).not.toHaveBeenCalled();
  });

  it.each(['CONGELADO', 'DECLARADO'])(
    'Debe rechazar la entrega si la planilla del período está %s',
    async (estado) => {
      // Arrange: la planilla del período ya fue validada o declarada.
      prisma.historial_planillas.findUnique.mockResolvedValue({ estado });

      // Act y Assert
      await expect(caso.execute(dto, actor)).rejects.toThrow(ConflictException);
      expect(prisma.adelanto_desembolso.create).not.toHaveBeenCalled();
    }
  );

  it('Debe permitir registrar cuando la planilla del período aún no existe y es ABIERTO', async () => {
    // Arrange: sin planilla o con planilla ABIERTO no hay bloqueo por estado.
    prisma.historial_planillas.findUnique.mockResolvedValue({ estado: 'ABIERTO' });

    // Act y Assert
    await expect(caso.execute(dto, actor)).resolves.toEqual({
      id: 'desembolso-1',
    });
  });

  it('Debe garantizar que no permite desembolsar una solicitud pendiente', async () => {
    // Arrange
    prisma.solicitud.findUnique.mockResolvedValue({
      id: 's',
      empleado_id: 'e',
      estado: 'PENDIENTE',
      tipo: 'ADELANTO_SUELDO',
    });

    // Act
    const r = caso.execute(dto, actor);

    // Assert
    await expect(r).rejects.toThrow('aprobada');
    expect(prisma.adelanto_desembolso.create).not.toHaveBeenCalled();
  });

  it('Debe impedir una segunda entrega de dinero para la misma solicitud', async () => {
    // Arrange
    prisma.adelanto_desembolso.findUnique.mockResolvedValue({ id: 'previo' });

    // Act
    const r = caso.execute(dto, actor);

    // Assert
    await expect(r).rejects.toThrow('ya tiene');
    expect(prisma.adelanto_desembolso.create).not.toHaveBeenCalled();
  });
});
