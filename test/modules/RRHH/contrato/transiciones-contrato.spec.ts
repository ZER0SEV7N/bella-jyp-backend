import {
  TRANSICIONES_CONTRATO,
  puedeTransicionarContrato,
  validarTransicionContrato,
} from '@/modules/RRHH/contrato/domain/transiciones-contrato';

describe('TRANSICIONES_CONTRATO - matriz declarativa (CON-F2)', () => {
  it('Debe permitir solo las transiciones declaradas desde VIGENTE y la reversión controlada de RENOVADO', () => {
    // Arrange y Act
    const permitidasVigente = TRANSICIONES_CONTRATO.VIGENTE;
    const permitidasRenovado = TRANSICIONES_CONTRATO.RENOVADO;

    // Assert
    expect(permitidasVigente).toEqual([
      'RENOVADO',
      'VENCIDO',
      'FINALIZADO',
      'ANULADO',
    ]);
    expect(permitidasRenovado).toEqual(['VIGENTE']);
    expect(TRANSICIONES_CONTRATO.VENCIDO).toEqual([]);
    expect(TRANSICIONES_CONTRATO.FINALIZADO).toEqual([]);
    expect(TRANSICIONES_CONTRATO.ANULADO).toEqual([]);
  });

  it('Debe rechazar una transición no permitida con BadRequestException', () => {
    // Arrange
    const estadoInvalido = 'ANULADO';
    const hacia = 'VIGENTE';

    // Act y Assert
    expect(puedeTransicionarContrato(estadoInvalido, hacia)).toBe(false);
    expect(() =>
      validarTransicionContrato(estadoInvalido, hacia, 'reabrir')
    ).toThrow('No se puede reabrir un contrato en estado ANULADO.');
  });

  it('Debe aceptar la reversión controlada de RENOVADO a VIGENTE', () => {
    // Arrange y Act
    const permitido = puedeTransicionarContrato('RENOVADO', 'VIGENTE');

    // Assert
    expect(permitido).toBe(true);
    expect(() =>
      validarTransicionContrato('RENOVADO', 'VIGENTE', 'revertir')
    ).not.toThrow();
  });
});
