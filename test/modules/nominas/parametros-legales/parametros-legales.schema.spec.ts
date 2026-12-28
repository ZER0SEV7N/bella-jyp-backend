import {
  CrearParametroLegalSchema,
  ListarParametrosLegalesQuerySchema,
} from '@/modules/nomina/parametros-legales/schemas/parametros-legales.schema';

describe('Parámetros legales - contratos Zod (PLA-M7)', () => {
  it('Debe normalizar el código del filtro de listado a mayúsculas', () => {
    // Arrange y Act
    const resultado = ListarParametrosLegalesQuerySchema.parse({
      codigo: ' rmv ',
    });

    // Assert
    expect(resultado).toEqual({ codigo: 'RMV' });
  });

  it('Debe normalizar el alta y dejar la vigencia y descripción abiertas por defecto', () => {
    // Arrange y Act
    const resultado = CrearParametroLegalSchema.parse({
      codigo: 'uit',
      nombre: ' Unidad Impositiva Tributaria ',
      valor: '5500',
      vigente_desde: '2027-01-01',
    });

    // Assert
    expect(resultado).toEqual({
      codigo: 'UIT',
      nombre: 'Unidad Impositiva Tributaria',
      valor: 5500,
      vigente_desde: '2027-01-01',
      vigente_hasta: null,
      descripcion: null,
    });
  });

  it('Debe aceptar valor numérico y descripción con vigencia cerrada', () => {
    // Arrange y Act
    const resultado = CrearParametroLegalSchema.parse({
      codigo: 'ESSALUD_PCT',
      nombre: 'Aporte EsSalud',
      valor: 0.09,
      vigente_desde: '2027-01-01',
      vigente_hasta: '2027-12-31',
      descripcion: '  Ley 26790  ',
    });

    // Assert
    expect(resultado.valor).toBe(0.09);
    expect(resultado.vigente_hasta).toBe('2027-12-31');
    expect(resultado.descripcion).toBe('Ley 26790');
  });

  it('Debe rechazar fechas inexistentes, rangos invertidos, valores negativos y códigos inválidos', () => {
    // Arrange
    const base = {
      codigo: 'RMV',
      nombre: 'Remuneración Mínima Vital',
      valor: 1230,
      vigente_desde: '2027-01-01',
    };

    // Act y Assert
    expect(
      CrearParametroLegalSchema.safeParse({
        ...base,
        vigente_desde: '2027-02-30',
      }).success
    ).toBe(false);
    expect(
      CrearParametroLegalSchema.safeParse({
        ...base,
        vigente_hasta: '2026-12-31',
      }).success
    ).toBe(false);
    expect(
      CrearParametroLegalSchema.safeParse({ ...base, valor: -1 }).success
    ).toBe(false);
    expect(
      CrearParametroLegalSchema.safeParse({ ...base, valor: '1.12345' })
        .success
    ).toBe(false);
    expect(
      CrearParametroLegalSchema.safeParse({ ...base, codigo: 'RMV-1' }).success
    ).toBe(false);
  });
});
