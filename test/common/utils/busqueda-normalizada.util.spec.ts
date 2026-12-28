import {
  buscarEmpleadoIdsPorBusqueda,
  construirCondicionBusquedaEmpleado,
  normalizarTextoBusqueda,
  normalizarTokenBusqueda,
  tokenizarBusqueda,
} from '@/common/utils/busqueda-normalizada.util';

describe('Búsqueda normalizada reutilizable (EMP-F5)', () => {
  it('Debe normalizar tildes, mayúsculas y signos en tokens de búsqueda', () => {
    // Arrange: texto con tildes, mayúsculas, guiones y espacios múltiples.
    const texto = '  Demo   Contador  ';

    // Act
    const tokens = tokenizarBusqueda(texto);

    // Assert: todas las palabras quedan normalizadas y sin vacíos.
    expect(tokens).toEqual(['demo', 'contador']);
    expect(normalizarTokenBusqueda('NÚÑEZ-Pérez 01')).toBe('nunezperez01');
    expect(normalizarTextoBusqueda('José Ángel')).toBe('jose angel');
    expect(tokenizarBusqueda('   ')).toEqual([]);
    expect(tokenizarBusqueda(undefined)).toEqual([]);
  });

  it('Debe construir una condición SQL multi-palabra con todos los tokens en AND', () => {
    // Arrange y Act: dos palabras y versión que incluye el correo.
    const condicion = construirCondicionBusquedaEmpleado(['demo', 'contador']);
    const conEmail = construirCondicionBusquedaEmpleado(['ana'], true);

    // Assert: traducción SQL sin unaccent y parámetros solo para los patrones.
    expect(condicion.strings.join(' ')).toContain('translate(lower(concat_ws');
    expect(condicion.strings.join(' ')).toContain('LIKE');
    expect(condicion.strings.join(' ')).toContain(' AND ');
    expect(condicion.values).toEqual(['%demo%', '%contador%']);
    expect(conEmail.strings.join(' ')).toContain('e.email');
    expect(conEmail.values).toEqual(['%ana%']);
    expect(construirCondicionBusquedaEmpleado([]).strings.join(' ')).toContain(
      'TRUE'
    );
  });

  it('Debe buscar identificadores de empleados con búsqueda multi-palabra', async () => {
    // Arrange: Prisma devuelve los IDs que cumplen la condición normalizada.
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'emp-1' }, { id: 'emp-2' }]),
    };

    // Act: buscar "Demo Contador".
    const ids = await buscarEmpleadoIdsPorBusqueda(
      prisma as never,
      'Demo Contador',
      { incluirEmail: true }
    );

    // Assert: se parametrizan los dos tokens y se devuelven los IDs encontrados.
    expect(ids).toEqual(['emp-1', 'emp-2']);
    const consulta = prisma.$queryRaw.mock.calls[0][0];
    expect(consulta.values).toEqual(['%demo%', '%contador%']);
    expect(consulta.strings.join(' ')).toContain('FROM empleados e');
  });

  it('Debe devolver null y no consultar la base cuando la búsqueda está vacía', async () => {
    // Arrange
    const prisma = { $queryRaw: jest.fn() };

    // Act
    const ids = await buscarEmpleadoIdsPorBusqueda(prisma as never, '   ');

    // Assert
    expect(ids).toBeNull();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});
