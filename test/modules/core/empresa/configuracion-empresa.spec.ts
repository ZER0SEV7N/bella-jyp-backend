import {
  ActualizarConfiguracionEmpresaSchema,
  REGIMENES_LABORALES_EMPRESA,
} from '@/modules/core/empresa/schemas/configuracion-empresa.schema';

describe('Configuración de empresa - contrato Zod (PLA-M7)', () => {
  it.each([...REGIMENES_LABORALES_EMPRESA])(
    'Debe aceptar el régimen laboral %s y normalizar la cuenta vacía a null',
    (regimen) => {
      // Arrange y Act
      const resultado = ActualizarConfiguracionEmpresaSchema.parse({
        razon_social: '  J&P PERIFERICOS SAC  ',
        ruc: '20545122520',
        direccion: ' Jr. Emilio Fernández 160 ',
        regimen_laboral: regimen,
        cuenta_cargo: '   ',
      });

      // Assert
      expect(resultado).toEqual({
        razon_social: 'J&P PERIFERICOS SAC',
        ruc: '20545122520',
        direccion: 'Jr. Emilio Fernández 160',
        regimen_laboral: regimen,
        cuenta_cargo: null,
      });
    }
  );

  it('Debe aceptar una cuenta de cargo de trece dígitos', () => {
    // Arrange y Act
    const resultado = ActualizarConfiguracionEmpresaSchema.parse({
      razon_social: 'J&P SAC',
      ruc: '20545122520',
      direccion: 'Lima',
      regimen_laboral: 'GENERAL',
      cuenta_cargo: '1910000000099',
    });

    // Assert
    expect(resultado.cuenta_cargo).toBe('1910000000099');
  });

  it('Debe rechazar RUC, cuenta de cargo y régimen inválidos', () => {
    // Arrange
    const base = {
      razon_social: 'J&P SAC',
      ruc: '20545122520',
      direccion: 'Lima',
      regimen_laboral: 'GENERAL',
    };

    // Act y Assert
    expect(
      ActualizarConfiguracionEmpresaSchema.safeParse({ ...base, ruc: '123' })
        .success
    ).toBe(false);
    expect(
      ActualizarConfiguracionEmpresaSchema.safeParse({
        ...base,
        cuenta_cargo: '123',
      }).success
    ).toBe(false);
    expect(
      ActualizarConfiguracionEmpresaSchema.safeParse({
        ...base,
        regimen_laboral: 'MYPE',
      }).success
    ).toBe(false);
  });
});
