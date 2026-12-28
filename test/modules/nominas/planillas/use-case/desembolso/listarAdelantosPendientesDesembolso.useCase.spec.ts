import { ListarDesembolsosQuerySchema } from '@/modules/nomina/planillas/schemas/listar-desembolsos.schema';
import { ListarAdelantosPendientesDesembolsoUseCase } from '@/modules/nomina/planillas/use-case/desembolso/listarAdelantosPendientesDesembolso.useCase';

// * Pruebas unitarias del listado de adelantos pendientes y entregados (PLA-F9 / PLA-M12).
describe('ListarAdelantosPendientesDesembolsoUseCase', () => {
  const prisma = {
    solicitud: { findMany: jest.fn(), count: jest.fn() },
    $queryRaw: jest.fn(),
  };
  const useCase = new ListarAdelantosPendientesDesembolsoUseCase(
    prisma as never
  );

  const solicitudPendiente = {
    id: 'solicitud-1',
    codigo: 'AD-001',
    empleado_id: 'empleado-1',
    monto: { toString: () => '500.0000' },
    fecha_limite: null,
    created_at: new Date('2026-11-01T00:00:00Z'),
    empleados: {
      nombre: 'Carlos',
      apellido: 'Mendoza',
      nro_documento: '72345678',
    },
    desembolso: null,
  };

  const solicitudEntregada = {
    ...solicitudPendiente,
    id: 'solicitud-2',
    codigo: 'AD-002',
    desembolso: {
      id: 'desembolso-1',
      fecha: new Date('2026-11-10T00:00:00.000Z'),
      periodo_descuento: '2026-12',
      referencia: 'OP-998877',
      usuario_id: 'usuario-contador',
      created_at: new Date('2026-11-10T15:00:00.000Z'),
      anulado_en: new Date('2026-11-12T09:00:00.000Z'),
      motivo_anulacion: 'Entrega registrada con período incorrecto.',
      usuario: {
        id: 'usuario-contador',
        email: 'contador@jyp.pe',
        empleados: { nombre: 'Rosa', apellido: 'Díaz' },
      },
      anulador: {
        id: 'usuario-admin',
        email: 'admin@jyp.pe',
        empleados: { nombre: 'Luis', apellido: 'Torres' },
      },
    },
  };

  beforeEach(() => jest.clearAllMocks());

  it('Debe listar por defecto los adelantos POR_PAGAR paginados y mapear el colaborador', async () => {
    // Arrange
    prisma.solicitud.count.mockResolvedValue(1);
    prisma.solicitud.findMany.mockResolvedValue([solicitudPendiente]);

    // Act
    const resultado = await useCase.execute();

    // Assert: filtro de pendientes, paginación y campos de entrega en null.
    expect(prisma.solicitud.count).toHaveBeenCalledWith({
      where: {
        tipo: 'ADELANTO_SUELDO',
        estado: 'APROBADA',
        deleted_at: null,
        desembolso: { is: null },
      },
    });
    expect(prisma.solicitud.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 0,
        take: 20,
        orderBy: { created_at: 'desc' },
      })
    );
    expect(resultado).toEqual({
      data: [
        expect.objectContaining({
          id: 'solicitud-1',
          codigo: 'AD-001',
          colaborador: 'Carlos Mendoza',
          nro_documento: '72345678',
          estado: 'POR_PAGAR',
          desembolso_id: null,
          fecha_entrega: null,
          anulado: false,
          registrado_por: null,
        }),
      ],
      meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    });
  });

  it('Debe listar entregados con fecha, referencia, mes, registrador y trazabilidad de anulación (PLA-M12)', async () => {
    // Arrange: entrega anulada del período 2026-12 que coincide con la búsqueda.
    prisma.solicitud.count.mockResolvedValue(1);
    prisma.solicitud.findMany.mockResolvedValue([solicitudEntregada]);
    prisma.$queryRaw.mockResolvedValue([{ id: 'empleado-1' }]);

    // Act
    const resultado = await useCase.execute({
      estado: 'ENTREGADO',
      periodo_descuento: '2026-12',
      search: 'Núñez Demo',
      page: 2,
      limit: 10,
    });

    // Assert: filtros combinados y trazabilidad completa de la entrega.
    expect(prisma.$queryRaw.mock.calls[0][0].values).toEqual([
      '%nunez%',
      '%demo%',
    ]);
    expect(prisma.solicitud.count).toHaveBeenCalledWith({
      where: {
        tipo: 'ADELANTO_SUELDO',
        estado: 'APROBADA',
        deleted_at: null,
        desembolso: { is: { periodo_descuento: '2026-12' } },
        empleado_id: { in: ['empleado-1'] },
      },
    });
    expect(prisma.solicitud.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 10, take: 10 })
    );
    expect(resultado.data[0]).toEqual(
      expect.objectContaining({
        estado: 'ENTREGADO',
        desembolso_id: 'desembolso-1',
        referencia: 'OP-998877',
        periodo_descuento: '2026-12',
        registrado_por: {
          id: 'usuario-contador',
          email: 'contador@jyp.pe',
          nombre_completo: 'Rosa Díaz',
        },
        anulado: true,
        anulado_por: {
          id: 'usuario-admin',
          email: 'admin@jyp.pe',
          nombre_completo: 'Luis Torres',
        },
        motivo_anulacion: 'Entrega registrada con período incorrecto.',
      })
    );
    expect(resultado.meta).toEqual({
      total: 1,
      page: 2,
      limit: 10,
      totalPages: 1,
    });
  });

  it('Debe filtrar entregados sin anulación como no anulados', async () => {
    // Arrange: entrega vigente sin datos de anulación.
    prisma.solicitud.count.mockResolvedValue(1);
    prisma.solicitud.findMany.mockResolvedValue([
      {
        ...solicitudEntregada,
        desembolso: {
          ...solicitudEntregada.desembolso,
          anulado_en: null,
          motivo_anulacion: null,
          anulador: null,
        },
      },
    ]);

    // Act
    const resultado = await useCase.execute({ estado: 'ENTREGADO' });

    // Assert
    expect(prisma.solicitud.count).toHaveBeenCalledWith({
      where: {
        tipo: 'ADELANTO_SUELDO',
        estado: 'APROBADA',
        deleted_at: null,
        desembolso: { isNot: null },
      },
    });
    expect(resultado.data[0]).toEqual(
      expect.objectContaining({
        anulado: false,
        anulado_en: null,
        anulado_por: null,
        motivo_anulacion: null,
      })
    );
  });

  it('Debe aplicar el filtro de período de descuento aunque el estado sea POR_PAGAR', async () => {
    // Arrange
    prisma.solicitud.count.mockResolvedValue(0);
    prisma.solicitud.findMany.mockResolvedValue([]);

    // Act
    const resultado = await useCase.execute({
      estado: 'POR_PAGAR',
      periodo_descuento: '2026-12',
    });

    // Assert: un pendiente no tiene desembolso, por lo que el filtro deja el resultado vacío.
    expect(prisma.solicitud.count).toHaveBeenCalledWith({
      where: {
        tipo: 'ADELANTO_SUELDO',
        estado: 'APROBADA',
        deleted_at: null,
        desembolso: { is: { periodo_descuento: '2026-12' } },
      },
    });
    expect(resultado.data).toEqual([]);
  });

  it('Debe validar el esquema de filtros y sus defaults', () => {
    // Arrange
    const base = ListarDesembolsosQuerySchema.parse({});
    const filtrado = ListarDesembolsosQuerySchema.parse({
      estado: 'ENTREGADO',
      periodo_descuento: '2026-12',
      search: '  Ana ',
      page: '2',
      limit: '10',
    });
    const estadoInvalido = ListarDesembolsosQuerySchema.safeParse({
      estado: 'ANULADO',
    });

    // Act y Assert
    expect(base).toMatchObject({ estado: 'POR_PAGAR', page: 1, limit: 20 });
    expect(filtrado).toMatchObject({
      estado: 'ENTREGADO',
      search: 'Ana',
      page: 2,
      limit: 10,
    });
    expect(estadoInvalido.success).toBe(false);
  });
});
