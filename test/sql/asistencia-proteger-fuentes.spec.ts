// test/sql/asistencia-proteger-fuentes.spec.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Regresión de ASI-F6 (D3): el trigger debe aceptar marcaciones de un colaborador cesado
 * siempre que la fecha caiga dentro de su vínculo, sin exigir `deleted_at IS NULL`.
 * Se validan la instalación completa, el script de objetos y la migración.
 */
const RUTAS = [
  'scripts/basededatos.sql',
  'prisma/asistencia-payroll-instalar-objetos.sql',
  'prisma/migrations/20261128100000_asistencia_marcaciones_cesado/migration.sql',
] as const;

const FIN = 'END $$;';

function leerFuncion(ruta: string): string {
  const sql = readFileSync(resolve(process.cwd(), ruta), 'utf8');
  const inicio = sql.indexOf(
    'CREATE OR REPLACE FUNCTION asistencia_proteger_fuentes()'
  );
  const fin = sql.indexOf(FIN, inicio);
  return sql.slice(inicio, fin + FIN.length);
}

function ramaMarcaciones(funcion: string): string {
  const inicio = funcion.indexOf(
    "IF TG_TABLE_NAME = 'asistencia_marcacion' THEN"
  );
  const fin = funcion.indexOf(
    "ELSIF TG_TABLE_NAME = 'asistencia_decision' THEN",
    inicio
  );
  return funcion.slice(inicio, fin);
}

describe('asistencia_proteger_fuentes (ASI-F6)', () => {
  it.each(RUTAS)('Debe admitir marcaciones de cesados en %s', (ruta) => {
    // Arrange
    const funcion = leerFuncion(ruta);

    // Act
    const rama = ramaMarcaciones(funcion);

    // Assert
    expect(rama).toContain('AND fecha_inicio IS NOT NULL');
    expect(rama).toContain('fecha_cese IS NULL OR');
    expect(rama).toContain('<= fecha_cese');
    expect(rama).not.toContain('deleted_at IS NULL');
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

  it('Debe conservar los índices parciales y no borrarlos en la migración', () => {
    // Arrange
    const instalacion = readFileSync(resolve(process.cwd(), RUTAS[0]), 'utf8');
    const migracion = readFileSync(resolve(process.cwd(), RUTAS[2]), 'utf8');
    const indices = ['uq_novedad_dso_aprobada', 'uq_contrato_vigente'];

    // Act
    const presentes = indices.map((indice) => instalacion.includes(indice));
    const creaFuncion = migracion.includes(
      'CREATE OR REPLACE FUNCTION asistencia_proteger_fuentes()'
    );
    const borraIndice = /DROP\s+INDEX/i.test(migracion);

    // Assert
    expect(presentes).toEqual([true, true]);
    expect(creaFuncion).toBe(true);
    expect(borraIndice).toBe(false);
  });
});
