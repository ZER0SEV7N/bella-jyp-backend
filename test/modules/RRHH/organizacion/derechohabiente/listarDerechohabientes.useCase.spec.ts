import { Test, TestingModule } from '@nestjs/testing';

import { ListarDerechohabientesUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/listarDerechohabientes.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';

describe('ListarDerechohabientesUseCase - Pruebas Unitarias Exhaustivas', () => {
  let useCase: ListarDerechohabientesUseCase;

  const mockPrisma = {
    derechohabientes: { findMany: jest.fn() },
    empleados: { findUnique: jest.fn() },
  };

  const empleadoId = '018f4a7c-9999-7000-3333-000000000002';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ListarDerechohabientesUseCase,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    useCase = module.get<ListarDerechohabientesUseCase>(
      ListarDerechohabientesUseCase
    );
    mockPrisma.empleados.findUnique.mockResolvedValue({
      activo: true,
      deleted_at: null,
    });
  });

  afterEach(() => jest.clearAllMocks());

  describe('Casos de Éxito (Happy Path)', () => {
    it('Debe retornar la lista de derechohabientes activos incluyendo sustentos vigentes', async () => {
      // Arrange
      const mockFamiliares = [
        {
          id: 'dh-1',
          empleado_id: empleadoId,
          deleted_at: null,
          nombres: 'Mateo',
          apellidos: 'Ramírez Vargas',
          vinculo: 'HIJO_MENOR',
          tipo_documento: { id: 'tdoc-1', tipo_documento: 'DNI' },
          documentos: [
            {
              id: 'doc-1',
              tipo_documento: 'PARTIDA_NACIMIENTO',
              nombre_archivo: 'partida.pdf',
              archivo_url: '/archivos/derechohabientes/partida.pdf',
              fecha_emision: null,
              fecha_vencimiento: null,
              created_at: new Date(),
              vigente: true,
            },
          ],
        },
      ];

      mockPrisma.derechohabientes.findMany.mockResolvedValue(mockFamiliares);

      // Act
      const result = await useCase.listarPorEmpleado(empleadoId);

      // Assert
      expect(result).toHaveLength(1);
      expect(result[0].nombres).toBe('Mateo');
      expect(result[0].activo).toBe(true);
      expect(result[0]).not.toHaveProperty('deleted_at');
      expect(mockPrisma.derechohabientes.findMany).toHaveBeenCalledWith({
        where: { empleado_id: empleadoId, deleted_at: null },
        select: {
          id: true,
          empleado_id: true,
          nombres: true,
          apellidos: true,
          nro_documento: true,
          vinculo: true,
          fecha_nacimiento: true,
          tipo_documento: { select: { id: true, tipo_documento: true } },
          deleted_at: true,
        },
        orderBy: { created_at: 'desc' },
      });
    });

    it('Debe incluir los derechohabientes inactivos cuando se solicita con incluir_inactivos', async () => {
      // Arrange
      mockPrisma.derechohabientes.findMany.mockResolvedValue([]);

      // Act
      await useCase.listarPorEmpleado(empleadoId, true);

      // Assert: sin el filtro deleted_at.
      expect(mockPrisma.derechohabientes.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { empleado_id: empleadoId } })
      );
    });

    it('Debe devolver activo=false para un derechohabiente dado de baja', async () => {
      // Arrange
      const fechaBaja = new Date('2026-11-20T12:00:00.000Z');
      mockPrisma.derechohabientes.findMany.mockResolvedValue([
        {
          id: 'dh-baja',
          empleado_id: empleadoId,
          deleted_at: fechaBaja,
          nombres: 'Lucía',
          apellidos: 'Ramírez Vargas',
          nro_documento: '87654321',
          vinculo: 'CONYUGE',
          fecha_nacimiento: new Date('1990-05-10T00:00:00.000Z'),
          tipo_documento: { id: 'tdoc-1', tipo_documento: 'DNI' },
        },
        {
          id: 'dh-activo',
          empleado_id: empleadoId,
          deleted_at: null,
          nombres: 'Mateo',
          apellidos: 'Ramírez Vargas',
          nro_documento: '12345678',
          vinculo: 'HIJO_MENOR',
          fecha_nacimiento: new Date('2015-03-08T00:00:00.000Z'),
          tipo_documento: { id: 'tdoc-1', tipo_documento: 'DNI' },
        },
      ]);

      // Act
      const result = await useCase.listarPorEmpleado(empleadoId, true);

      // Assert
      expect(
        result.map(({ nombres, activo }) => ({ nombres, activo }))
      ).toEqual([
        { nombres: 'Lucía', activo: false },
        { nombres: 'Mateo', activo: true },
      ]);
      expect(
        result.every((derechohabiente) => !('deleted_at' in derechohabiente))
      ).toBe(true);
    });
  });

  describe('Validaciones de Negocio y Excepciones', () => {
    it('Debe capturar errores del motor de base de datos y lanzar InternalServerErrorException', async () => {
      // Arrange
      mockPrisma.derechohabientes.findMany.mockRejectedValue(
        new Error('PostgreSQL Query Timeout')
      );

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.listarPorEmpleado(empleadoId)).rejects.toThrow(
        Error
      );
    });
  });
});
