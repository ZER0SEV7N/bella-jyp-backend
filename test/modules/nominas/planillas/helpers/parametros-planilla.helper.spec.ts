import { ConflictException } from '@nestjs/common';
import { cargarParametrosPlanilla } from '@/modules/nomina/planillas/helpers/parametros-planilla.helper';

const CODIGOS = ['RMV', 'UIT', 'ESSALUD_PCT', 'ONP_PCT', 'VIDA_LEY_PCT'];
const VALORES: Record<string, string> = {
  RMV: '1230',
  UIT: '5500',
  ESSALUD_PCT: '0.09',
  ONP_PCT: '0.13',
  VIDA_LEY_PCT: '0.0125',
};

const crearParametros = (vigenteHasta: Date | null) =>
  CODIGOS.map((codigo) => ({
    id: `param-${codigo}`,
    codigo,
    nombre: codigo,
    valor: VALORES[codigo],
    vigente_desde: new Date('2026-01-01'),
    vigente_hasta: vigenteHasta,
  }));

describe('cargarParametrosPlanilla - vigencias abiertas y respaldo controlado (4.10)', () => {
  it('Debe cargar los parámetros vigentes con vigente_hasta nulo para enero de 2027', async () => {
    // Arrange: los cinco parámetros tienen vigencia abierta desde 2026.
    const tx = {
      parametro_legal: {
        findMany: jest.fn().mockResolvedValue(crearParametros(null)),
      },
    } as never;
    const referencia = new Date('2027-01-31');

    // Act: cargar los parámetros legales de enero 2027.
    const resultado = await cargarParametrosPlanilla(tx, referencia, '2027-01');

    // Assert: se obtienen los valores abiertos sin lanzar conflicto.
    expect(resultado.valores).toEqual(VALORES);
    expect(resultado.parametros).toHaveLength(5);
  });

  it('Debe usar el último parámetro vencido como respaldo controlado si aún no hay valor 2027', async () => {
    // Arrange: todos los parámetros cerraron el 31-12-2026.
    const tx = {
      parametro_legal: {
        findMany: jest
          .fn()
          .mockResolvedValue(crearParametros(new Date('2026-12-31'))),
      },
    } as never;

    // Act: cargar los parámetros para enero 2027.
    const resultado = await cargarParametrosPlanilla(
      tx,
      new Date('2027-01-31'),
      '2027-01'
    );

    // Assert: reutiliza de forma controlada los últimos valores conocidos.
    expect(resultado.valores).toEqual(VALORES);
    expect(resultado.parametros.every((p) => p.vigente_hasta !== null)).toBe(
      true
    );
  });

  it('Debe rechazar parámetros con vigencias superpuestas en la fecha de referencia', async () => {
    // Arrange: UIT tiene dos vigencias activas simultáneas.
    const registros = crearParametros(null);
    registros.push({
      id: 'param-UIT-2',
      codigo: 'UIT',
      nombre: 'UIT duplicada',
      valor: '6000',
      vigente_desde: new Date('2026-06-01'),
      vigente_hasta: null,
    });
    const tx = {
      parametro_legal: {
        findMany: jest.fn().mockResolvedValue(registros),
      },
    } as never;

    // Act y Assert: rechaza el cálculo con conflicto explícito.
    await expect(
      cargarParametrosPlanilla(tx, new Date('2027-01-31'), '2027-01')
    ).rejects.toThrow(ConflictException);
  });

  it('Debe rechazar si falta por completo un parámetro legal obligatorio', async () => {
    // Arrange: no existe ninguna vigencia de VIDA_LEY_PCT.
    const registros = crearParametros(null).filter(
      (p) => p.codigo !== 'VIDA_LEY_PCT'
    );
    const tx = {
      parametro_legal: {
        findMany: jest.fn().mockResolvedValue(registros),
      },
    } as never;

    // Act y Assert: informa el parámetro faltante para el período.
    await expect(
      cargarParametrosPlanilla(tx, new Date('2027-01-31'), '2027-01')
    ).rejects.toThrow('Debe existir una sola vigencia de VIDA_LEY_PCT para 2027-01.');
  });
});
