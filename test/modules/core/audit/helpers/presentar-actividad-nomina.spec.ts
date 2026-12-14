//test/modules/core/audit/helpers/presentar-actividad-nomina.spec.ts
import { FilaActividadAuditoriaSchema } from '@jyp/shared-contracts';
import { presentarActividad } from '@/modules/core/audit/helpers/presentar-actividad.helper';
import {
  crearFila,
  crearPrismaSimulado,
  ID_EMPLEADO,
  ID_USUARIO,
} from './fixtures/presentar-actividad.fixture';

const ID_PLANILLA = '0192a000-0000-7000-8000-000000000101';
const ID_NOVEDAD = '0192a000-0000-7000-8000-000000000102';
const ID_DESEMBOLSO = '0192a000-0000-7000-8000-000000000103';
const ID_EXPORTACION = '0192a000-0000-7000-8000-000000000104';

const planillaBase = {
  id: ID_PLANILLA,
  empleado_id: ID_EMPLEADO,
  periodo: '2026-09',
  estado: 'ABIERTO',
  neto_a_pagar: '1500.0000',
  updated_at: '2026-10-01T10:00:00.000Z',
};

// Presenta una fila sintética de nómina con el Prisma simulado de auditoría.
async function presentar(
  fila: Parameters<typeof presentarActividad>[1][number]
) {
  const { cliente } = crearPrismaSimulado();
  const [resultado] = await presentarActividad(cliente, [fila]);
  return resultado;
}

describe('presentarActividad - nómina para el contador (AUD-M3)', () => {
  it('Debe resumir la validación y la declaración de una planilla', async () => {
    // Arrange: la misma planilla pasa de abierta a validada y luego a declarada.
    const validada = crearFila({
      accion: 'UPDATE',
      tabla_afectada: 'historial_planillas',
      registro_id: ID_PLANILLA,
      valores_antes: planillaBase,
      valores_despues: {
        ...planillaBase,
        estado: 'CONGELADO',
        validado_por: ID_USUARIO,
        validado_en: '2026-10-01T15:00:00.000Z',
        updated_at: '2026-10-01T15:00:00.000Z',
      },
    });
    const declarada = crearFila({
      accion: 'UPDATE',
      tabla_afectada: 'historial_planillas',
      registro_id: ID_PLANILLA,
      valores_antes: { ...planillaBase, estado: 'CONGELADO' },
      valores_despues: {
        ...planillaBase,
        estado: 'DECLARADO',
        declarado_por: ID_USUARIO,
        declarado_en: '2026-10-02T09:00:00.000Z',
        updated_at: '2026-10-02T09:00:00.000Z',
      },
    });

    // Act
    const filaValidada = await presentar(validada);
    const filaDeclarada = await presentar(declarada);

    // Assert: lenguaje de negocio y sin huellas internas.
    expect(filaValidada.modulo_etiqueta).toBe('Planillas');
    expect(filaValidada.resumen).toBe(
      'Validó la planilla de Luis Quispe del período 2026-09'
    );
    expect(filaValidada.campos_modificados).toEqual([
      'Validado por',
      'Fecha de validación',
      'Estado de la planilla',
    ]);
    expect(filaValidada.campos_modificados.join(' ')).not.toMatch(
      /huella|instantánea/i
    );
    expect(filaDeclarada.resumen).toBe(
      'Declaró la planilla de Luis Quispe del período 2026-09'
    );
    expect(FilaActividadAuditoriaSchema.safeParse(filaValidada).success).toBe(
      true
    );
  });

  it('Debe resumir la generación de una planilla y ocultar el snapshot', async () => {
    // Arrange: el alta guarda la instantánea de cálculo, que no debe mostrarse.
    const fila = crearFila({
      accion: 'CREATE',
      tabla_afectada: 'historial_planillas',
      registro_id: ID_PLANILLA,
      valores_antes: null,
      valores_despues: {
        ...planillaBase,
        fuente_hash: 'huella-interna',
        snapshot_calculo: { entrada: { sueldo_basico: '1500' } },
      },
    });

    // Act
    const resultado = await presentar(fila);

    // Assert
    expect(resultado.resumen).toBe(
      'Generó la planilla de Luis Quispe del período 2026-09'
    );
    expect(resultado.campos_modificados).not.toContain(
      'Instantánea del cálculo'
    );
    expect(resultado.campos_modificados.join(' ')).not.toContain(
      'snapshot_calculo'
    );
  });

  it('Debe resumir la aprobación, el rechazo y la anulación de novedades', async () => {
    // Arrange: tres resoluciones de la misma novedad.
    const novedadBase = {
      id: ID_NOVEDAD,
      empleado_id: ID_EMPLEADO,
      periodo: '2026-09',
      tipo: 'BONO_EXTRAORDINARIO_REMUNERATIVO',
      monto: '250.0000',
      estado: 'PENDIENTE',
    };
    const filas = ['APROBADO', 'RECHAZADO', 'ANULADO'].map((estado) =>
      crearFila({
        accion: 'UPDATE',
        tabla_afectada: 'novedad_planilla',
        registro_id: ID_NOVEDAD,
        valores_antes: novedadBase,
        valores_despues: {
          ...novedadBase,
          estado,
          motivo_resolucion: 'Revisado por el contador',
        },
      })
    );

    // Act
    const resultados = await Promise.all(filas.map(presentar));

    // Assert
    expect(resultados.map((fila) => fila.resumen)).toEqual([
      'Aprobó la novedad de Luis Quispe del período 2026-09',
      'Rechazó la novedad de Luis Quispe del período 2026-09',
      'Anuló la novedad de Luis Quispe del período 2026-09',
    ]);
    expect(resultados[0].campos_modificados).toEqual(
      expect.arrayContaining([
        'Estado de la novedad',
        'Motivo de la resolución',
      ])
    );
  });

  it('Debe resumir la entrega de un adelanto', async () => {
    // Arrange
    const fila = crearFila({
      accion: 'CREATE',
      tabla_afectada: 'adelanto_desembolso',
      registro_id: ID_DESEMBOLSO,
      valores_antes: null,
      valores_despues: {
        id: ID_DESEMBOLSO,
        empleado_id: ID_EMPLEADO,
        monto: '300.0000',
        fecha: '2026-10-03',
        periodo_descuento: '2026-11',
        referencia: 'Operación 001',
        usuario_id: ID_USUARIO,
      },
    });

    // Act
    const resultado = await presentar(fila);

    // Assert
    expect(resultado.resumen).toBe(
      'Registró la entrega del adelanto a Luis Quispe del período 2026-11'
    );
    expect(resultado.campos_modificados).toContain('Monto entregado');
  });

  it('Debe resumir la exportación generada sin exponer la solicitud cifrada', async () => {
    // Arrange: la exportación afecta a la empresa y guarda datos internos.
    const fila = crearFila({
      accion: 'CREATE',
      tabla_afectada: 'integracion_trabajo',
      registro_id: ID_EXPORTACION,
      afectado_tipo: null,
      afectado_id: null,
      valores_antes: null,
      valores_despues: {
        id: ID_EXPORTACION,
        tipo: 'PLAME',
        estado: 'PENDIENTE',
        periodo: '2026-09',
        clave: 'plame-2026-09',
        solicitud_cifrada: 'enc:v1:abc',
        planilla_ids: [ID_PLANILLA],
        resultado: { archivos: ['rem'] },
      },
    });

    // Act
    const resultado = await presentar(fila);

    // Assert
    expect(resultado.afectado).toEqual({
      tipo: 'empresa',
      id: null,
      nombre: 'Empresa',
      detalle: null,
    });
    expect(resultado.resumen).toBe(
      'Generó la exportación PLAME del período 2026-09'
    );
    expect(resultado.campos_modificados).not.toContain('Solicitud cifrada');
    expect(resultado.campos_modificados).not.toContain('Resultado');
  });

  it('Debe etiquetar los campos SCTR de los datos financieros', async () => {
    // Arrange: RRHH activa ambas coberturas SCTR en la ficha del colaborador.
    const base = {
      id: '0192a000-0000-7000-8000-000000000105',
      empleado_id: ID_EMPLEADO,
      sctr_salud: false,
      sctr_salud_condicion: null,
      sctr_salud_tasa: '0',
      sctr_pension: false,
      sctr_pension_tasa: '0',
    };
    const fila = crearFila({
      accion: 'UPDATE',
      tabla_afectada: 'dato_financiero',
      registro_id: base.id,
      valores_antes: base,
      valores_despues: {
        ...base,
        sctr_salud: true,
        sctr_salud_condicion: 'PUBLICO',
        sctr_salud_tasa: '0.63',
        sctr_pension: true,
        sctr_pension_tasa: '0.35',
      },
    });

    // Act
    const resultado = await presentar(fila);

    // Assert
    expect(resultado.campos_modificados).toEqual(
      expect.arrayContaining([
        'SCTR Salud',
        'Condición SCTR Salud',
        'Tasa SCTR Salud (%)',
        'SCTR Pensión',
        'Tasa SCTR Pensión (%)',
      ])
    );
    expect(resultado.resumen).toBe(
      'Editó los datos financieros de Luis Quispe: SCTR Salud, Condición SCTR Salud, Tasa SCTR Salud (%), SCTR Pensión, Tasa SCTR Pensión (%)'
    );
  });
});
