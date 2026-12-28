import {
  EmpleadoOpcionSchema,
  OpcionesEmpleadoQuerySchema,
} from '@jyp/shared-contracts';
import { ListarOpcionesEmpleadoUseCase } from '@/modules/RRHH/organizacion/use-cases/empleado/listarOpcionesEmpleado.useCase';
import {
  construirConsultaOpcionesEmpleado,
  normalizarTokenOpcionEmpleado,
  parsearIdsOpcionesEmpleado,
  tokenizarBusquedaEmpleado,
} from '@/modules/RRHH/organizacion/use-cases/empleado/helper/opciones-empleado.helper';

describe('EMP-M6 - Catálogo liviano de opciones de colaboradores', () => {
  const prisma = { $queryRaw: jest.fn() };
  const caso = new ListarOpcionesEmpleadoUseCase(prisma as never);

  beforeEach(() => jest.clearAllMocks());

  it('Debe devolver solo id, nombre_completo y nro_documento', async () => {
    // Arrange: la consulta SQL devuelve filas livianas con nombre recortable.
    prisma.$queryRaw.mockResolvedValue([
      { id: '019a0000-0000-7000-8000-000000000001', nombre_completo: '  Ana Pérez  ', nro_documento: '12345678' },
      { id: '019a0000-0000-7000-8000-000000000002', nombre_completo: null, nro_documento: '87654321' },
    ]);

    // Act: ejecutar el catálogo con límite por defecto.
    const resultado = await caso.execute({ limit: 50 });

    // Assert: el mapeo conserva exactamente los tres campos del contrato.
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(resultado).toEqual([
      { id: '019a0000-0000-7000-8000-000000000001', nombre_completo: 'Ana Pérez', nro_documento: '12345678' },
      { id: '019a0000-0000-7000-8000-000000000002', nombre_completo: '', nro_documento: '87654321' },
    ]);
    expect(Object.keys(resultado[0]).sort()).toEqual(['id', 'nombre_completo', 'nro_documento']);
  });

  it('Debe normalizar tildes y dividir la búsqueda en palabras', () => {
    // Arrange: búsqueda con tildes, mayúsculas, signos y espacios múltiples.
    const search = '  José   Núñez-Pérez  ';

    // Act: normalizar y tokenizar la búsqueda.
    const tokens = tokenizarBusquedaEmpleado(search);

    // Assert: cada palabra queda sin tildes, en minúsculas y sin signos.
    expect(tokens).toEqual(['jose', 'nunezperez']);
    expect(normalizarTokenOpcionEmpleado('  Ána  ')).toBe('ana');
    expect(tokenizarBusquedaEmpleado('   ')).toEqual([]);
  });

  it('Debe parsear ids separados por comas sin elementos vacíos', () => {
    // Arrange: cadena con espacios y comas repetidas.
    const ids = ' uuid-1 , , uuid-2 ';

    // Act: obtener la lista de identificadores.
    const resultado = parsearIdsOpcionesEmpleado(ids);

    // Assert: se conservan solo los identificadores recortados.
    expect(resultado).toEqual(['uuid-1', 'uuid-2']);
    expect(parsearIdsOpcionesEmpleado(undefined)).toEqual([]);
  });

  it('Debe construir la consulta con activo, ids y todos los tokens de búsqueda', () => {
    // Arrange: todos los filtros habilitados.
    const consulta = construirConsultaOpcionesEmpleado({
      search: 'Ana Rossi 12345678',
      activo: true,
      ids: '019a0000-0000-7000-8000-000000000001,019a0000-0000-7000-8000-000000000002',
      limit: 25,
    });

    // Act: inspeccionar los fragmentos SQL y sus valores parametrizados.
    const sql = consulta.strings.join(' ');

    // Assert: se aplican todos los filtros con parámetros y sin concatenar texto libre.
    expect(sql).toContain('e.activo =');
    expect(sql).toContain('e.id IN');
    expect(sql).toContain('LIKE');
    expect(sql).toContain('LIMIT');
    expect(consulta.values).toEqual([
      true,
      '019a0000-0000-7000-8000-000000000001',
      '019a0000-0000-7000-8000-000000000002',
      '%ana%',
      '%rossi%',
      '%12345678%',
      25,
    ]);
  });

  it('Debe omitir el WHERE cuando no se envían filtros y respetar el límite', () => {
    // Arrange y Act: consulta base sin filtros opcionales.
    const consulta = construirConsultaOpcionesEmpleado({ limit: 50 });
    const sql = consulta.strings.join(' ');

    // Assert: solo se ordena y limita el catálogo.
    expect(sql).not.toContain('WHERE');
    expect(sql).toContain('ORDER BY e.apellido ASC, e.nombre ASC');
    expect(consulta.values).toEqual([50]);
  });

  it('Debe validar el esquema compartido: límite por defecto 50, máximo 500 e ids UUID', () => {
    // Arrange: entradas válidas e inválidas para el contrato de consulta.
    const porDefecto = OpcionesEmpleadoQuerySchema.safeParse({});
    const valida = OpcionesEmpleadoQuerySchema.safeParse({
      search: '  Ana ',
      activo: 'true',
      limit: '500',
      ids: '019a0000-0000-7000-8000-000000000001',
    });
    const limiteExcedido = OpcionesEmpleadoQuerySchema.safeParse({ limit: '501' });
    const idInvalido = OpcionesEmpleadoQuerySchema.safeParse({ ids: 'no-es-uuid' });

    // Act y Assert: defaults, coerción y rechazo de valores fuera de contrato.
    expect(porDefecto.success).toBe(true);
    expect(porDefecto.data).toMatchObject({ limit: 50 });
    expect(valida.success).toBe(true);
    expect(valida.data).toMatchObject({ search: 'Ana', activo: true, limit: 500 });
    expect(limiteExcedido.success).toBe(false);
    expect(idInvalido.success).toBe(false);
  });

  it('Debe validar la forma de la opción en el esquema compartido', () => {
    // Arrange: opción con los tres campos esperados.
    const opcion = { id: '019a0000-0000-7000-8000-000000000001', nombre_completo: 'Ana Pérez', nro_documento: '12345678' };

    // Act: validar con el contrato de respuesta.
    const resultado = EmpleadoOpcionSchema.safeParse(opcion);

    // Assert: el contrato acepta la opción y rechaza campos faltantes.
    expect(resultado.success).toBe(true);
    expect(EmpleadoOpcionSchema.safeParse({ id: opcion.id }).success).toBe(false);
  });
});
