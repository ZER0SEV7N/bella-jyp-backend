//test/modules/core/audit/helpers/formatear-valor-auditoria.helper.spec.ts
import {
  crearNombresResueltosVacios,
  formatearValorAuditoria,
} from '@/modules/core/audit/helpers/formatear-valor-auditoria.helper';

describe('formatearValorAuditoria - valores compuestos', () => {
  describe('formato de respaldo de valores compuestos', () => {
    const nombres = crearNombresResueltosVacios();
    const lista = { etiqueta: 'Valores', tipo: 'lista' } as const;

    it('Debe unir un array de textos y humanizar las claves técnicas', () => {
      // Arrange y Act
      const resultado = formatearValorAuditoria(
        lista,
        ['AUSENCIA_REQUIERE_VERIFICACION', 'SIN_GOCE'],
        nombres
      );

      // Assert
      expect(resultado).toBe('Ausencia requiere verificacion, Sin goce');
    });

    it('Debe contar un array de objetos como registros', () => {
      // Arrange y Act
      const dos = formatearValorAuditoria(lista, [{ a: 1 }, { b: 2 }], nombres);
      const uno = formatearValorAuditoria(lista, [{ a: 1 }], nombres);

      // Assert
      expect(dos).toBe('2 registros');
      expect(uno).toBe('1 registro');
    });

    it('Debe describir un objeto con sus valores simples y omitir los anidados', () => {
      // Arrange y Act
      const resultado = formatearValorAuditoria(
        lista,
        { estado: 'APROBADO', dias: 2, marcas: [{ a: 1 }] },
        nombres
      );

      // Assert
      expect(resultado).toBe('Estado: APROBADO · Dias: 2');
    });

    it('Debe usar un texto neutro cuando el objeto solo tiene valores anidados', () => {
      // Arrange y Act
      const resultado = formatearValorAuditoria(
        undefined,
        { marcas: [{ a: 1 }] },
        nombres
      );

      // Assert
      expect(resultado).toBe('Datos actualizados');
    });

    it('Debe devolver null para un array o un objeto vacío', () => {
      // Arrange y Act
      const arreglo = formatearValorAuditoria(lista, [], nombres);
      const objeto = formatearValorAuditoria(lista, {}, nombres);

      // Assert
      expect(arreglo).toBeNull();
      expect(objeto).toBeNull();
    });
  });
});
