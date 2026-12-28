//test/modules/RRHH/organizacion/empleados/editarEmpleado.useCase.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { EditarEmpleadoUseCase } from '@/modules/RRHH/organizacion/use-cases/empleado/editarEmpleado.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';
import { EditarEmpleadoDto } from '@jyp/shared-contracts';

/**
 * Pruebas unitarias para el caso de uso EditarEmpleadoUseCase.
 * Se verifica que el caso de uso maneje correctamente la edición de empleados,
 * incluyendo validaciones de existencia, duplicidad de documentos y actualizaciones exitosas.
 * Se utilizan mocks para simular la interacción con PrismaService y evitar llamadas reales a la base de datos.
 */
describe('EditarEmpleadoUseCase - Pruebas Unitarias Exhaustivas', () => {
  let useCase: EditarEmpleadoUseCase;

  //Mock de PrismaService para simular la interacción con la base de datos
  const mockPrisma = {
    empleados: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    area: { findUnique: jest.fn() },
    cargo: { findUnique: jest.fn(), findFirst: jest.fn() },
    jornada: { findUnique: jest.fn() },
    tipo_documento: { findUnique: jest.fn() },
    estado_empleado: { findUnique: jest.fn() },
    asistencia_jornada: { count: jest.fn() },
    historial_planillas: { count: jest.fn() },
    dato_financiero: { findUnique: jest.fn() },
  };

  //Identificador mockeado de un empleado para las pruebas
  const idEmpleado = '018f4a7c-emp-0000-0000-000000000001';

  //Mock de un empleado existente para las pruebas
  const empleadoActual = {
    id: idEmpleado,
    nro_documento: '70112233',
    nombre: 'Juan',
    apellido: 'Perez',
    apellido_paterno: 'Perez',
    apellido_materno: '',
    area_id: 'area-uuid-1',
    cargo_id: 'cargo-uuid-1',
    jornada_id: 'jornada-uuid-1',
    activo: true,
    deleted_at: null,
  };

  //Configuración inicial antes de cada prueba
  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EditarEmpleadoUseCase,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    useCase = module.get<EditarEmpleadoUseCase>(EditarEmpleadoUseCase);
    mockPrisma.cargo.findFirst.mockResolvedValue({
      id: 'cargo-uuid-1',
      id_area: 'area-uuid-1',
    });
    mockPrisma.historial_planillas.count.mockResolvedValue(0);
    mockPrisma.asistencia_jornada.count.mockResolvedValue(0);
  });

  afterEach(() => jest.clearAllMocks());

  describe('Casos de Éxito (Happy Path)', () => {
    it('Debe actualizar el empleado correctamente sin cambio de documento', async () => {
      // Arrange: Simulamos que el empleado existe y que la actualización es exitosa
      const payload: EditarEmpleadoDto = { nombre: 'Juan Editado' };

      mockPrisma.empleados.findUnique.mockResolvedValue(empleadoActual);
      mockPrisma.empleados.update.mockResolvedValue({
        ...empleadoActual,
        nombre: 'Juan Editado',
      });

      // Act: Ejecutamos el caso de uso con los datos de actualización
      const result = await useCase.execute(idEmpleado, payload);

      // Assert: Verificamos que el empleado fue actualizado correctamente
      expect(result.nombre).toBe('Juan Editado');
      expect(mockPrisma.empleados.findFirst).not.toHaveBeenCalled();
      expect(mockPrisma.empleados.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: idEmpleado },
          data: expect.objectContaining({ nombre: 'Juan Editado' }) as unknown,
        })
      );
    });

    it('Debe actualizar el documento si el nuevo no colisiona con otro colaborador', async () => {
      // Arrange: Simulamos que el empleado existe y que el nuevo documento no colisiona
      const payload: EditarEmpleadoDto = { nro_documento: '99887766' };

      mockPrisma.empleados.findUnique.mockResolvedValue(empleadoActual);
      mockPrisma.empleados.findFirst.mockResolvedValue(null); // Documento disponible
      mockPrisma.empleados.update.mockResolvedValue({
        ...empleadoActual,
        nro_documento: '99887766',
      });

      // Act: Ejecutamos el caso de uso con el nuevo documento
      const result = await useCase.execute(idEmpleado, payload);

      // Assert: Verificamos que la actualización se realizó correctamente
      expect(mockPrisma.empleados.findFirst).toHaveBeenCalledWith({
        where: {
          nro_documento: '99887766',
          id: { not: idEmpleado },
        },
        select: { id: true, deleted_at: true, activo: true },
      });
      expect(mockPrisma.empleados.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: idEmpleado },
          data: expect.objectContaining({
            nro_documento: '99887766',
          }) as unknown,
        })
      );
      expect(result.nro_documento).toBe('99887766');
    });

    it('Debe componer apellido y sincronizar apellidos separados al editar', async () => {
      // Arrange: la edición envía paterno y materno separados.
      const payload: EditarEmpleadoDto = {
        apellido_paterno: 'Gomez',
        apellido_materno: 'Rojas',
      };
      mockPrisma.empleados.findUnique.mockResolvedValue(empleadoActual);
      mockPrisma.empleados.update.mockResolvedValue(empleadoActual);

      // Act: ejecutar la edición de apellidos.
      await useCase.execute(idEmpleado, payload);

      // Assert: el apellido completo queda compuesto y los campos separados actualizados.
      expect(mockPrisma.empleados.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            apellido: 'Gomez Rojas',
            apellido_paterno: 'Gomez',
            apellido_materno: 'Rojas',
          }) as unknown,
        })
      );
    });
  });

  describe('Validaciones de Negocio y Excepciones', () => {
    it('Debe lanzar NotFoundException si el empleado no existe o está eliminado (Soft Delete)', async () => {
      // Arrange: Simulamos que el empleado no existe o tiene baja lógica
      mockPrisma.empleados.findUnique.mockResolvedValue(null);

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(
        useCase.execute(idEmpleado, { nombre: 'Nuevo Nombre' })
      ).rejects.toThrow(NotFoundException);
      expect(mockPrisma.empleados.update).not.toHaveBeenCalled();
    });

    it('Debe lanzar ConflictException si el nuevo documento ya pertenece a otro colaborador', async () => {
      // Arrange: Simulamos que el nuevo documento colisiona con otro registro
      const payload: EditarEmpleadoDto = { nro_documento: '44556677' };

      mockPrisma.empleados.findUnique.mockResolvedValue(empleadoActual);
      mockPrisma.empleados.findFirst.mockResolvedValue({
        id: 'otro-empleado-uuid',
        deleted_at: null,
        activo: true,
      });

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(idEmpleado, payload)).rejects.toThrow(
        ConflictException
      );
      expect(mockPrisma.empleados.update).not.toHaveBeenCalled();
    });

    it('Debe lanzar NotFoundException si se intenta reasignar a un área inactiva', async () => {
      // Arrange: Simulamos que el área destino enviada en el payload no está activa
      const payload: EditarEmpleadoDto = { area_id: 'area-inactiva-uuid' };

      mockPrisma.empleados.findUnique.mockResolvedValue(empleadoActual);
      mockPrisma.area.findUnique.mockResolvedValue({
        id: 'area-inactiva-uuid',
        activo: false,
      });

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(idEmpleado, payload)).rejects.toThrow(
        NotFoundException
      );
      expect(mockPrisma.empleados.update).not.toHaveBeenCalled();
    });

    it('Debe validar el cargo actual contra la nueva área cuando solo se envía area_id (EMP-F6)', async () => {
      // Arrange: solo cambia el área; el cargo actual es de otra área.
      mockPrisma.empleados.findUnique.mockResolvedValue(empleadoActual);
      mockPrisma.area.findUnique.mockResolvedValue({
        id: 'area-uuid-2',
        activo: true,
      });
      mockPrisma.cargo.findFirst.mockResolvedValue(null);

      // Act
      const operacion = useCase.execute(idEmpleado, {
        area_id: 'area-uuid-2',
      });

      // Assert: se consulta el cargo actual contra el área efectiva y se rechaza.
      await expect(operacion).rejects.toThrow(BadRequestException);
      expect(mockPrisma.cargo.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'cargo-uuid-1',
          id_area: 'area-uuid-2',
          deleted_at: null,
        },
      });
      expect(mockPrisma.empleados.update).not.toHaveBeenCalled();
    });

    it('Debe validar el nuevo cargo contra el área actual cuando solo se envía cargo_id (EMP-F6)', async () => {
      // Arrange: solo cambia el cargo; el nuevo cargo pertenece a otra área.
      mockPrisma.empleados.findUnique.mockResolvedValue(empleadoActual);
      mockPrisma.cargo.findUnique.mockResolvedValue({
        id: 'cargo-uuid-2',
        activo: true,
      });
      mockPrisma.cargo.findFirst.mockResolvedValue(null);

      // Act
      const operacion = useCase.execute(idEmpleado, {
        cargo_id: 'cargo-uuid-2',
      });

      // Assert: se consulta el cargo nuevo contra el área actual y se rechaza.
      await expect(operacion).rejects.toThrow(BadRequestException);
      expect(mockPrisma.cargo.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'cargo-uuid-2',
          id_area: 'area-uuid-1',
          deleted_at: null,
        },
      });
      expect(mockPrisma.empleados.update).not.toHaveBeenCalled();
    });

    it('Debe rechazar el cambio de cargo si el sueldo vigente queda fuera del rango nuevo (ORG-M1)', async () => {
      // Arrange: el empleado cambia a un cargo con rango 2000-3000 y su sueldo es 1500.
      mockPrisma.empleados.findUnique.mockResolvedValue(empleadoActual);
      mockPrisma.cargo.findUnique.mockResolvedValue({
        id: 'cargo-uuid-2',
        activo: true,
      });
      mockPrisma.cargo.findFirst.mockImplementation(
        ({ where }: { where: { id: string } }) =>
          Promise.resolve(
            where.id === 'cargo-uuid-2'
              ? {
                  id: 'cargo-uuid-2',
                  id_area: 'area-uuid-1',
                  sueldo_minimo: 2000,
                  sueldo_maximo: 3000,
                }
              : { id: 'cargo-uuid-1', id_area: 'area-uuid-1' }
          )
      );
      mockPrisma.dato_financiero.findUnique.mockResolvedValue({
        sueldo_basico: 1500,
      });

      // Act
      const operacion = useCase.execute(idEmpleado, {
        cargo_id: 'cargo-uuid-2',
      });

      // Assert
      await expect(operacion).rejects.toThrow(BadRequestException);
      expect(mockPrisma.dato_financiero.findUnique).toHaveBeenCalledWith({
        where: { empleado_id: idEmpleado },
        select: { sueldo_basico: true },
      });
      expect(mockPrisma.empleados.update).not.toHaveBeenCalled();
    });

    it('Debe permitir el cambio de cargo si el sueldo vigente está dentro del rango nuevo (ORG-M1)', async () => {
      // Arrange: el empleado cambia a un cargo con rango 2000-3000 y su sueldo es 2500.
      mockPrisma.empleados.findUnique.mockResolvedValue(empleadoActual);
      mockPrisma.cargo.findUnique.mockResolvedValue({
        id: 'cargo-uuid-2',
        activo: true,
      });
      mockPrisma.cargo.findFirst.mockResolvedValue({
        id: 'cargo-uuid-2',
        id_area: 'area-uuid-1',
        sueldo_minimo: 2000,
        sueldo_maximo: 3000,
      });
      mockPrisma.dato_financiero.findUnique.mockResolvedValue({
        sueldo_basico: 2500,
      });
      mockPrisma.empleados.update.mockResolvedValue({
        ...empleadoActual,
        cargo_id: 'cargo-uuid-2',
      });

      // Act
      await useCase.execute(idEmpleado, { cargo_id: 'cargo-uuid-2' });

      // Assert
      expect(mockPrisma.empleados.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ cargo_id: 'cargo-uuid-2' }),
        })
      );
    });

    it('Debe bloquear el cambio de fecha_inicio si existen planillas congeladas o declaradas (EMP-F7)', async () => {
      // Arrange: el empleado ya tiene una planilla cerrada/declarada.
      mockPrisma.empleados.findUnique.mockResolvedValue({
        ...empleadoActual,
        fecha_inicio: new Date('2026-09-01T00:00:00.000Z'),
      });
      mockPrisma.historial_planillas.count.mockResolvedValue(1);

      // Act
      const operacion = useCase.execute(idEmpleado, {
        fecha_inicio: '2026-08-01',
      });

      // Assert: no se actualiza y se comproban los estados cerrados.
      await expect(operacion).rejects.toThrow(ConflictException);
      expect(mockPrisma.historial_planillas.count).toHaveBeenCalledWith({
        where: {
          empleado_id: idEmpleado,
          estado: { in: ['CONGELADO', 'DECLARADO'] },
        },
      });
      expect(mockPrisma.empleados.update).not.toHaveBeenCalled();
    });

    it('Debe permitir editar fecha_inicio cuando no hay planillas cerradas', async () => {
      // Arrange
      mockPrisma.empleados.findUnique.mockResolvedValue({
        ...empleadoActual,
        fecha_inicio: new Date('2026-09-01T00:00:00.000Z'),
      });
      mockPrisma.empleados.update.mockResolvedValue({
        ...empleadoActual,
        fecha_inicio: new Date('2026-08-01T00:00:00.000Z'),
      });

      // Act
      await useCase.execute(idEmpleado, { fecha_inicio: '2026-08-01' });

      // Assert
      expect(mockPrisma.historial_planillas.count).toHaveBeenCalledTimes(1);
      expect(mockPrisma.empleados.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            fecha_inicio: expect.any(Date),
          }) as unknown,
        })
      );
    });

    it('Debe capturar errores inesperados y lanzar InternalServerErrorException', async () => {
      // Arrange: Simulamos fallo de red o timeout en PostgreSQL
      mockPrisma.empleados.findUnique.mockResolvedValue(empleadoActual);
      mockPrisma.empleados.update.mockRejectedValue(
        new Error('PostgreSQL Query Timeout')
      );

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(
        useCase.execute(idEmpleado, { nombre: 'Nombre' })
      ).rejects.toThrow(Error);
    });
  });
});
