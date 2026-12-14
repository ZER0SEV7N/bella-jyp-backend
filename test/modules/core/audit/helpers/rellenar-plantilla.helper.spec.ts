//test/modules/core/audit/helpers/rellenar-plantilla.helper.spec.ts
import {
  presentarActividad,
  rellenarPlantilla,
} from '@/modules/core/audit/helpers/presentar-actividad.helper';
import {
  crearFila,
  crearPrismaSimulado,
} from './fixtures/presentar-actividad.fixture';

describe('rellenarPlantilla - Pruebas Unitarias', () => {
  describe('plantillas de resumen', () => {
    it.each([
      [
        'Subió un documento de {a} ({b}), familiar de {c}',
        { a: 'Carlos', b: 'hijo menor', c: 'Luis' },
        'Subió un documento de Carlos (hijo menor), familiar de Luis',
      ],
      [
        'Subió un documento de {a} ({b}), familiar de {c}',
        { a: 'Carlos', b: '', c: 'Luis' },
        'Subió un documento de Carlos, familiar de Luis',
      ],
      [
        'Agregó el día {a} ({b}) al calendario',
        { a: 'Navidad', b: '' },
        'Agregó el día Navidad al calendario',
      ],
      [
        'Agregó el día {a} ( {b} ) al calendario',
        { a: 'Navidad', b: '' },
        'Agregó el día Navidad al calendario',
      ],
      ['() Registró a {a}', { a: 'Luis' }, 'Registró a Luis'],
      [
        'Editó a {a} {b}: {c}',
        { a: 'Luis', b: '', c: 'Cargo' },
        'Editó a Luis: Cargo',
      ],
      ['Editó a {a} , {b} .', { a: 'Luis', b: 'Ana' }, 'Editó a Luis, Ana.'],
      ['  Registró   a   {a}  ', { a: 'Luis' }, 'Registró a Luis'],
      ['Sin variables', {}, 'Sin variables'],
    ])('Debe limpiar la plantilla %j', (plantilla, valores, esperado) => {
      // Arrange y Act
      const resultado = rellenarPlantilla(plantilla, valores);

      // Assert
      expect(resultado).toBe(esperado);
    });

    it('Debe mantener tiempo lineal con espacios y paréntesis repetidos', () => {
      // Arrange
      const plantilla = `Edición ${' '.repeat(20000)}(${' '.repeat(20000)}`;

      // Act
      const inicio = Date.now();
      const resultado = rellenarPlantilla(plantilla, {});

      // Assert
      expect(resultado).toBe('Edición (');
      expect(Date.now() - inicio).toBeLessThan(500);
    });

    it('Debe quitar los dos puntos y {campos} cuando una edición no tiene campos modificados', async () => {
      // Arrange
      const { cliente } = crearPrismaSimulado();
      const fila = crearFila({
        tabla_afectada: 'cargo',
        afectado_tipo: 'cargo',
        valores_antes: { id: 'c', nombre: 'Contador', sueldo_minimo: '1130.5' },
        valores_despues: { id: 'c', nombre: 'Contador', sueldo_minimo: 1130.5 },
      });

      // Act
      const [resultado] = await presentarActividad(cliente, [fila]);

      // Assert
      expect(resultado.campos_modificados).toEqual([]);
      expect(resultado.resumen).toBe('Editó el cargo Cargo no disponible');
    });
  });
});
