import {
  LineaTiempoAfectadoFiltrosQuerySchema,
  type ModuloLineaTiempo,
} from '@/modules/core/audit/schemas/linea-tiempo-afectado.schema';
import {
  TABLA_MARCACIONES,
  resolverTablasLineaTiempo,
} from '@/modules/core/audit/helpers/tablas-linea-tiempo.helper';
import {
  normalizarAccionAuditoria,
  resolverFiltroAccionAuditoria,
} from '@/modules/core/audit/helpers/filtrar-accion-auditoria.helper';

describe('Línea de tiempo de auditoría - filtros (AUD-M4)', () => {
  it('Debe usar la paginación por defecto sin filtros opcionales', () => {
    // Arrange y Act
    const resultado = LineaTiempoAfectadoFiltrosQuerySchema.parse({});

    // Assert
    expect(resultado).toMatchObject({ page: 1, limit: 20 });
    expect(resultado.modulo).toBeUndefined();
    expect(resultado.excluir_marcaciones).toBeUndefined();
    expect(resultado.accion).toBeUndefined();
  });

  it('Debe normalizar módulo, booleano y acción con tildes', () => {
    // Arrange y Act
    const resultado = LineaTiempoAfectadoFiltrosQuerySchema.parse({
      modulo: 'datos de pago',
      excluir_marcaciones: 'true',
      accion: 'Creación',
    });

    // Assert
    expect(resultado).toMatchObject({
      modulo: 'DATOS_PAGO',
      excluir_marcaciones: true,
      accion: 'CREACION',
    });
  });

  it('Debe aceptar excluir_marcaciones=false y rechazar booleanos o módulos inválidos', () => {
    // Arrange y Act
    const falso = LineaTiempoAfectadoFiltrosQuerySchema.parse({
      excluir_marcaciones: 'false',
    });

    // Assert
    expect(falso.excluir_marcaciones).toBe(false);
    expect(
      LineaTiempoAfectadoFiltrosQuerySchema.safeParse({
        excluir_marcaciones: 'si',
      }).success
    ).toBe(false);
    expect(
      LineaTiempoAfectadoFiltrosQuerySchema.safeParse({ modulo: 'nomina' })
        .success
    ).toBe(false);
    expect(
      LineaTiempoAfectadoFiltrosQuerySchema.safeParse({
        desde: '2026-11-30',
        hasta: '2026-11-01',
      }).success
    ).toBe(false);
  });

  it('Debe agrupar las tablas por módulo y quitar marcaciones cuando corresponde', () => {
    // Arrange y Act
    const sinFiltro = resolverTablasLineaTiempo('FICHA', false);
    const familiares = resolverTablasLineaTiempo('FAMILIARES', false);
    const asistenciaGestion = resolverTablasLineaTiempo('ASISTENCIA', true);
    const todasSinMarcaciones = resolverTablasLineaTiempo(undefined, true);

    // Assert
    expect(resolverTablasLineaTiempo()).toBeUndefined();
    expect(sinFiltro).toEqual(['empleados']);
    expect(familiares).toEqual([
      'derechohabientes',
      'derechohabiente_documentos',
    ]);
    expect(asistenciaGestion).toEqual([
      'asistencia_decision',
      'asistencia_jornada',
      'incidencias_mes',
    ]);
    expect(todasSinMarcaciones).not.toContain(TABLA_MARCACIONES);
    expect(todasSinMarcaciones).toContain('contratos');
  });

  it('Debe resolver acciones de negocio como predicado y acciones técnicas para Prisma', () => {
    // Arrange
    const filtroNegocio = resolverFiltroAccionAuditoria('Edición');
    const filtroTecnico = resolverFiltroAccionAuditoria('update');
    const filaEdicion = {
      accion: 'UPDATE',
      valores_antes: { estado: 'VIGENTE' },
      valores_despues: { estado: 'RENOVADO' },
    };

    // Act y Assert
    expect(normalizarAccionAuditoria(undefined)).toBeUndefined();
    expect(filtroNegocio.accionTecnica).toBeUndefined();
    expect(filtroNegocio.predicado?.(filaEdicion)).toBe(true);
    expect(
      filtroNegocio.predicado?.({
        accion: 'CREATE',
        valores_antes: null,
        valores_despues: {},
      })
    ).toBe(false);
    expect(filtroTecnico).toEqual({ accionTecnica: 'UPDATE' });
    expect(resolverFiltroAccionAuditoria(null)).toEqual({});
  });

  it.each<ModuloLineaTiempo>([
    'FICHA',
    'CONTRATOS',
    'FAMILIARES',
    'DATOS_PAGO',
    'SOLICITUDES',
    'ASISTENCIA',
  ])('Debe devolver una lista de tablas para el módulo %s', (modulo) => {
    // Arrange y Act
    const tablas = resolverTablasLineaTiempo(modulo, false);

    // Assert
    expect(tablas?.length).toBeGreaterThan(0);
  });
});
