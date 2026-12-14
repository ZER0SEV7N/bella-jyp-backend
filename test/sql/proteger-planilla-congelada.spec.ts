// test/sql/proteger-planilla-congelada.spec.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Regresión de PLA-F10: PostgreSQL rechaza la función si un RAISE tiene más argumentos
 * que marcadores `%` ("too many parameters specified for RAISE"). Se validan las tres
 * copias del trigger para que la instalación y la migración no vuelvan a divergir.
 */
const RUTAS = [
  'scripts/basededatos.sql',
  'prisma/asistencia-payroll-instalar-objetos.sql',
  'prisma/migrations/20261213150000_planilla_diagnostico_declaracion/migration.sql',
] as const;

function leerFuncion(ruta: string): string {
  const sql = readFileSync(resolve(process.cwd(), ruta), 'utf8');
  const inicio = sql.indexOf(
    'CREATE OR REPLACE FUNCTION proteger_planilla_congelada()'
  );
  const fin = sql.indexOf('END $$;', inicio);
  return sql.slice(inicio, fin);
}

function buscarRaise(funcion: string, texto: string): string | undefined {
  return funcion
    .split('\n')
    .map((linea) => linea.trim())
    .find(
      (linea) => linea.includes(texto) && linea.startsWith('RAISE EXCEPTION')
    );
}

describe('proteger_planilla_congelada (PLA-F10)', () => {
  it.each(RUTAS)(
    'Debe declarar sin argumentos sobrantes en el RAISE de %s',
    (ruta) => {
      // Arrange
      const funcion = leerFuncion(ruta);

      // Act
      const raise = buscarRaise(
        funcion,
        'solo se admite declarar la planilla congelada.'
      );

      // Assert
      expect(raise).toBeDefined();
      expect(raise).not.toContain(', OLD.periodo');
      expect(raise).toMatch(
        /^RAISE EXCEPTION '[^']*solo se admite declarar la planilla congelada\.' USING ERRCODE = '23514';$/
      );
    }
  );

  it('Debe conservar el argumento del RAISE que sí tiene marcador %', () => {
    // Arrange
    const funcion = leerFuncion(RUTAS[0]);

    // Act
    const raise = buscarRaise(funcion, 'el período % es inmutable.');

    // Assert
    expect(raise).toContain(", OLD.periodo USING ERRCODE = '23514';");
  });

  it('Debe mantener iguales las tres definiciones del trigger', () => {
    // Arrange
    const rutas: readonly string[] = RUTAS;

    // Act
    const definiciones = rutas.map((ruta) =>
      leerFuncion(ruta).replace(/\s+/g, ' ').trim()
    );

    // Assert
    expect(new Set(definiciones).size).toBe(1);
  });
});
