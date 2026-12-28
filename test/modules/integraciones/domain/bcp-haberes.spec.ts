import {
  cabeceraBanco,
  detalleBcp,
} from '@/modules/integraciones/domain/banco-haberes';
import {
  filaExportacion,
  configuracionExportacion,
} from '../../../fixtures/exportacion.fixture';
describe('Nuevo Telecrédito BCP', () => {
  it('Debe escribir el abono con longitud, moneda e importe exactos', () => {
    // Arrange: abono ficticio con cuenta de ahorros BCP de 14 dígitos.
    const fila = filaExportacion(),
      config = configuracionExportacion();
    // Act: serializar un registro de abono.
    const r = detalleBcp(fila, config);
    // Assert: 195 bytes Latin1; el importe incluye punto y el control usa la cuenta sin sus tres primeros dígitos.
    expect(Buffer.byteLength(r.linea, 'latin1')).toBe(195);
    expect(r.linea.slice(173, 177)).toBe('0001');
    expect(r.linea.slice(-18)).toBe('00000000001306.20S');
    expect(r.control).toBe(BigInt(fila.cuenta!.slice(3)));
  });
  it('Debe sumar cargo y abonos en la cabecera oficial de 113 posiciones', () => {
    // Arrange: valores de control independientes y total con centavos.
    const config = configuracionExportacion();
    // Act: generar la cabecera.
    const r = cabeceraBanco(config, 2, '600.20', 1381139266n);
    // Assert: ancho, cantidad, fecha y checksum independientes de flotantes binarios.
    expect(r.length).toBe(113);
    expect(r.slice(0, 15)).toBe('100000220261030');
    expect(BigInt(r.slice(-15))).toBe(
      1381139266n + BigInt(config.cuenta_cargo!.slice(3))
    );
  });
  it('Debe rechazar una cuenta mal formada en vez de truncarla', () => {
    // Arrange: cuenta ficticia más larga que el campo de ahorros.
    const fila = { ...filaExportacion(), cuenta: '123456789012345' };
    // Act: intentar serializarla.
    const operar = () => detalleBcp(fila, configuracionExportacion());
    // Assert: el archivo inválido no se presenta como exitoso.
    expect(operar).toThrow('14 dígitos');
  });
  it.each([
    ['SUELDO', 'A'],
    ['AHORROS', 'A'],
  ])('Debe deducir el tipo A para %s cuando no llega el mapa manual', (tipo, esperado) => {
    // Arrange: el dato financiero es de ahorros o cuenta sueldo y el request no envía el mapa.
    const fila = { ...filaExportacion(), tipo_cuenta_sueldo: tipo as never };
    const config = {
      ...configuracionExportacion(),
      tipos_cuenta_abono: undefined,
    };
    // Act: serializar el abono sin mapa explícito.
    const resultado = detalleBcp(fila, config);
    // Assert: SUELDO y AHORROS se exportan como cuenta de ahorros A.
    expect(resultado.linea[1]).toBe(esperado);
    expect(resultado.linea.slice(2, 16)).toBe(fila.cuenta!.slice(0, 14));
    expect(resultado.control).toBe(BigInt(fila.cuenta!.slice(3)));
  });

  it('Debe deducir el tipo C desde CORRIENTE cuando no llega el mapa manual', () => {
    // Arrange: cuenta corriente de 13 dígitos.
    const fila = {
      ...filaExportacion(),
      cuenta: '1910000000099',
      tipo_cuenta_sueldo: 'CORRIENTE' as const,
    };
    const config = {
      ...configuracionExportacion(),
      tipos_cuenta_abono: undefined,
    };
    // Act: serializar el abono.
    const resultado = detalleBcp(fila, config);
    // Assert: CORRIENTE se exporta como C y conserva el ancho de 13 dígitos.
    expect(resultado.linea[1]).toBe('C');
    expect(resultado.linea.slice(2, 15)).toBe(fila.cuenta);
    expect(resultado.linea).toHaveLength(195);
  });

  it('Debe deducir el tipo B cuando el colaborador solo tiene CCI', () => {
    // Arrange: no hay cuenta local, solo CCI de 20 dígitos.
    const fila = {
      ...filaExportacion(),
      cuenta: null,
      cci: '00219100000000000001',
      tipo_cuenta_sueldo: 'AHORROS' as const,
    };
    const config = {
      ...configuracionExportacion(),
      tipos_cuenta_abono: undefined,
    };
    // Act: serializar el abono interbancario.
    const resultado = detalleBcp(fila, config);
    // Assert: sin cuenta local se usa B con el CCI y su control desde la posición 10.
    expect(resultado.linea[1]).toBe('B');
    expect(resultado.linea.slice(2, 18)).toBe(fila.cci.slice(0, 16));
    expect(resultado.control).toBe(BigInt(fila.cci.slice(10)));
  });
});

describe('BCP: cuentas, controles y límites de registros', () => {
  it.each([
    ['A', 14, '00000000000002'],
    ['C', 13, '0000000000002'],
    ['M', 13, '0000000000002'],
    ['B', 20, '00000000000000000002'],
  ])(
    'Debe usar el ancho específico de la cuenta %s',
    (tipo, longitud, cuenta) => {
      // Arrange: el tipo B utiliza CCI; los demás utilizan la cuenta local.
      const fila = {
        ...filaExportacion(),
        cuenta: String(cuenta),
        cci: String(cuenta),
      };
      const config = {
        ...configuracionExportacion(),
        tipos_cuenta_abono: { [fila.empleado_id]: tipo },
      } as never;
      // Act: generar el detalle de abono del trabajador.
      const resultado = detalleBcp(fila, config);
      // Assert: la cuenta y el control no pierden ceros iniciales ni usan otro ancho.
      expect(resultado.linea.slice(2, 2 + Number(longitud))).toBe(cuenta);
      expect(resultado.control).toBe(2n);
      expect(resultado.linea).toHaveLength(195);
    }
  );
  it.each([
    ['sin cuenta', { cuenta: null }, 'dígitos'],
    [
      'documento demasiado largo',
      {
        cabecera: {
          ...filaExportacion().cabecera,
          nro_documento: '1234567890123',
        },
      },
      'documento',
    ],
    ['neto cero', { resultado: { neto_a_pagar: '0' } }, 'positivo'],
    [
      'neto fuera de ancho',
      { resultado: { neto_a_pagar: '99999999999999999' } },
      '17 posiciones',
    ],
    [
      'nombre no admitido',
      {
        cabecera: { ...filaExportacion().cabecera, nombre_completo: 'DEMO 💰' },
      },
      'texto no admitido',
    ],
  ])('Debe rechazar %s en un abono', (_nombre, cambio, mensaje) => {
    // Arrange: un dato del colaborador no cabe en la estructura elegida.
    const fila = { ...filaExportacion(), ...cambio } as never;
    // Act: intentar construir el registro exacto del banco.
    const actuar = () => detalleBcp(fila, configuracionExportacion());
    // Assert: no truncar importes ni introducir caracteres ajenos al canal.
    expect(actuar).toThrow(mensaje);
  });
  it('Debe rechazar que cuenta de cargo y cuenta de abono sean iguales', () => {
    // Arrange: ambas cuentas corrientes apuntan al mismo número.
    const fila = { ...filaExportacion(), cuenta: '1910000000001' };
    const config = {
      ...configuracionExportacion(),
      tipos_cuenta_abono: { [fila.empleado_id]: 'C' },
    } as never;
    // Act: intentar pagar desde y hacia la misma cuenta.
    const actuar = () => detalleBcp(fila, config);
    // Assert: informar el error antes de escribir el detalle.
    expect(actuar).toThrow('coincidir');
  });
  it.each([0, -1, 1.5, NaN])(
    'Debe rechazar cantidad inválida de abonos %s',
    (cantidad) => {
      // Arrange: una cabecera válida con cantidad no positiva o no entera.
      const config = configuracionExportacion();
      // Act: construir la cabecera.
      const actuar = () => cabeceraBanco(config, cantidad, '100', 0n);
      // Assert: el archivo no debe anunciar una cantidad imposible.
      expect(actuar).toThrow('al menos un abono');
    }
  );
  it('Debe rechazar un total que no cabe en el campo de cabecera', () => {
    // Arrange: total que supera el ancho del importe bancario.
    const actuar = () =>
      cabeceraBanco(configuracionExportacion(), 1, '99999999999999999', 0n);
    // Act / Assert: no cortar dígitos del total.
    // Assert: comprobar el resultado y las interacciones.
    expect(actuar).toThrow('ancho');
  });
});
