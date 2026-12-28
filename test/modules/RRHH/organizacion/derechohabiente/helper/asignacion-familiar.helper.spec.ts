import {
  edadCumplidaEnFecha,
  esHijoCalificado,
  esSustentoVigente,
  recalcularAsignacionFamiliar,
} from '@/modules/RRHH/organizacion/use-cases/derechohabiente/helper/asignacion-familiar.helper';

describe('Asignación familiar de hijos (DH-F4)', () => {
  const referencia = new Date('2026-12-28T00:00:00.000Z');
  const hijoBase = {
    vinculo: 'HIJO_MENOR',
    fecha_nacimiento: new Date('2015-06-15T00:00:00.000Z'),
    activo: true,
    deleted_at: null,
    documentos: [],
  };

  it('Debe calcular la edad cumplida respetando el día del cumpleaños', () => {
    // Arrange y Act
    const antes = edadCumplidaEnFecha(
      new Date('2008-12-29T00:00:00.000Z'),
      referencia
    );
    const cumple = edadCumplidaEnFecha(
      new Date('2008-12-28T00:00:00.000Z'),
      referencia
    );

    // Assert
    expect(antes).toBe(17);
    expect(cumple).toBe(18);
  });

  it('Debe reconocer solo sustentos activos, no eliminados y sin vencer', () => {
    // Arrange
    const base = {
      tipo_documento: 'CONSTANCIA_ESTUDIOS',
      vigente: true,
      deleted_at: null,
      fecha_vencimiento: null,
    };

    // Act y Assert
    expect(esSustentoVigente(base, referencia)).toBe(true);
    expect(
      esSustentoVigente(
        { ...base, fecha_vencimiento: new Date('2026-12-28T00:00:00.000Z') },
        referencia
      )
    ).toBe(true);
    expect(
      esSustentoVigente(
        { ...base, fecha_vencimiento: new Date('2026-12-27T00:00:00.000Z') },
        referencia
      )
    ).toBe(false);
    expect(esSustentoVigente({ ...base, vigente: false }, referencia)).toBe(
      false
    );
    expect(
      esSustentoVigente(
        { ...base, deleted_at: new Date('2026-12-01T00:00:00.000Z') },
        referencia
      )
    ).toBe(false);
  });

  it('Debe calificar a un hijo menor de 18 y excluir vínculos que no son hijos', () => {
    // Arrange y Act
    const menor = esHijoCalificado(hijoBase, referencia);
    const conyuge = esHijoCalificado(
      {
        ...hijoBase,
        vinculo: 'CONYUGE',
        fecha_nacimiento: new Date('1995-01-01T00:00:00.000Z'),
      },
      referencia
    );
    const inactivo = esHijoCalificado(
      { ...hijoBase, activo: false },
      referencia
    );

    // Assert
    expect(menor).toBe(true);
    expect(conyuge).toBe(false);
    expect(inactivo).toBe(false);
  });

  it('Debe quitar la asignación a un HIJO_MENOR que cumple 18 sin sustento', () => {
    // Arrange
    const cumple18 = {
      ...hijoBase,
      fecha_nacimiento: new Date('2008-12-28T00:00:00.000Z'),
    };

    // Act y Assert
    expect(esHijoCalificado(cumple18, referencia)).toBe(false);
  });

  it('Debe mantener al hijo de 18 con sustento vigente de estudios o incapacidad', () => {
    // Arrange
    const cumple18 = {
      ...hijoBase,
      fecha_nacimiento: new Date('2008-12-28T00:00:00.000Z'),
    };
    const estudio = {
      tipo_documento: 'CONSTANCIA_ESTUDIOS',
      vigente: true,
      deleted_at: null,
      fecha_vencimiento: null,
    };
    const incapacidad = {
      tipo_documento: 'CERTIFICADO_INCAPACIDAD',
      vigente: true,
      deleted_at: null,
      fecha_vencimiento: null,
    };
    const estudioVencido = {
      ...estudio,
      fecha_vencimiento: new Date('2026-12-01T00:00:00.000Z'),
    };

    // Act y Assert
    expect(
      esHijoCalificado({ ...cumple18, documentos: [estudio] }, referencia)
    ).toBe(true);
    expect(
      esHijoCalificado({ ...cumple18, documentos: [incapacidad] }, referencia)
    ).toBe(true);
    expect(
      esHijoCalificado(
        { ...cumple18, documentos: [estudioVencido] },
        referencia
      )
    ).toBe(false);
  });

  it('Debe calificar al hijo mayor estudiante hasta 28 años y al incapacitado sin tope de edad', () => {
    // Arrange y Act
    const estudiante = esHijoCalificado(
      {
        ...hijoBase,
        vinculo: 'HIJO_MAYOR_ESTUDIANTE',
        fecha_nacimiento: new Date('2004-01-01T00:00:00.000Z'),
      },
      referencia
    );
    const estudianteMayor = esHijoCalificado(
      {
        ...hijoBase,
        vinculo: 'HIJO_MAYOR_ESTUDIANTE',
        fecha_nacimiento: new Date('1997-01-01T00:00:00.000Z'),
      },
      referencia
    );
    const incapacitado = esHijoCalificado(
      {
        ...hijoBase,
        vinculo: 'HIJO_MAYOR_INCAPACITADO',
        fecha_nacimiento: new Date('1985-01-01T00:00:00.000Z'),
      },
      referencia
    );

    // Assert
    expect(estudiante).toBe(true);
    expect(estudianteMayor).toBe(false);
    expect(incapacitado).toBe(true);
  });

  it('Debe recalcular y actualizar al titular solo cuando cambia su bandera', async () => {
    // Arrange: hay un hijo menor calificado y el titular no tenía la asignación.
    const tx = {
      derechohabientes: { findMany: jest.fn() },
      empleados: { findUnique: jest.fn(), update: jest.fn() },
    };
    tx.derechohabientes.findMany.mockResolvedValue([
      { ...hijoBase, vinculo: 'HIJO_MENOR' },
    ]);
    tx.empleados.findUnique.mockResolvedValue({ asig_familiar: false });

    // Act
    const resultado = await recalcularAsignacionFamiliar(
      tx as never,
      'emp-1',
      referencia
    );

    // Assert
    expect(resultado).toBe(true);
    expect(tx.empleados.update).toHaveBeenCalledWith({
      where: { id: 'emp-1' },
      data: { asig_familiar: true },
    });
  });

  it('Debe retirar la asignación cuando ya no queda ningún hijo calificado', async () => {
    // Arrange: solo queda un hijo que cumplió 18 sin sustento y el titular tenía true.
    const tx = {
      derechohabientes: { findMany: jest.fn() },
      empleados: { findUnique: jest.fn(), update: jest.fn() },
    };
    tx.derechohabientes.findMany.mockResolvedValue([
      {
        ...hijoBase,
        fecha_nacimiento: new Date('2008-12-28T00:00:00.000Z'),
      },
    ]);
    tx.empleados.findUnique.mockResolvedValue({ asig_familiar: true });

    // Act
    const resultado = await recalcularAsignacionFamiliar(
      tx as never,
      'emp-1',
      referencia
    );

    // Assert
    expect(resultado).toBe(false);
    expect(tx.empleados.update).toHaveBeenCalledWith({
      where: { id: 'emp-1' },
      data: { asig_familiar: false },
    });
  });

  it('Debe evitar actualizar al titular si la bandera ya coincide', async () => {
    // Arrange
    const tx = {
      derechohabientes: { findMany: jest.fn().mockResolvedValue([]) },
      empleados: {
        findUnique: jest.fn().mockResolvedValue({ asig_familiar: false }),
        update: jest.fn(),
      },
    };

    // Act
    const resultado = await recalcularAsignacionFamiliar(
      tx as never,
      'emp-1',
      referencia
    );

    // Assert
    expect(resultado).toBe(false);
    expect(tx.empleados.update).not.toHaveBeenCalled();
  });
});
