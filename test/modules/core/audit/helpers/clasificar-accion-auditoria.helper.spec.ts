//test/modules/core/audit/helpers/clasificar-accion-auditoria.helper.spec.ts
import { clasificarAccionAuditoria } from '@/modules/core/audit/helpers/clasificar-accion-auditoria.helper';

describe('clasificarAccionAuditoria - Pruebas Unitarias', () => {
    it.each([
      ['CREATE', 'CREACION'],
      ['DELETE', 'ELIMINACION'],
      ['CREATEMANY', 'CREACION'],
      ['DELETEMANY', 'ELIMINACION'],
      ['UPDATEMANY', 'EDICION'],
    ])('Debe traducir la acción técnica %s a %s', (accion, esperada) => {
      // Arrange y Act
      const resultado = clasificarAccionAuditoria({
        accion,
        valores_antes: null,
        valores_despues: null,
      });

      // Assert
      expect(resultado).toBe(esperada);
    });

    it('Debe tratar un UPSERT con created_at igual a updated_at como creación y los demás como edición', () => {
      // Arrange
      const nuevo = {
        created_at: '2026-11-08T15:20:00.000Z',
        updated_at: '2026-11-08T15:20:00.100Z',
      };
      const existente = {
        created_at: '2026-01-01T10:00:00.000Z',
        updated_at: '2026-11-08T15:20:00.000Z',
      };

      // Act y Assert
      expect(
        clasificarAccionAuditoria({
          accion: 'UPSERT',
          valores_antes: null,
          valores_despues: nuevo,
        })
      ).toBe('CREACION');
      expect(
        clasificarAccionAuditoria({
          accion: 'UPSERT',
          valores_antes: null,
          valores_despues: existente,
        })
      ).toBe('EDICION');
    });
});
