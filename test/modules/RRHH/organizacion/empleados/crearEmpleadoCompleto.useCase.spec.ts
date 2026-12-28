import { Test } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { CrearSchemaEmpleadoCompletoDto } from '@jyp/shared-contracts';
import { CrearEmpladoCompletoUseCase } from '@/modules/RRHH/organizacion/use-cases/empleado/crearEmpleadoCompleto.useCase';
import { PrismaService } from '@/common/prisma/prisma.service';
import { ReniecAdapter } from '@/modules/RRHH/organizacion/services/reniec.adapter';
import { verificarDocumentoUnico } from '@/modules/RRHH/common/verificacciones-rrhh.helper';
import {
  encontrarIdentidad,
  validarEntidadesEmpleado,
} from '@/modules/RRHH/organizacion/use-cases/empleado/helper/validacionesEmpleado';
import { CryptoUtil } from '@/common/utils/crypto.util';
import { Prisma } from '@prisma/client';

// ── Mocks de helpers y utilidades (las rutas deben coincidir con los imports del use case) ──
jest.mock('@/modules/RRHH/common/verificacciones-rrhh.helper', () => ({
  verificarDocumentoUnico: jest.fn(),
}));
jest.mock(
  '@/modules/RRHH/organizacion/use-cases/empleado/helper/validacionesEmpleado',
  () => ({
    encontrarIdentidad: jest.fn(),
    validarEntidadesEmpleado: jest.fn(),
  })
);
jest.mock('@/common/utils/uuid.util', () => ({
  IdentityGenerator: { generateId: jest.fn(() => 'uuid-generado') },
}));
jest.mock('@/common/utils/crypto.util', () => ({
  CryptoUtil: {
    encryptOptional: jest.fn((v?: string | null) => (v ? `enc(${v})` : null)),
  },
}));
jest.mock('@/common/utils/transformacion.util', () => ({
  sanitizarTexto: jest.fn((v?: string | null) => v?.trim() || null),
  sanitizarFecha: jest.fn((v?: string | Date | null) =>
    v ? new Date(v) : null
  ),
}));

describe('CrearEmpladoCompletoUseCase', () => {
  let useCase: CrearEmpladoCompletoUseCase;
  let reniecAdapter: { consultarDni: jest.Mock };
  let prisma: {
    $transaction: jest.Mock;
    empleados: { create: jest.Mock };
    contratos: { create: jest.Mock };
    cargo: { findFirst: jest.Mock };
    regimen_pension: { findUnique: jest.Mock };
    tipo_afp: { findUnique: jest.Mock };
    bancos: { findUnique: jest.Mock };
  };

  const REGIMEN_ID = 'regimen-1';
  const AFP_ID = 'afp-1';

  // DTO válido por defecto; cada test sobrescribe lo que necesita.
  const crearDto = (
    overrides: {
      datosEmpleado?: Record<string, unknown>;
      datosFinanciero?: Record<string, unknown>;
      derechosHabientes?: Record<string, unknown>[];
      contrato?: Record<string, unknown> | null;
    } = {}
  ) =>
    ({
      datosEmpleado: {
        cargo_id: 'cargo-1',
        area_id: 'area-1',
        documento_id: 'doc-1',
        jornada_id: 'jornada-1',
        nro_documento: ' 70112233 ',
        nombre: 'Carlos',
        apellido: 'Mendoza Pérez',
        email: ' cmendoza@empresa.pe ',
        telefono: ' 998877665 ',
        sexo: 'MASCULINO',
        estado_civil: 'CASADO',
        nacionalidad: 'PERUANA',
        direccion: ' Av. Arriola 1234 ',
        referencia_direccion: ' Frente al parque ',
        ubigeo: ' 150115 ',
        distrito: ' La Victoria ',
        provincia: ' Lima ',
        departamento: ' Lima ',
        fecha_nacimiento: '1995-05-15T00:00:00.000Z',
        fecha_inicio: '2026-09-01T00:00:00.000Z',
        afp_fecha_filiacion: null,
        asig_familiar: false,
        ...overrides.datosEmpleado,
      },
      datosFinanciero: {
        id_regimen: REGIMEN_ID,
        id_tipo_afp: null,
        sueldo_basico: 2500,
        cuspp: null,
        tipo_comision: null,
        id_banco_sueldo: 'banco-1',
        tipo_cuenta_sueldo: 'AHORROS',
        nro_cuenta_sueldo: '1234567890',
        cci_sueldo: '00212345678901234567',
        id_banco_cts: 'banco-2',
        tipo_cuenta_cts: 'AHORROS',
        nro_cuenta_cts: '0987654321',
        cci_cts: '00209876543210987654',
        regimen_salud: 'ESSALUD_REGULAR',
        eps_nombre: null,
        eps_plan: null,
        eps_costo_adicional: undefined,
        ...overrides.datosFinanciero,
      },
      derechosHabientes: overrides.derechosHabientes,
      ...(overrides.contrato !== undefined
        ? { contrato: overrides.contrato }
        : {}),
    }) as unknown as CrearSchemaEmpleadoCompletoDto;

  const crearDerechohabiente = (vinculo: string) => ({
    documento_id: 'doc-1',
    nro_documento: ' 80000001 ',
    nombres: ' Luis ',
    apellidos: ' Mendoza ',
    vinculo,
    estado_civil: 'SOLTERO',
    sexo: 'MASCULINO',
    fecha_nacimiento: '2015-03-10T00:00:00.000Z',
  });

  interface EmpleadoCreateData {
    fecha_nacimiento: Date;
    fecha_inicio: Date;
    afp_fecha_filiacion: Date | null;
    estado_civil: string;
    nacionalidad: string;
    jornada_id: string | null;
    nombre: string | null;
    apellido: string | null;
    asig_familiar: boolean;
    dato_financiero: {
      create: {
        nro_cuenta_sueldo: string | null;
        cci_sueldo: string | null;
        nro_cuenta_cts: string | null;
        cci_cts: string | null;
      };
    };
    derechohabientes: {
      create: Record<string, unknown>[];
    };
  }

  // Devuelve los `data` con los que se llamó a prisma.empleados.create.
  const dataCreada = () => {
    const calls = prisma.empleados.create.mock.calls as [
      [{ data: EmpleadoCreateData; include: unknown }],
    ];
    return calls[0][0].data;
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    prisma = {
      $transaction: jest.fn((cb: (tx: unknown) => unknown) => cb(prisma)),
      empleados: {
        create: jest.fn().mockResolvedValue({ id: 'uuid-generado' }),
      },
      contratos: {
        create: jest.fn().mockResolvedValue({ id: 'contrato-1' }),
      },
      cargo: {
        findFirst: jest.fn().mockResolvedValue({
          sueldo_minimo: new Prisma.Decimal(1000),
          sueldo_maximo: new Prisma.Decimal(5000),
        }),
      },
      vinculo_laboral: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'vinculo-1' }),
      },
      regimen_pension: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: REGIMEN_ID, nombre: 'ONP', es_afp: false }),
      },
      tipo_afp: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: AFP_ID, id_regimen: REGIMEN_ID }),
      },
      bancos: { findUnique: jest.fn().mockResolvedValue({ id: 'banco' }) },
    };
    reniecAdapter = { consultarDni: jest.fn() };

    (verificarDocumentoUnico as jest.Mock).mockResolvedValue(undefined);
    (validarEntidadesEmpleado as jest.Mock).mockResolvedValue(undefined);
    (encontrarIdentidad as jest.Mock).mockResolvedValue({
      nombre: 'Carlos',
      apellido: 'Mendoza Pérez',
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        CrearEmpladoCompletoUseCase,
        // Usar una factory evita que el contenedor conserve una referencia
        // distinta del mock y garantiza que $transaction esté disponible.
        { provide: PrismaService, useFactory: () => prisma },
        { provide: ReniecAdapter, useValue: reniecAdapter },
      ],
    }).compile();

    useCase = moduleRef.get(CrearEmpladoCompletoUseCase);
  });

  afterEach(() => {
    //Restaura los espías de utilidades compartidas entre pruebas.
    jest.restoreAllMocks();
  });

  // ───────────────────────────── Camino feliz ─────────────────────────────
  describe('creación exitosa', () => {
    it('Debe retornar el empleado creado por Prisma', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const creado = { id: 'uuid-generado', area: { id: 'a', nombre: 'TI' } };
      prisma.empleados.create.mockResolvedValue(creado);

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(crearDto())).resolves.toBe(creado);
    });

    it('Debe abrir el vínculo laboral inicial con la fecha de ingreso del alta completa', async () => {
      // Arrange: sin vínculo previo y con alta exitosa
      prisma.vinculo_laboral.findFirst.mockResolvedValue(null);

      // Act
      await useCase.execute(crearDto());

      // Assert
      expect(prisma.vinculo_laboral.create).toHaveBeenCalledWith({
        data: {
          id: 'uuid-generado',
          empleado_id: 'uuid-generado',
          fecha_inicio: new Date('2026-09-01T00:00:00.000Z'),
        },
      });
    });

    it('Debe guardar los datos del empleado limpios y con los valores fijos esperados', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(crearDto());
      const data = dataCreada();

      // Assert: comprobar el resultado y las interacciones.
      expect(data).toMatchObject({
        id: 'uuid-generado',
        nro_documento: '70112233',
        nombre: 'Carlos',
        apellido: 'Mendoza Pérez',
        apellido_paterno: 'Mendoza',
        apellido_materno: 'Pérez',
        email: 'cmendoza@empresa.pe',
        telefono: '998877665',
        direccion: 'Av. Arriola 1234',
        referencia_direccion: 'Frente al parque',
        ubigeo: '150115',
        distrito: 'La Victoria',
        provincia: 'Lima',
        departamento: 'Lima',
        estado_laboral: 'ACTIVO',
        activo: true,
        estado_sincronizacion: 'COMPLETO',
      });
      expect(data.fecha_nacimiento).toEqual(
        new Date('1995-05-15T00:00:00.000Z')
      );
      expect(data.fecha_inicio).toEqual(new Date('2026-09-01T00:00:00.000Z'));
    });

    it('Debe poblar apellidos separados en el alta completa a partir del legajo', async () => {
      // Arrange: el mock de identidad devuelve el apellido compuesto del colaborador.
      (encontrarIdentidad as jest.Mock).mockResolvedValue({
        nombre: 'Carlos',
        apellido: 'Mendoza Pérez',
      });

      // Act: ejecutar el alta completa.
      await useCase.execute(crearDto());
      const data = dataCreada() as unknown as Record<string, unknown>;

      // Assert: apellido_paterno y apellido_materno quedan listos para AFPnet.
      expect(data.apellido_paterno).toBe('Mendoza');
      expect(data.apellido_materno).toBe('Pérez');
      expect(data.apellido).toBe('Mendoza Pérez');
    });

    it('Debe incluir área, cargo y jornada en la respuesta', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(crearDto());

      const calls = prisma.empleados.create.mock.calls as [
        [{ include: unknown }],
      ];
      // Assert: comprobar el resultado y las interacciones.
      expect(calls[0][0].include).toEqual({
        area: { select: { id: true, nombre: true } },
        cargo: { select: { id: true, nombre: true } },
        jornada: { select: { id: true, nombre: true } },
      });
    });

    it('Debe usar los valores por defecto: estado civil SOLTERO, nacionalidad PERUANA y jornada null', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(
        crearDto({
          datosEmpleado: {
            estado_civil: undefined,
            nacionalidad: null,
            jornada_id: undefined,
          },
        })
      );
      const data = dataCreada();

      // Assert: comprobar el resultado y las interacciones.
      expect(data.estado_civil).toBe('SOLTERO');
      expect(data.nacionalidad).toBe('PERUANA');
      expect(data.jornada_id).toBeNull();
    });

    it('Debe guardar los datos financieros con costo EPS en 0 si no se envía', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(crearDto());
      const financiero = dataCreada().dato_financiero.create;

      // Assert: comprobar el resultado y las interacciones.
      expect(financiero).toMatchObject({
        id_regimen: REGIMEN_ID,
        sueldo_basico: 2500,
        regimen_salud: 'ESSALUD_REGULAR',
        eps_costo_adicional: 0,
      });
    });
  });

  // ───────────────────────────── Contrato inicial y rango salarial (EMP-F1) ─────────────────────────────
  describe('contrato inicial y rango salarial', () => {
    const contratoInicial = {
      tipo_modalidad: 'PLAZO_FIJO',
      fecha_inicio: '2026-09-01T00:00:00.000Z',
      fecha_fin: '2026-12-31T00:00:00.000Z',
      observacion: ' Contrato inicial ',
    };

    it('Debe crear el contrato VIGENTE dentro de la misma transacción que el empleado', async () => {
      // Arrange y Act
      await useCase.execute(crearDto({ contrato: contratoInicial }));

      // Assert: el contrato queda enlazado al empleado dentro del callback transaccional.
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.contratos.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          empleado_id: 'uuid-generado',
          estado: 'VIGENTE',
          contrato_origen_id: null,
          tipo_modalidad: 'PLAZO_FIJO',
          fecha_inicio: new Date('2026-09-01T00:00:00.000Z'),
          fecha_fin: new Date('2026-12-31T00:00:00.000Z'),
          observacion: 'Contrato inicial',
          url: null,
        }),
      });
    });

    it('Debe mantener compatibilidad cuando el contrato inicial no se envía', async () => {
      // Arrange y Act
      await useCase.execute(crearDto());

      // Assert: el alta sigue funcionando sin crear contrato.
      expect(prisma.contratos.create).not.toHaveBeenCalled();
    });

    it('Debe rechazar el contrato inicial con fecha_inicio posterior a fecha_fin sin abrir transacción', async () => {
      // Arrange: contrato a plazo con rango invertido.
      const contratoInvalido = {
        ...contratoInicial,
        fecha_inicio: '2027-01-15T00:00:00.000Z',
        fecha_fin: '2026-12-31T00:00:00.000Z',
      };

      // Act y Assert
      await expect(
        useCase.execute(crearDto({ contrato: contratoInvalido }))
      ).rejects.toThrow(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.empleados.create).not.toHaveBeenCalled();
      expect(prisma.contratos.create).not.toHaveBeenCalled();
    });

    it('Debe rechazar el contrato inicial con modalidad fuera del catálogo', async () => {
      // Arrange
      const contratoInvalido = {
        ...contratoInicial,
        tipo_modalidad: 'INDETERMINADO',
      };

      // Act y Assert
      await expect(
        useCase.execute(crearDto({ contrato: contratoInvalido }))
      ).rejects.toThrow(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('Debe revertir el alta completa si falla la creación del contrato inicial', async () => {
      // Arrange: transacción simulada con snapshot para comprobar el rollback todo o nada.
      const almacen = { empleados: [] as unknown[] };
      prisma.$transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => {
        const respaldo = [...almacen.empleados];
        try {
          return await cb(prisma);
        } catch (error) {
          almacen.empleados = respaldo;
          throw error;
        }
      });
      prisma.empleados.create.mockImplementation(({ data }) => {
        almacen.empleados.push(data);
        return Promise.resolve({ id: 'uuid-generado' });
      });
      prisma.contratos.create.mockRejectedValueOnce(new Error('Fallo contrato'));

      // Act y Assert: el error revierte el empleado ya insertado dentro de la transacción.
      await expect(
        useCase.execute(crearDto({ contrato: contratoInicial }))
      ).rejects.toThrow('Fallo contrato');
      expect(almacen.empleados).toHaveLength(0);
    });

    it('Debe rechazar el alta completa si el sueldo básico está fuera del rango del cargo', async () => {
      // Arrange: el cargo exige entre 3000 y 5000 y el DTO envía 2500.
      prisma.cargo.findFirst.mockResolvedValue({
        sueldo_minimo: new Prisma.Decimal(3000),
        sueldo_maximo: new Prisma.Decimal(5000),
      });

      // Act y Assert
      await expect(useCase.execute(crearDto())).rejects.toThrow(
        BadRequestException
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  // ───────────────────────────── Identidad / RENIEC ─────────────────────────────
  describe('identidad', () => {
    it('Debe delegar en encontrarIdentidad con el adaptador, el documento y los nombres recibidos', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(crearDto());

      // Assert: comprobar el resultado y las interacciones.
      expect(encontrarIdentidad).toHaveBeenCalledWith(
        reniecAdapter,
        ' 70112233 ',
        'Carlos',
        'Mendoza Pérez'
      );
    });

    it('Debe usar el nombre y apellido que devuelve encontrarIdentidad (autocompletado RENIEC)', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      (encontrarIdentidad as jest.Mock).mockResolvedValue({
        nombre: 'Ana María',
        apellido: 'Quispe Rojas',
      });

      await useCase.execute(
        crearDto({ datosEmpleado: { nombre: '', apellido: '' } })
      );

      // Assert: comprobar el resultado y las interacciones.
      expect(dataCreada().nombre).toBe('Ana María');
      expect(dataCreada().apellido).toBe('Quispe Rojas');
    });
  });

  // ───────────────────────────── Encriptación ─────────────────────────────
  describe('encriptación de datos bancarios', () => {
    it('Debe encriptar las cuentas y CCIs antes de guardarlas', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      const encryptSpy = jest.spyOn(CryptoUtil, 'encryptOptional');
      await useCase.execute(crearDto());
      const financiero = dataCreada().dato_financiero.create;

      // El caso de uso también llama encryptOptional para el CUSPP (null).
      // Assert: comprobar el resultado y las interacciones.
      expect(encryptSpy).toHaveBeenCalledTimes(5);
      expect(encryptSpy).toHaveBeenCalledWith(null);
      expect(encryptSpy).toHaveBeenCalledWith('1234567890');
      expect(encryptSpy).toHaveBeenCalledWith('00212345678901234567');
      expect(encryptSpy).toHaveBeenCalledWith('0987654321');
      expect(encryptSpy).toHaveBeenCalledWith('00209876543210987654');
      expect(financiero.nro_cuenta_sueldo).toBe('enc(1234567890)');
      expect(financiero.cci_sueldo).toBe('enc(00212345678901234567)');
      expect(financiero.nro_cuenta_cts).toBe('enc(0987654321)');
      expect(financiero.cci_cts).toBe('enc(00209876543210987654)');
    });

    it('Debe validar que nunca guarda los números de cuenta en texto plano', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(crearDto());
      const serializado = JSON.stringify(dataCreada().dato_financiero.create);

      // Assert: comprobar el resultado y las interacciones.
      expect(serializado).not.toContain('"1234567890"');
      expect(serializado).not.toContain('"00212345678901234567"');
    });

    it('Debe guardar null si no hay cuenta o CCI', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(
        crearDto({
          datosFinanciero: {
            nro_cuenta_cts: null,
            cci_cts: null,
            id_banco_cts: null,
            tipo_cuenta_cts: null,
          },
        })
      );
      const financiero = dataCreada().dato_financiero.create;

      // Assert: comprobar el resultado y las interacciones.
      expect(financiero.nro_cuenta_cts).toBeNull();
      expect(financiero.cci_cts).toBeNull();
    });
  });

  // ───────────────────────────── Derechohabientes / Asignación familiar ─────────────────────────────
  describe('derechohabientes y asignación familiar', () => {
    it('Debe crear un derechohabiente por cada elemento, con acreditado_essalud en false y activo', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(
        crearDto({
          derechosHabientes: [
            crearDerechohabiente('CONYUGE'),
            crearDerechohabiente('HIJO_MENOR'),
          ],
        })
      );
      const creados = dataCreada().derechohabientes.create;

      // Assert: comprobar el resultado y las interacciones.
      expect(creados).toHaveLength(2);
      expect(creados[0]).toMatchObject({
        id: 'uuid-generado',
        nro_documento: '80000001',
        nombres: 'Luis',
        apellidos: 'Mendoza',
        vinculo: 'CONYUGE',
        activo: true,
        acreditado_essalud: false,
      });
    });

    it('Debe crear una lista vacía si no se envían derechohabientes', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(crearDto({ derechosHabientes: undefined }));

      // Assert: comprobar el resultado y las interacciones.
      expect(dataCreada().derechohabientes.create).toEqual([]);
    });

    it.each(['HIJO_MENOR', 'HIJO_MAYOR_ESTUDIANTE'])(
      'Debe validar que activa la asignación familiar automáticamente si hay un %s',
      async (vinculo) => {
        await useCase.execute(
          crearDto({ derechosHabientes: [crearDerechohabiente(vinculo)] })
        );

        expect(dataCreada().asig_familiar).toBe(true);
      }
    );

    it('Debe garantizar que no activa la asignación familiar si solo hay cónyuge', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(
        crearDto({ derechosHabientes: [crearDerechohabiente('CONYUGE')] })
      );

      // Assert: comprobar el resultado y las interacciones.
      expect(dataCreada().asig_familiar).toBe(false);
    });

    it('Debe respetar asig_familiar = true enviado explícitamente aunque no haya hijos', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(
        crearDto({ datosEmpleado: { asig_familiar: true } })
      );

      // Assert: comprobar el resultado y las interacciones.
      expect(dataCreada().asig_familiar).toBe(true);
    });
  });

  // ───────────────────────────── Validaciones del empleado ─────────────────────────────
  describe('validaciones del empleado', () => {
    it('Debe propagar ConflictException si el documento ya existe y no crea nada', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      (verificarDocumentoUnico as jest.Mock).mockRejectedValue(
        new ConflictException('Documento duplicado')
      );

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(crearDto())).rejects.toThrow(
        ConflictException
      );
      expect(prisma.empleados.create).not.toHaveBeenCalled();
    });

    it('Debe propagar NotFoundException si área, cargo o jornada no existen y no crea nada', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      (validarEntidadesEmpleado as jest.Mock).mockRejectedValue(
        new NotFoundException('Área no encontrada')
      );

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(crearDto())).rejects.toThrow(
        NotFoundException
      );
      expect(prisma.empleados.create).not.toHaveBeenCalled();
    });

    it('Debe propagar BadRequestException de encontrarIdentidad (RENIEC falló y no hay datos manuales)', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      (encontrarIdentidad as jest.Mock).mockRejectedValue(
        new BadRequestException('Fallo de verificación')
      );

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(crearDto())).rejects.toThrow(
        BadRequestException
      );
      expect(prisma.empleados.create).not.toHaveBeenCalled();
    });
  });

  // ───────────────────────────── Validaciones financieras ─────────────────────────────
  describe('validaciones de previsión y bancos', () => {
    it('Debe lanzar NotFoundException si el régimen de pensión no existe', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      prisma.regimen_pension.findUnique.mockResolvedValue(null);

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(crearDto())).rejects.toThrow(
        'El régimen de pensión especificado no existe.'
      );
      expect(prisma.empleados.create).not.toHaveBeenCalled();
    });

    it('Debe lanzar NotFoundException si el tipo de AFP no existe', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      prisma.tipo_afp.findUnique.mockResolvedValue(null);

      // Assert: comprobar el resultado y las interacciones.
      await expect(
        useCase.execute(crearDto({ datosFinanciero: { id_tipo_afp: AFP_ID } }))
      ).rejects.toThrow('El tipo de AFP especificado no existe.');
    });

    it('Debe lanzar NotFoundException si el banco del sueldo no existe', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      prisma.bancos.findUnique.mockImplementation(
        ({ where }: { where: { id: string } }) =>
          Promise.resolve(where.id === 'banco-1' ? null : { id: where.id })
      );

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(crearDto())).rejects.toThrow(
        'El banco para sueldo no existe.'
      );
    });

    it('Debe lanzar NotFoundException si el banco de CTS no existe', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      prisma.bancos.findUnique.mockImplementation(
        ({ where }: { where: { id: string } }) =>
          Promise.resolve(where.id === 'banco-2' ? null : { id: where.id })
      );

      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(crearDto())).rejects.toThrow(
        'El banco para CTS no existe.'
      );
    });

    it('Debe garantizar que no consulta bancos ni AFP si no se envían ids', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      await useCase.execute(
        crearDto({
          datosFinanciero: {
            id_banco_sueldo: null,
            id_banco_cts: null,
            id_tipo_afp: null,
          },
        })
      );

      // Assert: comprobar el resultado y las interacciones.
      expect(prisma.bancos.findUnique).not.toHaveBeenCalled();
      expect(prisma.tipo_afp.findUnique).not.toHaveBeenCalled();
    });

    describe('régimen AFP/SPP', () => {
      const afpCompleta = {
        id_tipo_afp: AFP_ID,
        cuspp: 'CUSPP123',
        tipo_comision: 'FLUJO',
      };

      beforeEach(() => {
        prisma.regimen_pension.findUnique.mockResolvedValue({
          id: REGIMEN_ID,
          nombre: 'SPP - AFP',
          es_afp: true,
        });
      });

      it('Debe crear el empleado si trae administradora, CUSPP, comisión y fecha de afiliación', async () => {
        // Arrange: preparar el escenario y los datos de la prueba.
        // Assert: comprobar el resultado y las interacciones.
        await expect(
          useCase.execute(
            crearDto({
              datosEmpleado: {
                afp_fecha_filiacion: '2026-09-01T00:00:00.000Z',
              },
              datosFinanciero: afpCompleta,
            })
          )
        ).resolves.toBeDefined();

        expect(dataCreada().afp_fecha_filiacion).toEqual(
          new Date('2026-09-01T00:00:00.000Z')
        );
      });

      it.each([
        [
          'administradora (tipo de AFP)',
          { id_tipo_afp: null },
          '2026-09-01T00:00:00.000Z',
        ],
        ['CUSPP', { cuspp: null }, '2026-09-01T00:00:00.000Z'],
        [
          'tipo de comisión',
          { tipo_comision: null },
          '2026-09-01T00:00:00.000Z',
        ],
        ['fecha de afiliación', {}, null],
      ])(
        'Debe lanzar BadRequestException si falta %s',
        async (_campo, financieroOverride, fechaFiliacion) => {
          await expect(
            useCase.execute(
              crearDto({
                datosEmpleado: { afp_fecha_filiacion: fechaFiliacion },
                datosFinanciero: { ...afpCompleta, ...financieroOverride },
              })
            )
          ).rejects.toThrow(BadRequestException);
          expect(prisma.empleados.create).not.toHaveBeenCalled();
        }
      );

      it('Debe lanzar BadRequestException si la AFP no corresponde al régimen', async () => {
        // Arrange: preparar el escenario y los datos de la prueba.
        prisma.tipo_afp.findUnique.mockResolvedValue({
          id: AFP_ID,
          id_regimen: 'otro-regimen',
        });

        // Assert: comprobar el resultado y las interacciones.
        await expect(
          useCase.execute(
            crearDto({
              datosEmpleado: {
                afp_fecha_filiacion: '2026-09-01T00:00:00.000Z',
              },
              datosFinanciero: afpCompleta,
            })
          )
        ).rejects.toThrow('La AFP no corresponde al régimen pensionario.');
      });
    });

    it('Debe garantizar que no exige datos de AFP cuando el régimen es ONP', async () => {
      // Arrange: preparar el escenario y los datos de la prueba.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(crearDto())).resolves.toBeDefined();
    });
  });

  // ───────────────────────────── Errores inesperados ─────────────────────────────
  describe('errores inesperados', () => {
    it('Debe propagar el error de Prisma', async () => {
      // Arrange
      prisma.empleados.create.mockRejectedValue(new Error('Conexión perdida'));

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(crearDto())).rejects.toThrow(
        'Conexión perdida'
      );
    });

    it('Debe propagar un valor de rechazo que no es una instancia de Error', async () => {
      // Arrange
      prisma.empleados.create.mockRejectedValue('algo raro');

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      await expect(useCase.execute(crearDto())).rejects.toBe('algo raro');
    });
  });
});
