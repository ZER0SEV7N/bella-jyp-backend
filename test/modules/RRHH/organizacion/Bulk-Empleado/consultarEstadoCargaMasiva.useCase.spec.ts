//test/RRHH/Bulk-Empleado/consultarEstadoCargaMasiva.useCase.spec.ts
//Pruebas unitarias para el caso de uso de consulta de estado de carga masiva de empleados
//Importaciones necesarias para las pruebas
import { Test, TestingModule } from '@nestjs/testing';
import { ConsultarEstadoCargaMasivaUseCase } from '@/modules/RRHH/organizacion/use-cases/carga-masiva/consultarEstadoCargaMasiva.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';
import { NotFoundException } from '@nestjs/common';

describe('ConsultarEstadoCargaMasivaUseCase', () => {
  let useCase: ConsultarEstadoCargaMasivaUseCase;

  // Arrange: Configuración de Mocks
  const mockPrisma = { cargaMasivaJob: { findFirst: jest.fn() } };

  // Act: Configuración del módulo de pruebas y la inyección de dependencias
  beforeEach(async () => {
    //Configura el modulo de pruebas
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConsultarEstadoCargaMasivaUseCase,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    //Obtiene las instancias del caso de uso y del servicio Prisma
    useCase = module.get<ConsultarEstadoCargaMasivaUseCase>(
      ConsultarEstadoCargaMasivaUseCase
    );
  });

  afterEach(() => {
    jest.clearAllMocks(); //Limpia los mocks después de cada prueba
  });

  it('Debe retornar la información del job si existe y pertenece al usuario', async () => {
    // Arrange: Datos simulados
    const jobId = 'job-uuid-123';
    const usuarioId = 'user-uuid-123';

    const mockJobResult = {
      id: jobId,
      estado: 'PROCESANDO',
      total_registros: 100,
      procesados: 50,
      fallidos: 2,
      errores_detalle: null,
      updated_at: new Date(),
    };

    //Simulamos que Prisma encuentra el registro
    mockPrisma.cargaMasivaJob.findFirst.mockResolvedValue(mockJobResult);

    // Act: Ejecutamos el caso de uso
    const result = await useCase.execute(jobId, usuarioId);

    // Assert: Verificamos que Prisma fue llamado con la consulta exacta (seguridad incluida)
    expect(mockPrisma.cargaMasivaJob.findFirst).toHaveBeenCalledWith({
      where: {
        id: jobId,
        usuario_id: usuarioId, //Validamos que el ID del usuario se esté enviando
      },
      select: {
        id: true,
        estado: true,
        total_registros: true,
        procesados: true,
        fallidos: true,
        errores_detalle: true,
        updated_at: true,
      },
    });

    //Verificamos que el resultado retornado normalice los errores y agregue su total/resumen (CMA-M2)
    expect(result).toEqual({
      ...mockJobResult,
      errores_detalle: [],
      total_errores: 0,
      resumen_errores: [],
      paginacion_errores: {
        pagina: 1,
        limite: 100,
        total: 0,
        total_paginas: 1,
      },
    });
  });

  it('Debe paginar los errores del job y resumirlos por causa (CMA-M2)', async () => {
    // Arrange: el job guardó tres errores de dos causas distintas.
    mockPrisma.cargaMasivaJob.findFirst.mockResolvedValue({
      id: 'job-1',
      estado: 'COMPLETADO',
      total_registros: 3,
      procesados: 0,
      fallidos: 3,
      errores_detalle: [
        { Dni: '1', causa: 'Documento duplicado' },
        { Dni: '2', causa: 'Documento duplicado' },
        { Dni: '3', causa: 'Sueldo fuera de rango' },
      ],
      updated_at: new Date(),
    });

    // Act
    const resultado = await useCase.execute('job-1', 'user-1', {
      pagina: 2,
      limite: 2,
    });

    // Assert
    expect(resultado.total_errores).toBe(3);
    expect(resultado.resumen_errores).toEqual([
      { causa: 'Documento duplicado', cantidad: 2 },
      { causa: 'Sueldo fuera de rango', cantidad: 1 },
    ]);
    expect(resultado.errores_detalle).toEqual([
      { Dni: '3', causa: 'Sueldo fuera de rango' },
    ]);
    expect(resultado.paginacion_errores).toEqual({
      pagina: 2,
      limite: 2,
      total: 3,
      total_paginas: 2,
    });
  });

  it('Debe lanzar NotFoundException si el job no existe o no pertenece al usuario', async () => {
    // Arrange: Datos simulados
    const jobId = 'job-uuid-404';
    const usuarioId = 'user-uuid-404';

    //Simulamos que Prisma no encuentra el registro (retorna null)
    mockPrisma.cargaMasivaJob.findFirst.mockResolvedValue(null);

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(useCase.execute(jobId, usuarioId)).rejects.toThrow(
      NotFoundException
    );
    await expect(useCase.execute(jobId, usuarioId)).rejects.toThrow(
      `El lote de carga masiva con ID ${jobId} no existe o no te pertenece.`
    );

    //Validamos que la consulta a base de datos sí intentó ejecutarse
    expect(mockPrisma.cargaMasivaJob.findFirst).toHaveBeenCalledTimes(2); //Se llama dos veces por los dos expects
  });
});
