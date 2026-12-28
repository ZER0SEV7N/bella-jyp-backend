// test/modules/RRHH/organizacion/Bulk-Empleado/validarCargaMasiva.useCase.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ValidarCargaMasivaUseCase } from '@/modules/RRHH/organizacion/use-cases/carga-masiva/validarCargaMasiva.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';
import { BadRequestException } from '@nestjs/common';
import { Readable } from 'node:stream';

describe('ValidarCargaMasivaUseCase - Pruebas Unitarias (Dry Run)', () => {
  let useCase: ValidarCargaMasivaUseCase;

  // Mock de catálogos consultados por la pre-validación (formato + catálogos existentes).
  const mockPrismaService = {
    tipo_documento: { findFirst: jest.fn() },
    area: { findFirst: jest.fn() },
    cargo: { findFirst: jest.fn() },
    jornada: { findFirst: jest.fn() },
    regimen_pension: { findFirst: jest.fn() },
    tipo_afp: { findFirst: jest.fn() },
    bancos: { findFirst: jest.fn() },
    empleados: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  };

  // Cabeceras y filas con la estructura completa de CargaMasivaFilaSchema
  const csvHeaders =
    'tipo_documento,nro_documento,nombre,apellido,sexo,estado_civil,fecha_nacimiento,email,telefono,direccion,referencia_direccion,departamento,provincia,distrito,ubigeo,fecha_inicio,asig_familiar,area,cargo,jornada,sueldo_basico,regimen_pension\n';

  beforeEach(async () => {
    mockPrismaService.tipo_documento.findFirst.mockResolvedValue({
      id: 'doc-1',
      tipo_documento: 'DNI',
    });
    mockPrismaService.area.findFirst.mockResolvedValue({
      id: 'area-1',
      nombre: 'Oficina Central',
    });
    mockPrismaService.cargo.findFirst.mockResolvedValue({
      id: 'cargo-1',
      nombre: 'Contador Principal',
      id_area: 'area-1',
    });
    mockPrismaService.jornada.findFirst.mockResolvedValue({
      id: 'jornada-1',
      activo: true,
    });
    mockPrismaService.regimen_pension.findFirst.mockResolvedValue({
      id: 'reg-1',
      nombre: 'ONP',
      es_afp: false,
    });
    mockPrismaService.tipo_afp.findFirst.mockResolvedValue({
      id: 'afp-1',
      nombre: 'INTEGRA',
    });
    mockPrismaService.bancos.findFirst.mockResolvedValue({
      id: 'banco-1',
      nombre: 'BCP',
    });
    mockPrismaService.empleados.findMany.mockResolvedValue([]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ValidarCargaMasivaUseCase,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    useCase = module.get<ValidarCargaMasivaUseCase>(ValidarCargaMasivaUseCase);
  });

  afterEach(() => jest.clearAllMocks());

  describe('execute() - Pre-validación CSV', () => {
    it('Debe pre-validar un CSV sin realizar escrituras en BD', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const validRow =
        'DNI,70998877,Roberto,Flores Gomez,MASCULINO,SOLTERO,1992-04-10,roberto@jyp.pe,987654321,Av. Central 123,Frente al parque,LIMA,LIMA,SAN ISIDRO,150131,2026-01-15,true,Oficina Central,Contador Principal,Turno Mañana (Oficina),3500.00,ONP\n';

      const csvContent = `${csvHeaders}${validRow}`;
      // Act: ejecutar la operación del componente.
      const stream = Readable.from([csvContent]);

      const reporte = await useCase.execute('test.csv', 'text/csv', stream);

      // Assert: comprobar el resultado y las interacciones.
      expect(reporte.total_filas).toBe(1);
      expect(reporte.filas_validas).toBe(1);
      expect(reporte.filas_invalidas).toBe(0);
      expect(reporte.errores_detalle).toHaveLength(0);
      expect(reporte.filas_validas_data[0].nro_documento).toBe('70998877');
      expect(reporte.filas_validas_data[0].sexo).toBe('MASCULINO');
      expect(reporte.filas_validas_data[0].direccion).toBe('Av. Central 123');
      expect(reporte.filas_validas_data[0].clasificacion).toBe('nuevo');
      expect(reporte.resumen_clasificacion).toEqual({
        nuevo: 1,
        existe: 0,
        cesado: 0,
      });
    });

    it('Debe clasificar filas como nuevo, existe y cesado y rechazar cesados con motivo claro', async () => {
      // Arrange: tres documentos, uno nuevo, uno activo y uno cesado en base de datos.
      const fila = (documento: string, email: string) =>
        `DNI,${documento},Roberto,Flores Gomez,MASCULINO,SOLTERO,1992-04-10,${email},987654321,Av. Central 123,Frente al parque,LIMA,LIMA,SAN ISIDRO,150131,2026-01-15,false,Oficina Central,Contador Principal,Turno Mañana (Oficina),3500.00,ONP\n`;
      const csvContent = `${csvHeaders}${fila('70000001', 'nuevo@jyp.pe')}${fila('70000002', 'existe@jyp.pe')}${fila('70000003', 'cesado@jyp.pe')}`;
      mockPrismaService.empleados.findMany.mockResolvedValueOnce([
        {
          nro_documento: '70000002',
          estado_laboral: 'ACTIVO',
          deleted_at: null,
          activo: true,
        },
        {
          nro_documento: '70000003',
          estado_laboral: 'CESADO',
          deleted_at: new Date('2026-01-01'),
          activo: false,
        },
      ]);

      // Act: ejecutar la pre-validación con el archivo CSV.
      const reporte = await useCase.execute(
        'clasificacion.csv',
        'text/csv',
        Readable.from([csvContent])
      );

      // Assert: cada fila queda marcada y el cesado se reporta como fila rechazada.
      expect(reporte.resumen_clasificacion).toEqual({
        nuevo: 1,
        existe: 1,
        cesado: 1,
      });
      expect(
        reporte.filas_validas_data.map((f) => [
          f.nro_documento,
          f.clasificacion,
        ])
      ).toEqual([
        ['70000001', 'nuevo'],
        ['70000002', 'existe'],
      ]);
      expect(reporte.filas_validas).toBe(2);
      expect(reporte.filas_invalidas).toBe(1);
      expect(reporte.errores_detalle).toEqual([
        expect.objectContaining({
          fila: 4,
          columna: 'nro_documento',
          valor_recibido: '70000003',
          clasificacion: 'cesado',
          mensaje: expect.stringMatching(/cesado/i) as unknown,
        }),
      ]);
      expect(mockPrismaService.empleados.findMany).toHaveBeenCalledWith({
        where: {
          nro_documento: { in: ['70000001', '70000002', '70000003'] },
        },
        select: {
          nro_documento: true,
          estado_laboral: true,
          deleted_at: true,
          activo: true,
        },
      });
    });

    it('Debe capturar errores de filas inválidas en el reporte de errores', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Fila con todas las columnas obligatorias excepto nro_documento (vacío)
      const invalidRow =
        'DNI,,Roberto,Flores Gomez,MASCULINO,SOLTERO,1992-04-10,roberto@jyp.pe,987654321,Av. Central 123,Frente al parque,LIMA,LIMA,SAN ISIDRO,150131,2026-01-15,false,Oficina Central,Contador Principal,Turno Mañana (Oficina),3500.00,ONP\n';

      const csvContent = `${csvHeaders}${invalidRow}`;
      // Act: ejecutar la operación del componente.
      const stream = Readable.from([csvContent]);

      const reporte = await useCase.execute('test.csv', 'text/csv', stream);

      // Assert: comprobar el resultado y las interacciones.
      expect(reporte.total_filas).toBe(1);
      expect(reporte.filas_invalidas).toBe(1);

      // Verificamos que se detecte el error en la columna del documento
      const errorDoc = reporte.errores_detalle.find(
        (e: any) => e.columna === 'nro_documento' || e.campo === 'nro_documento'
      );
      expect(errorDoc).toBeDefined();
      expect(errorDoc.mensaje).toMatch(/documento/i);
    });

    it('Debe lanzar BadRequestException si el archivo está vacío', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Act: ejecutar la operación del componente.
      const stream = Readable.from([]);

      // Assert: comprobar el resultado y las interacciones.
      await expect(
        useCase.execute('vacio.csv', 'text/csv', stream)
      ).rejects.toThrow(BadRequestException);
    });

    it('Debe detectar un documento duplicado dentro del archivo (CMA-F4)', async () => {
      // Arrange: dos filas con el mismo DNI y distinto correo.
      const fila = (email: string) =>
        `DNI,70998877,Roberto,Flores Gomez,MASCULINO,SOLTERO,1992-04-10,${email},987654321,Av. Central 123,Frente al parque,LIMA,LIMA,SAN ISIDRO,150131,2026-01-15,false,Oficina Central,Contador Principal,Turno Mañana (Oficina),3500.00,ONP\n`;
      const csvContent = `${csvHeaders}${fila('uno@jyp.pe')}${fila('dos@jyp.pe')}`;

      // Act
      const reporte = await useCase.execute(
        'duplicado.csv',
        'text/csv',
        Readable.from([csvContent])
      );

      // Assert: la segunda fila se rechaza con la fila original indicada.
      expect(reporte.total_filas).toBe(2);
      expect(reporte.filas_validas).toBe(1);
      expect(reporte.filas_invalidas).toBe(1);
      expect(reporte.errores_detalle).toEqual([
        expect.objectContaining({
          fila: 3,
          columna: 'nro_documento',
          valor_recibido: '70998877',
          mensaje: expect.stringMatching(/duplicado.*fila 2/i) as unknown,
        }),
      ]);
    });

    it('Debe rechazar áreas y cargos inexistentes en la pre-validación (CMA-F2)', async () => {
      // Arrange: el área del archivo no existe en el catálogo.
      mockPrismaService.area.findFirst.mockResolvedValue(null);
      const validRow =
        'DNI,70998877,Roberto,Flores Gomez,MASCULINO,SOLTERO,1992-04-10,roberto@jyp.pe,987654321,Av. Central 123,Frente al parque,LIMA,LIMA,SAN ISIDRO,150131,2026-01-15,false,Área Fantasma,Contador Principal,Turno Mañana (Oficina),3500.00,ONP\n';

      // Act
      const reporte = await useCase.execute(
        'catalogo.csv',
        'text/csv',
        Readable.from([`${csvHeaders}${validRow}`])
      );

      // Assert: la fila no queda válida y se informa el catálogo faltante.
      expect(reporte.filas_validas).toBe(0);
      expect(reporte.filas_invalidas).toBe(1);
      expect(reporte.errores_detalle[0]).toEqual(
        expect.objectContaining({
          columna: 'area',
          valor_recibido: 'Área Fantasma',
        })
      );
    });

    it('Debe rechazar un archivo con más de 2000 filas (CMA-F4)', async () => {
      // Arrange: 2001 filas de datos, por encima del tope.
      const validRow =
        'DNI,70998877,Roberto,Flores Gomez,MASCULINO,SOLTERO,1992-04-10,roberto@jyp.pe,987654321,Av. Central 123,Frente al parque,LIMA,LIMA,SAN ISIDRO,150131,2026-01-15,false,Oficina Central,Contador Principal,Turno Mañana (Oficina),3500.00,ONP\n';
      const csvContent = `${csvHeaders}${validRow.repeat(2001)}`;

      // Act y Assert
      await expect(
        useCase.execute('grande.csv', 'text/csv', Readable.from([csvContent]))
      ).rejects.toThrow('2000');
    });
  });
});
