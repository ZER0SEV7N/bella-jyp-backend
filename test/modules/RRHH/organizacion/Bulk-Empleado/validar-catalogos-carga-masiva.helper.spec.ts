import { validarCatalogosFilaCarga } from '@/modules/RRHH/organizacion/use-cases/carga-masiva/helpers/validar-catalogos-carga-masiva.helper';
import type { ContextoCatalogosCargaMasiva } from '@/modules/RRHH/organizacion/use-cases/carga-masiva/helpers/catalogos-carga-masiva.helper';
import type { CargaMasivaFilaDTO } from '@jyp/shared-contracts';

describe('validarCatalogosFilaCarga - CMA-F2/F3', () => {
  const filaBase = {
    tipo_documento: 'DNI',
    area: 'Sistemas',
    cargo: 'Desarrollador',
    jornada: 'Turno Mañana',
    regimen_pension: 'ONP',
    tipo_afp: null,
    banco_sueldo: 'BCP',
    banco_cts: null,
  } as unknown as CargaMasivaFilaDTO;

  const contextoBase = {
    tipoDocumento: new Map([['dni', { id: 'doc-1', tipo_documento: 'DNI' }]]),
    area: new Map([['sistemas', { id: 'area-1', nombre: 'Sistemas' }]]),
    cargo: new Map([
      ['area-1::desarrollador', { id: 'cargo-1', nombre: 'Desarrollador' }],
    ]),
    jornada: new Map([['turno mañana', { id: 'jornada-1', activo: true }]]),
    regimenOnp: { id: 'reg-onp', nombre: 'ONP' },
    regimenAfp: { id: 'reg-afp', nombre: 'SPP' },
    tipoAfp: new Map([['integra', { id: 'afp-1', nombre: 'INTEGRA' }]]),
    banco: new Map([['bcp', { id: 'banco-1', nombre: 'BCP' }]]),
  } as unknown as ContextoCatalogosCargaMasiva;

  it('Debe aceptar una fila con todos sus catálogos existentes', () => {
    // Arrange y Act
    const errores = validarCatalogosFilaCarga(filaBase, contextoBase);

    // Assert
    expect(errores).toEqual([]);
  });

  it('Debe rechazar área inexistente y cargo de otra área', () => {
    // Arrange: área ausente y luego cargo ausente en un área existente.
    const sinArea = validarCatalogosFilaCarga(
      { ...filaBase, area: 'Inexistente' },
      contextoBase
    );
    const sinCargo = validarCatalogosFilaCarga(
      { ...filaBase, cargo: 'Contador' },
      contextoBase
    );

    // Assert
    expect(sinArea).toEqual([
      expect.objectContaining({
        columna: 'area',
        mensaje: expect.stringContaining('no existe'),
      }),
    ]);
    expect(sinCargo).toEqual([
      expect.objectContaining({
        columna: 'cargo',
        mensaje: expect.stringContaining('no existe'),
      }),
    ]);
  });

  it('Debe rechazar sueldo_basico fuera del rango salarial del cargo (ORG-M1)', () => {
    // Arrange: el cargo existe con rango 1130-3000 y la fila paga menos del mínimo.
    const contexto = {
      ...contextoBase,
      cargo: new Map([
        [
          'area-1::desarrollador',
          {
            id: 'cargo-1',
            nombre: 'Desarrollador',
            sueldo_minimo: 1130,
            sueldo_maximo: 3000,
          },
        ],
      ]),
    } as unknown as ContextoCatalogosCargaMasiva;

    // Act
    const errores = validarCatalogosFilaCarga(
      { ...filaBase, sueldo_basico: 1000 } as CargaMasivaFilaDTO,
      contexto
    );

    // Assert
    expect(errores).toEqual([
      expect.objectContaining({
        columna: 'sueldo_basico',
        mensaje: expect.stringContaining('entre S/ 1130 y S/ 3000'),
      }),
    ]);
  });

  it('Debe rechazar jornada, AFP y bancos inexistentes', () => {
    // Arrange
    const fila = {
      ...filaBase,
      jornada: 'Turno Noche',
      regimen_pension: 'AFP',
      tipo_afp: 'PRIMA',
      banco_sueldo: 'Banco Fantasma',
      banco_cts: 'Otro Banco',
    } as unknown as CargaMasivaFilaDTO;

    // Act
    const errores = validarCatalogosFilaCarga(fila, contextoBase);

    // Assert
    expect(errores.map((error) => error.columna)).toEqual([
      'jornada',
      'tipo_afp',
      'banco_sueldo',
      'banco_cts',
    ]);
  });
});
