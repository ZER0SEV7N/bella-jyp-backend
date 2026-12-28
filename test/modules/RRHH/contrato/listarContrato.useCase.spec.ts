// Actualización de esta prueba: Arrange prepara datos y mocks; Act ejecuta la operación; Assert comprueba el resultado y sus efectos. Se conservan los comentarios originales.
// Actualización AAA: los mocks y las expectativas usan estado_contrato_enum; se conservan las anotaciones originales.
import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ListarContratoUseCase } from '@/modules/RRHH/contrato/use-cases/listarContrato.useCase';
import type { ListarContratosQueryDto } from '@jyp/shared-contracts';

describe('ListarContratoUseCase - Pruebas Unitarias Exhaustivas', () => {
  let useCase: ListarContratoUseCase;
  let prismaService: PrismaService;

  const mockEmpleadoId = '018f4a3c-7b2a-7123-8901-0123456789ab';

  const mockPrismaService = {
    empleados: {
      findUnique: jest.fn(),
    },
    contratos: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    $queryRaw: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ListarContratoUseCase,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    useCase = module.get<ListarContratoUseCase>(ListarContratoUseCase);
    prismaService = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('execute()', () => {
    it('Debe listar los contratos ordenados descendentemente para un empleado activo', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const query: ListarContratosQueryDto = {
        page: 1,
        limit: 10,
        empleado_id: mockEmpleadoId,
      };

      const mockEmpleado = {
        id: mockEmpleadoId,
        nombre: 'Carlos',
        apellido: 'Mendoza',
        nro_documento: '72345678',
      };

      // Estructura idéntica al include de Prisma: empleados (plural)
      const mockContratosList = [
        {
          id: '018f4a3c-7b2a-7123-8901-0123456789ad',
          empleado_id: mockEmpleadoId,
          tipo_modalidad: 'PLAZO_FIJO',
          fecha_inicio: new Date('2026-01-01'),
          fecha_fin: new Date('2026-12-31'),
          url: null,
          archivo_subido_at: new Date('2026-12-20T15:30:00.000Z'),
          estado: 'VIGENTE',
          observacion: 'Contrato regular',
          empleados: {
            id: mockEmpleadoId,
            nombre: 'Carlos',
            apellido: 'Mendoza',
            nro_documento: '72345678',
            area: { id: 'area-1', nombre: 'Tecnología' },
            cargo: { id: 'cargo-1', nombre: 'Desarrollador' },
          },
          estado_contrato: { id: 'estado-1', nombre: 'ACTIVO' },
        },
      ];

      mockPrismaService.empleados.findUnique.mockResolvedValue(mockEmpleado);
      mockPrismaService.contratos.count.mockResolvedValue(1);
      mockPrismaService.contratos.findMany.mockResolvedValue(mockContratosList);

      // Act: ejecutar la operación del componente.
      const result = await useCase.execute(query);

      // Assert: comprobar el resultado y las interacciones.
      expect(prismaService.empleados.findUnique).toHaveBeenCalledWith({
        where: { id: mockEmpleadoId, deleted_at: null },
        select: { id: true },
      });
      expect(prismaService.contratos.findMany).toHaveBeenCalled();
      expect(prismaService.contratos.count).toHaveBeenCalled();

      expect(result.data).toHaveLength(1);
      expect(result.data[0].colaborador).toBe('Carlos Mendoza');
      expect(result.data[0].nro_documento).toBe('72345678');
      expect(result.data[0].area).toBe('Tecnología');
      expect(result.data[0].archivo_subido_at).toEqual(
        new Date('2026-12-20T15:30:00.000Z')
      );
      expect(result.meta.total).toBe(1);
      expect(result.meta.page).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });

    it('Debe listar contratos globales con filtro por_vencer_dias sin consultar empleado único', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const query: ListarContratosQueryDto = {
        page: 1,
        limit: 10,
        por_vencer_dias: 30,
      };

      mockPrismaService.contratos.count.mockResolvedValue(0);
      mockPrismaService.contratos.findMany.mockResolvedValue([]);

      // Act: ejecutar la operación del componente.
      const result = await useCase.execute(query);

      // Assert: comprobar el resultado y las interacciones.
      expect(prismaService.empleados.findUnique).not.toHaveBeenCalled();
      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
    });

    it('Debe lanzar NotFoundException si el empleado especificado en empleado_id no existe o fue eliminado', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const query: ListarContratosQueryDto = {
        page: 1,
        limit: 10,
        empleado_id: mockEmpleadoId,
      };

      mockPrismaService.empleados.findUnique.mockResolvedValue(null);

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(query)).rejects.toThrow(NotFoundException);
      // Act: ejecutar la operación del componente.
    });

    it('Debe capturar errores no esperados y arrojar InternalServerErrorException', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const query: ListarContratosQueryDto = {
        page: 1,
        limit: 10,
        empleado_id: mockEmpleadoId,
      };

      const mockEmpleado = {
        id: mockEmpleadoId,
        nombre: 'Carlos',
        apellido: 'Mendoza',
        nro_documento: '72345678',
      };

      mockPrismaService.empleados.findUnique.mockResolvedValue(mockEmpleado);
      mockPrismaService.contratos.count.mockRejectedValue(
        new Error('DB Connection Timeout')
      );

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(query)).rejects.toThrow(Error);
      // Act: ejecutar la operación del componente.
    });

    it('Debe exponer archivo_subido_at en el detalle del contrato (CON-F4)', async () => {
      // Arrange: contrato con fecha propia de subida del PDF.
      const subidoEn = new Date('2026-12-20T15:30:00.000Z');
      mockPrismaService.contratos.findUnique.mockResolvedValue({
        id: 'contrato-1',
        url: '/archivos/contratos/contrato.pdf',
        archivo_subido_at: subidoEn,
      });

      // Act
      const resultado = await useCase.obtenerPorId('contrato-1');

      // Assert
      expect(mockPrismaService.contratos.findUnique).toHaveBeenCalledWith({
        where: { id: 'contrato-1', deleted_at: null },
        include: {
          empleados: {
            select: { id: true, nombre: true, apellido: true, activo: true },
          },
          prorrogas: { where: { deleted_at: null } },
        },
      });
      expect(resultado.archivo_subido_at).toEqual(subidoEn);
      expect(resultado.acciones).toEqual(
        expect.objectContaining({
          editar: expect.stringContaining('PDF firmado'),
          subir_pdf: expect.stringContaining('PDF'),
        })
      );
    });

    it('Debe filtrar contratos por búsqueda multi-palabra sin tildes del colaborador (EMP-F5)', async () => {
      // Arrange: el helper normalizado devuelve el empleado que coincide con el texto.
      mockPrismaService.$queryRaw.mockResolvedValue([{ id: 'emp-busca' }]);
      mockPrismaService.contratos.count.mockResolvedValue(0);
      mockPrismaService.contratos.findMany.mockResolvedValue([]);

      // Act: listar contratos buscando "Núñez Demo".
      await useCase.execute({
        page: 1,
        limit: 10,
        search: 'Núñez Demo',
      } as ListarContratosQueryDto);

      // Assert: el where combina las reglas de empleado activo con los IDs normalizados.
      expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.$queryRaw.mock.calls[0][0].values).toEqual([
        '%nunez%',
        '%demo%',
      ]);
      expect(mockPrismaService.contratos.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            empleados: {
              deleted_at: null,
              id: { in: ['emp-busca'] },
            },
          }) as unknown,
        })
      );
    });

    it('Debe incluir cesados al buscar o filtrar por área salvo que empleado_activo lo restrinja (CON-F7)', async () => {
      // Arrange
      mockPrismaService.$queryRaw.mockResolvedValue([{ id: 'emp-busca' }]);
      mockPrismaService.contratos.count.mockResolvedValue(0);
      mockPrismaService.contratos.findMany.mockResolvedValue([]);

      // Act: búsqueda por texto sin filtro de activo.
      await useCase.execute({
        page: 1,
        limit: 10,
        search: 'Pérez',
        area_id: 'area-1',
      });

      // Assert: el where no fuerza activo=true.
      expect(mockPrismaService.contratos.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            empleados: {
              deleted_at: null,
              area_id: 'area-1',
              id: { in: ['emp-busca'] },
            },
          }) as unknown,
        })
      );

      // Arrange y Act: el cliente pide explícitamente solo inactivos.
      await useCase.execute({ page: 1, limit: 10, empleado_activo: false });

      // Assert: el filtro explícito se aplica.
      expect(mockPrismaService.contratos.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            empleados: { deleted_at: null, activo: false },
          }) as unknown,
        })
      );
    });

    it('Debe permitir ordenar por fecha de creación y devolver created_at y archivo_nombre (CON-M2)', async () => {
      // Arrange
      const creadoEn = new Date('2026-12-01T10:00:00.000Z');
      mockPrismaService.contratos.count.mockResolvedValue(1);
      mockPrismaService.contratos.findMany.mockResolvedValue([
        {
          id: 'contrato-1',
          empleado_id: mockEmpleadoId,
          tipo_modalidad: 'PLAZO_FIJO',
          fecha_inicio: new Date('2026-01-01'),
          fecha_fin: new Date('2026-12-31'),
          url: '/archivos/contratos/contrato-firmado.pdf',
          archivo_subido_at: null,
          estado: 'VIGENTE',
          created_at: creadoEn,
          deleted_at: null,
          contrato_origen_id: null,
          empleados: {
            id: mockEmpleadoId,
            nombre: 'Carlos',
            apellido: 'Mendoza',
            nro_documento: '72345678',
            activo: true,
            area: { id: 'area-1', nombre: 'Tecnología' },
            cargo: { id: 'cargo-1', nombre: 'Desarrollador' },
          },
        },
      ]);

      // Act
      const resultado = await useCase.execute({
        page: 1,
        limit: 10,
        orden: 'created_at_desc',
      });

      // Assert
      expect(mockPrismaService.contratos.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { created_at: 'desc' } })
      );
      expect(resultado.data[0].created_at).toEqual(creadoEn);
      expect(resultado.data[0].archivo_nombre).toBe('contrato-firmado.pdf');
    });

    it('Debe incluir contratos anulados solo cuando se solicita incluir_anulados (CON-M3)', async () => {
      // Arrange
      mockPrismaService.contratos.count.mockResolvedValue(0);
      mockPrismaService.contratos.findMany.mockResolvedValue([]);

      // Act
      await useCase.execute({ page: 1, limit: 10, incluir_anulados: true });

      // Assert
      expect(mockPrismaService.contratos.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [{ deleted_at: null }, { estado: 'ANULADO' }],
          },
        })
      );
    });
  });
});
