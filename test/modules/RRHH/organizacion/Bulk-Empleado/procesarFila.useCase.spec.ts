//test/modules/RRHH/organizacion/Bulk-Empleado/procesarFila.useCase.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ProcesarFilaEmpleadoUseCase } from '@/modules/RRHH/organizacion/use-cases/carga-masiva/procesarFilaEmpleado.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';
import type { CargaMasivaFilaDTO } from '@jyp/shared-contracts';
import type { ContextoCatalogosCargaMasiva } from '@/modules/RRHH/organizacion/use-cases/carga-masiva/helpers/catalogos-carga-masiva.helper';

jest.mock('@/common/utils/crypto.util', () => ({
  CryptoUtil: {
    encrypt: jest.fn((val) => `encrypted_${val}`),
    encryptOptional: jest.fn((val) => (val ? `encrypted_${val}` : null)),
    decrypt: jest.fn((val) => val?.replace('encrypted_', '') ?? null),
  },
}));

jest.mock('@/common/utils/uuid.util', () => ({
  IdentityGenerator: {
    generateId: jest.fn().mockReturnValue('mock-generated-uuid'),
  },
}));

/**
 * Pruebas unitarias para ProcesarFilaEmpleadoUseCase siguiendo el patrón AAA (Arrange, Act, Assert).
 * El caso de uso recibe un contexto con los catálogos ya resueltos; no consulta la base por fila.
 */
describe('ProcesarFilaEmpleadoUseCase - Pruebas Unitarias Exhaustivas', () => {
  let useCase: ProcesarFilaEmpleadoUseCase;

  const mockPrismaService = {
    $transaction: jest.fn((cb) => cb(mockPrismaService)),
    empleados: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    asistencia_jornada: { count: jest.fn() },
    vinculo_laboral: { findFirst: jest.fn(), create: jest.fn() },
    dato_financiero: { create: jest.fn() },
  };

  // * Construye un contexto de catálogos completo, con claves en minúsculas tal como las consume el caso de uso.
  const crearContexto = (
    overrides: Partial<ContextoCatalogosCargaMasiva> = {}
  ): ContextoCatalogosCargaMasiva =>
    ({
      tipoDocumento: new Map([
        ['dni', { id: 'doc-uuid-1', tipo_documento: 'DNI' }],
      ]),
      area: new Map([
        [
          'sistemas',
          { id: 'area-uuid-1', nombre: 'Sistemas', activo: true },
        ],
      ]),
      cargo: new Map([
        [
          'area-uuid-1::desarrollador',
          { id: 'cargo-uuid-1', nombre: 'Desarrollador', activo: true },
        ],
      ]),
      jornada: new Map([
        ['turno mañana', { id: 'jornada-uuid-1', activo: true }],
      ]),
      regimenOnp: { id: 'regimen-uuid-1', nombre: 'ONP' },
      regimenAfp: { id: 'regimen-spp', nombre: 'SPP' },
      tipoAfp: new Map([['integra', { id: 'afp-uuid-1', nombre: 'INTEGRA' }]]),
      banco: new Map([['bcp', { id: 'banco-uuid-1', nombre: 'BCP' }]]),
      ...overrides,
    }) as unknown as ContextoCatalogosCargaMasiva;

  const mockFilaBase: CargaMasivaFilaDTO = {
    tipo_documento: 'DNI',
    nro_documento: '72345678',
    nombre: 'Carlos',
    apellido: 'Mendoza',
    sexo: 'MASCULINO',
    estado_civil: 'SOLTERO',
    fecha_nacimiento: '1995-05-15',
    nacionalidad: 'PERUANA',
    referencia_direccion: 'Frente al parque central',
    afp_fecha_filiacion: null,
    email: 'cmendoza@empresa.com',
    telefono: '987654321',
    direccion: 'Av. Las Begonias 450',
    departamento: 'LIMA',
    provincia: 'LIMA',
    distrito: 'SAN ISIDRO',
    ubigeo: '150131',
    fecha_inicio: '2026-01-15',
    asig_familiar: true,
    area: 'Sistemas',
    cargo: 'Desarrollador',
    jornada: 'Turno Mañana',
    sueldo_basico: 3500.0,
    regimen_pension: 'ONP',
    tipo_afp: null,
    cuspp: null,
    tipo_comision: null,
    banco_sueldo: 'BCP',
    tipo_cuenta_sueldo: 'SUELDO',
    nro_cuenta_sueldo: '19198765432012',
    cci_sueldo: '00219100987654320124',
    banco_cts: null,
    tipo_cuenta_cts: 'AHORROS',
    nro_cuenta_cts: null,
    cci_cts: null,
    regimen_salud: 'ESSALUD_REGULAR',
    eps_costo_adicional: 0,
  };

  const empleadoActivoExistente = {
    id: 'emp-existente',
    area_id: 'area-uuid-1',
    cargo_id: 'cargo-uuid-1',
    jornada_id: 'jornada-uuid-1',
    estado_laboral: 'ACTIVO',
    deleted_at: null,
    activo: true,
    dato_financiero: { id: 'df-existente', id_tipo_afp: null },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProcesarFilaEmpleadoUseCase,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    useCase = module.get<ProcesarFilaEmpleadoUseCase>(
      ProcesarFilaEmpleadoUseCase
    );

    mockPrismaService.$transaction.mockImplementation((cb) =>
      cb(mockPrismaService)
    );
    mockPrismaService.empleados.findUnique.mockResolvedValue(null);
    mockPrismaService.empleados.create.mockResolvedValue({
      id: 'emp-uuid-1',
      nro_documento: '72345678',
      jornada_id: 'jornada-uuid-1',
    });
    mockPrismaService.empleados.update.mockResolvedValue({ id: 'emp-existente' });
    mockPrismaService.asistencia_jornada.count.mockResolvedValue(0);
    mockPrismaService.dato_financiero.create.mockResolvedValue({
      id: 'df-uuid-1',
    });
    mockPrismaService.vinculo_laboral.findFirst.mockResolvedValue(null);
    mockPrismaService.vinculo_laboral.create.mockResolvedValue({
      id: 'vinculo-uuid-1',
    });
  });

  afterEach(() => jest.clearAllMocks());

  describe('execute() - Empleados nuevos', () => {
    it('Debe crear un empleado nuevo con datos completos y su ficha financiera', async () => {
      // Arrange
      const mockFila = { ...mockFilaBase };

      // Act
      await useCase.execute(mockFila, 'job-uuid-1', crearContexto());

      // Assert
      expect(mockPrismaService.empleados.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            nro_documento: '72345678',
            nombre: 'Carlos',
            apellido: 'Mendoza',
            apellido_paterno: 'Mendoza',
            apellido_materno: '',
            area_id: 'area-uuid-1',
            cargo_id: 'cargo-uuid-1',
            jornada_id: 'jornada-uuid-1',
            asig_familiar: true,
            estado_sincronizacion: 'COMPLETO',
            activo: true,
          }),
        })
      );
      expect(mockPrismaService.dato_financiero.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            empleado_id: 'emp-uuid-1',
            sueldo_basico: 3500.0,
            regimen_salud: 'ESSALUD_REGULAR',
          }),
        })
      );
    });

    it('Debe componer apellido y separar apellidos en carga masiva con columnas separadas', async () => {
      // Arrange: la fila trae primer y segundo apellido sin el campo apellido.
      const mockFila = {
        ...mockFilaBase,
        apellido: undefined,
        apellido_paterno: 'Mendoza',
        apellido_materno: 'Rojas',
      } as CargaMasivaFilaDTO;

      // Act
      await useCase.execute(mockFila, 'job-apellidos', crearContexto());

      // Assert
      expect(mockPrismaService.empleados.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            apellido: 'Mendoza Rojas',
            apellido_paterno: 'Mendoza',
            apellido_materno: 'Rojas',
          }),
        })
      );
    });

    it('Debe abrir el vínculo laboral inicial del alta masiva con la fecha de ingreso', async () => {
      // Arrange y Act
      await useCase.execute(mockFilaBase, 'job-vinculo', crearContexto());

      // Assert
      expect(mockPrismaService.vinculo_laboral.create).toHaveBeenCalledWith({
        data: {
          id: 'mock-generated-uuid',
          empleado_id: 'emp-uuid-1',
          fecha_inicio: new Date('2026-01-15T00:00:00.000Z'),
        },
      });
    });

    it('Debe persistir el documento y el régimen AFP desde el contexto', async () => {
      // Arrange
      const mockFila: CargaMasivaFilaDTO = {
        ...mockFilaBase,
        regimen_pension: 'AFP',
        tipo_afp: 'INTEGRA',
        cuspp: '123456INTEG1',
        tipo_comision: 'FLUJO',
        afp_fecha_filiacion: '2020-01-01',
      };

      // Act
      await useCase.execute(mockFila, 'job-afp', crearContexto());

      // Assert
      expect(mockPrismaService.dato_financiero.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            id_regimen: 'regimen-spp',
            id_tipo_afp: 'afp-uuid-1',
            tipo_comision: 'FLUJO',
          }),
        })
      );
    });
  });

  describe('execute() - Empleados existentes y cesados (CMA-F1)', () => {
    it('Debe actualizar un empleado existente sin recrear vínculo ni sobrescribir su ficha financiera', async () => {
      // Arrange: el documento ya pertenece a un colaborador activo con ficha financiera.
      mockPrismaService.empleados.findUnique.mockResolvedValue(
        empleadoActivoExistente
      );

      // Act
      await useCase.execute(mockFilaBase, 'job-existente', crearContexto());

      // Assert: actualiza al empleado y conserva protegidos vínculo y datos financieros.
      expect(mockPrismaService.empleados.create).not.toHaveBeenCalled();
      expect(mockPrismaService.empleados.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'emp-existente' },
          data: expect.objectContaining({
            nombre: 'Carlos',
            area_id: 'area-uuid-1',
            cargo_id: 'cargo-uuid-1',
            jornada_id: 'jornada-uuid-1',
          }),
        })
      );
      expect(mockPrismaService.vinculo_laboral.create).not.toHaveBeenCalled();
      expect(mockPrismaService.dato_financiero.create).not.toHaveBeenCalled();
      expect(mockPrismaService.asistencia_jornada.count).not.toHaveBeenCalled();
    });

    it('Debe rechazar a un colaborador cesado sin modificarlo ni reactivarlo', async () => {
      // Arrange: el documento pertenece a un empleado cesado.
      mockPrismaService.empleados.findUnique.mockResolvedValue({
        ...empleadoActivoExistente,
        activo: false,
        estado_laboral: 'CESADO',
        deleted_at: new Date('2026-01-31'),
      });

      // Act y Assert
      await expect(
        useCase.execute(mockFilaBase, 'job-cesado', crearContexto())
      ).rejects.toThrow(/cesado/i);
      expect(mockPrismaService.empleados.update).not.toHaveBeenCalled();
      expect(mockPrismaService.empleados.create).not.toHaveBeenCalled();
      expect(mockPrismaService.dato_financiero.create).not.toHaveBeenCalled();
    });

    it('Debe impedir el cambio de jornada si el colaborador existente tiene historial de asistencia', async () => {
      // Arrange: la fila pide otra jornada y el empleado ya tiene registros en asistencia_jornada.
      mockPrismaService.empleados.findUnique.mockResolvedValue(
        empleadoActivoExistente
      );
      mockPrismaService.asistencia_jornada.count.mockResolvedValue(2);
      const contexto = crearContexto({
        jornada: new Map([
          ['turno mañana', { id: 'jornada-uuid-1', activo: true }],
          ['turno noche', { id: 'jornada-uuid-2', activo: true }],
        ]),
      });

      // Act y Assert
      await expect(
        useCase.execute(
          { ...mockFilaBase, jornada: 'Turno Noche' },
          'job-jornada',
          contexto
        )
      ).rejects.toThrow(
        'Asigne la nueva jornada desde gestión de asistencia indicando su fecha de vigencia.'
      );
      expect(mockPrismaService.asistencia_jornada.count).toHaveBeenCalledWith({
        where: { empleado_id: 'emp-existente' },
      });
      expect(mockPrismaService.empleados.update).not.toHaveBeenCalled();
    });

    it('Debe crear la ficha financiera de un empleado existente que todavía no la tiene', async () => {
      // Arrange: el empleado activo existe pero no tiene datos financieros.
      mockPrismaService.empleados.findUnique.mockResolvedValue({
        ...empleadoActivoExistente,
        dato_financiero: null,
      });

      // Act
      await useCase.execute(mockFilaBase, 'job-sin-df', crearContexto());

      // Assert
      expect(mockPrismaService.empleados.update).toHaveBeenCalled();
      expect(mockPrismaService.dato_financiero.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            empleado_id: 'emp-existente',
            sueldo_basico: 3500.0,
          }),
        })
      );
    });
  });

  describe('execute() - Validaciones y Excepciones', () => {
    it('Debe lanzar un error si el tipo de documento no está en el contexto', async () => {
      // Arrange
      const mockFila: CargaMasivaFilaDTO = {
        ...mockFilaBase,
        tipo_documento: 'PTP',
        nro_documento: '99999999',
      };

      // Act y Assert
      await expect(
        useCase.execute(mockFila, 'job-1', crearContexto())
      ).rejects.toThrow(
        "El tipo de documento 'PTP' no existe en la base de datos."
      );
    });

    it('Debe rechazar el alta masiva si el sueldo está fuera del rango del cargo (ORG-M1)', async () => {
      // Arrange: el cargo del contexto tiene rango 1130-3000 y la fila envía 5000.
      const contexto = crearContexto({
        cargo: new Map([
          [
            'area-uuid-1::desarrollador',
            {
              id: 'cargo-uuid-1',
              nombre: 'Desarrollador',
              activo: true,
              sueldo_minimo: 1130,
              sueldo_maximo: 3000,
            },
          ],
        ]),
      });

      // Act y Assert
      await expect(
        useCase.execute(
          { ...mockFilaBase, sueldo_basico: 5000 },
          'job-rango',
          contexto
        )
      ).rejects.toThrow('El sueldo debe estar entre S/ 1130 y S/ 3000');
      expect(mockPrismaService.empleados.create).not.toHaveBeenCalled();
      expect(mockPrismaService.dato_financiero.create).not.toHaveBeenCalled();
    });

    it('Debe validar el sueldo vigente contra el cargo nuevo al cambiar de cargo en carga masiva (ORG-M1)', async () => {
      // Arrange: el empleado cambia a un cargo con rango 4000-6000 y su sueldo vigente es 3500.
      mockPrismaService.empleados.findUnique.mockResolvedValue({
        ...empleadoActivoExistente,
        dato_financiero: {
          id: 'df-existente',
          id_tipo_afp: null,
          sueldo_basico: 3500,
        },
      });
      const contexto = crearContexto({
        cargo: new Map([
          [
            'area-uuid-1::desarrollador',
            { id: 'cargo-uuid-1', nombre: 'Desarrollador', activo: true },
          ],
          [
            'area-uuid-1::gerente',
            {
              id: 'cargo-uuid-2',
              nombre: 'Gerente',
              activo: true,
              sueldo_minimo: 4000,
              sueldo_maximo: 6000,
            },
          ],
        ]),
      });

      // Act y Assert
      await expect(
        useCase.execute(
          { ...mockFilaBase, cargo: 'Gerente' },
          'job-cargo-rango',
          contexto
        )
      ).rejects.toThrow('El sueldo debe estar entre S/ 4000 y S/ 6000');
      expect(mockPrismaService.empleados.update).not.toHaveBeenCalled();
    });

    it('Debe rechazar la fila si faltan nombre o apellido requeridos por el contrato', async () => {
      // Arrange
      const mockFila: CargaMasivaFilaDTO = {
        ...mockFilaBase,
        nombre: '',
        apellido: '',
      };

      // Act y Assert
      await expect(
        useCase.execute(mockFila, 'job-1', crearContexto())
      ).rejects.toThrow(
        'La fila del trabajo job-1 requiere nombre y apellido completos.'
      );
    });

    it('Debe lanzar error si la AFP indicada no está en el contexto', async () => {
      // Arrange
      const mockFilaAfp: CargaMasivaFilaDTO = {
        ...mockFilaBase,
        regimen_pension: 'AFP',
        tipo_afp: 'PRIMA',
        cuspp: '123456PRIMA1',
        tipo_comision: 'FLUJO',
        afp_fecha_filiacion: '2020-01-01',
      };

      // Act y Assert
      await expect(
        useCase.execute(mockFilaAfp, 'job-afp', crearContexto())
      ).rejects.toThrow('La AFP indicada no existe.');
    });
  });
});
