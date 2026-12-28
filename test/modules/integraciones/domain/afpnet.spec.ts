import { lineaAFPNET } from '@/modules/integraciones/domain/afpnet';
import {
  filaExportacion,
  configuracionExportacion,
} from '../../../fixtures/exportacion.fixture';
describe('AFPnet de 141 posiciones', () => {
  it('Debe conservar los centavos implícitos y los apellidos separados', () => {
    // Arrange: base 600.20 y nombres confirmados por el contador.
    const fila = filaExportacion();
    fila.resultado.base_previsional = '600.20';
    // Act: generar la línea de declaración.
    const r = lineaAFPNET(fila, 1, configuracionExportacion());
    // Assert: cada campo ocupa su posición, sin punto decimal en remuneración.
    expect(r.length).toBe(141);
    expect(r.slice(0, 5)).toBe('00001');
    expect(r.slice(102, 111)).toBe('000060020');
    expect(r.slice(38, 58).trim()).toBe('RAMOS');
  });
  it('Debe usar los apellidos separados del empleado sin exigir mapa manual', () => {
    // Arrange: la fila trae apellido_paterno y apellido_materno desde dato del empleado.
    const config = {
      ...configuracionExportacion(),
      apellidos_afpnet: undefined,
      aportes_voluntarios: undefined,
    };
    // Act: generar la línea sin mapa manual de apellidos ni aportes.
    const linea = lineaAFPNET(filaExportacion(), 1, config);
    // Assert: los apellidos salen del legajo y los aportes voluntarios quedan en cero.
    expect(linea.slice(38, 58).trim()).toBe('RAMOS');
    expect(linea.slice(58, 78).trim()).toBe('DEMO');
    expect(linea.length).toBe(141);
  });

  it('Debe garantizar que no intenta adivinar el apellido materno', () => {
    // Arrange: apellido conjunto sin componentes separados en la fila ni en el mapa.
    const fila = {
      ...filaExportacion(),
      apellido_paterno: null,
      apellido_materno: null,
    };
    const config = {
      ...configuracionExportacion(),
      apellidos_afpnet: undefined,
    };
    // Act: generar la línea.
    const operar = () => lineaAFPNET(fila, 1, config);
    // Assert: dato faltante explícito.
    expect(operar).toThrow('separados');
  });
  it('Debe rechazar al afiliado ONP', () => {
    // Arrange: trabajador del sistema nacional de pensiones.
    const fila = { ...filaExportacion(), regimen: 'ONP' as const };
    // Act: intentar incluirlo en AFPnet.
    const operar = () => lineaAFPNET(fila, 1, configuracionExportacion());
    // Assert: no mezclar regímenes.
    expect(operar).toThrow('SPP');
  });
});

describe('AFPnet: validaciones de datos y movimientos del período', () => {
  it.each([
    ['régimen ONP', { regimen: 'ONP' }, 'SPP'],
    ['CUSPP inválido', { cuspp: 'CORTO' }, 'doce'],
    ['base cero', { resultado: { base_previsional: '0' } }, 'excepción'],
  ])('Debe rechazar %s', (_nombre, cambio, mensaje) => {
    // Arrange: una condición incompatible con el formato AFPnet.
    const fila = { ...filaExportacion(), ...cambio } as never;
    // Act: preparar la línea con configuración explícita.
    const actuar = () => lineaAFPNET(fila, 1, configuracionExportacion());
    // Assert: no producir un registro que aparente estar completo.
    expect(actuar).toThrow(mensaje);
  });
  it('Debe asumir aportes voluntarios en 0.00 cuando no se envían explícitamente', () => {
    // Arrange: dos configuraciones equivalentes, una sin aportes y otra con ceros explícitos.
    const sinAportes = {
      ...configuracionExportacion(),
      aportes_voluntarios: undefined,
    };
    const conCeros = configuracionExportacion();
    // Act: generar ambas líneas AFPnet.
    const lineaSin = lineaAFPNET(filaExportacion(), 1, sinAportes);
    const lineaCeros = lineaAFPNET(filaExportacion(), 1, conCeros);
    // Assert: los tres importes voluntarios se escriben como ceros.
    expect(lineaSin).toBe(lineaCeros);
  });
  it('Debe distinguir ingreso anterior y cese en el mes, admitiendo CUSPP vacío', () => {
    // Arrange: trabajador cesado en septiembre cuyo ingreso fue meses antes.
    const fila = {
      ...filaExportacion(),
      fecha_inicio: '2026-01-01',
      fecha_cese: '2026-09-30',
      cuspp: null,
    };
    // Act: exportar los movimientos del período.
    const linea = lineaAFPNET(fila, 2, configuracionExportacion());
    // Assert: posiciones fijas: vínculo S, inicio N y cese S; CUSPP se deja en blanco.
    expect(linea).toHaveLength(141);
    expect(linea.slice(5, 17)).toBe(' '.repeat(12));
    expect(linea.slice(98, 101)).toBe('SNS');
  });
});
