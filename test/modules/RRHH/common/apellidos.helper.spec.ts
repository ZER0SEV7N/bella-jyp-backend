import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  resolverApellidos,
  resolverApellidosEdicion,
  separarApellido,
} from '@/modules/RRHH/common/apellidos.helper';

describe('apellidos.helper - INT-F5', () => {
  it('Debe separar un apellido completo en paterno y materno', () => {
    // Arrange: apellido compuesto separado por espacios.
    const apellido = '  Ramos   Demo  ';

    // Act
    const resultado = separarApellido(apellido);

    // Assert: el primer token es paterno y el resto conserva el materno normalizado.
    expect(resultado).toEqual({ paterno: 'Ramos', materno: 'Demo' });
  });

  it('Debe dejar el materno vacío cuando solo hay un apellido', () => {
    // Arrange y Act
    const resultado = separarApellido('Pérez');

    // Assert
    expect(resultado).toEqual({ paterno: 'Pérez', materno: '' });
  });

  it('Debe derivar apellidos separados cuando solo llega el apellido completo', () => {
    // Arrange: alta legada solo con campo apellido.
    const entrada = { apellido: 'Quispe Rojas' };

    // Act
    const resultado = resolverApellidos(entrada);

    // Assert: conserva apellido y llena ambos componentes.
    expect(resultado).toEqual({
      apellido: 'Quispe Rojas',
      apellido_paterno: 'Quispe',
      apellido_materno: 'Rojas',
    });
  });

  it('Debe componer el apellido completo cuando llegan paterno y materno separados', () => {
    // Arrange: formulario con apellidos separados y sin apellido completo.
    const entrada = {
      apellido_paterno: 'Quispe',
      apellido_materno: 'Rojas',
    };

    // Act
    const resultado = resolverApellidos(entrada);

    // Assert: sincroniza apellido para compatibilidad con el frontend actual.
    expect(resultado).toEqual({
      apellido: 'Quispe Rojas',
      apellido_paterno: 'Quispe',
      apellido_materno: 'Rojas',
    });
  });

  it('Debe respetar el cambio de apellido completo en una edición parcial', () => {
    // Arrange: el legajo tenía apellidos separados previos y se envía solo el nuevo apellido.
    const actual = {
      apellido: 'Quispe Rojas',
      apellido_paterno: 'Quispe',
      apellido_materno: 'Rojas',
    };
    const payload = { apellido: 'Ramírez Silva' };

    // Act
    const resultado = resolverApellidosEdicion(payload, actual);

    // Assert: se derivan los nuevos componentes sin mezclar los anteriores.
    expect(resultado).toEqual({
      apellido: 'Ramírez Silva',
      apellido_paterno: 'Ramírez',
      apellido_materno: 'Silva',
    });
  });

  it('Debe conservar los apellidos actuales si la edición no los envía', () => {
    // Arrange: payload de edición de otro campo.
    const actual = {
      apellido: 'Quispe Rojas',
      apellido_paterno: 'Quispe',
      apellido_materno: 'Rojas',
    };

    // Act
    const resultado = resolverApellidosEdicion({ nombre: 'Ana' }, actual);

    // Assert: no se pierden los apellidos existentes.
    expect(resultado).toEqual({
      apellido: 'Quispe Rojas',
      apellido_paterno: 'Quispe',
      apellido_materno: 'Rojas',
    });
  });

  it('Debe incluir la migración con backfill seguro y las columnas en el esquema', () => {
    // Arrange: migración incremental y esquema Prisma de empleados.
    const migracion = readFileSync(
      join(
        process.cwd(),
        'prisma/migrations/20261215120000_apellidos_separados_int_f5/migration.sql'
      ),
      'utf8'
    );
    const schema = readFileSync(
      join(process.cwd(), 'prisma/schema.prisma'),
      'utf8'
    );

    // Act y Assert: columnas nuevas, backfill desde apellido sin borrar el apellido original.
    expect(migracion).toMatch(/ADD COLUMN "apellido_paterno"/);
    expect(migracion).toMatch(/ADD COLUMN "apellido_materno"/);
    expect(migracion).toMatch(/UPDATE "empleados"[\s\S]*split_part/);
    expect(migracion).toMatch(/"apellido_materno"[\s\S]*substr/);
    expect(migracion).not.toMatch(/DROP INDEX|DROP TRIGGER|ALTER TABLE "novedad_planilla"/);
    expect(schema).toMatch(/apellido_paterno\s+String\?\s+@db\.VarChar\(100\)/);
    expect(schema).toMatch(/apellido_materno\s+String\?\s+@db\.VarChar\(100\)/);
  });
});
