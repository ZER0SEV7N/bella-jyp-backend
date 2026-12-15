import { ConflictException } from '@nestjs/common';
import { cargarPensionPlanilla } from '@/modules/nomina/planillas/helpers/pension-planilla.helper';

const financieroAfp = {
  id_tipo_afp: 'afp-integra',
  regimen_pension: { nombre: 'AFP', es_afp: true },
} as never;

const financieroOnp = {
  id_tipo_afp: null,
  regimen_pension: { nombre: 'ONP', es_afp: false },
} as never;

describe('cargarPensionPlanilla - comisiones abiertas y respaldo controlado (4.10)', () => {
  it('Debe aceptar una comisión AFP con periodo_final nulo para enero de 2027', async () => {
    // Arrange: la comisión vigente está abierta desde octubre 2026.
    const comision = {
      id: 'comision-abierta',
      afp_id: 'afp-integra',
      periodo_inicio: new Date('2026-10-01'),
      periodo_final: null,
    };
    const tx = {
      comisiones_afp: { findMany: jest.fn().mockResolvedValue([comision]) },
    } as never;

    // Act: cargar la pensión para enero 2027.
    const resultado = await cargarPensionPlanilla(
      tx,
      financieroAfp,
      new Date('2027-01-31')
    );

    // Assert: devuelve la comisión abierta sin conflicto.
    expect(resultado.esOnp).toBe(false);
    expect(resultado.comisiones).toEqual([comision]);
  });

  it('Debe usar la última comisión vencida como respaldo controlado en enero de 2027', async () => {
    // Arrange: existen dos comisiones vencidas y la más reciente cerró el 31-12-2026.
    const anterior = {
      id: 'comision-2026-01',
      afp_id: 'afp-integra',
      periodo_inicio: new Date('2026-01-01'),
      periodo_final: new Date('2026-03-31'),
    };
    const ultima = {
      id: 'comision-2026-10',
      afp_id: 'afp-integra',
      periodo_inicio: new Date('2026-10-01'),
      periodo_final: new Date('2026-12-31'),
    };
    const tx = {
      comisiones_afp: {
        findMany: jest.fn().mockResolvedValue([anterior, ultima]),
      },
    } as never;

    // Act: cargar la pensión para enero 2027 sin comisión publicada.
    const resultado = await cargarPensionPlanilla(
      tx,
      financieroAfp,
      new Date('2027-01-31')
    );

    // Assert: aplica el último período vigente conocido.
    expect(resultado.comisiones).toEqual([ultima]);
  });

  it('Debe reutilizar la comisión precargada del lote con el mismo respaldo', async () => {
    // Arrange: el lote ya cargó comisiones de varias AFP, todas vencidas.
    const ultima = {
      id: 'comision-2026-10',
      afp_id: 'afp-integra',
      periodo_inicio: new Date('2026-10-01'),
      periodo_final: new Date('2026-12-31'),
    };
    const otraAfp = {
      id: 'comision-habitat',
      afp_id: 'afp-habitat',
      periodo_inicio: new Date('2026-10-01'),
      periodo_final: null,
    };
    const tx = {
      comisiones_afp: { findMany: jest.fn() },
    } as never;

    // Act: cargar la pensión con las comisiones precargadas.
    const resultado = await cargarPensionPlanilla(
      tx,
      financieroAfp,
      new Date('2027-01-31'),
      [otraAfp, ultima] as never
    );

    // Assert: filtra por AFP, aplica respaldo y no consulta la base de datos.
    expect(resultado.comisiones).toEqual([ultima]);
    expect((tx as any).comisiones_afp.findMany).not.toHaveBeenCalled();
  });

  it('Debe rechazar comisiones AFP activas superpuestas', async () => {
    // Arrange: dos comisiones están abiertas para la misma AFP.
    const tx = {
      comisiones_afp: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'comision-1',
            afp_id: 'afp-integra',
            periodo_inicio: new Date('2026-01-01'),
            periodo_final: null,
          },
          {
            id: 'comision-2',
            afp_id: 'afp-integra',
            periodo_inicio: new Date('2026-10-01'),
            periodo_final: null,
          },
        ]),
      },
    } as never;

    // Act y Assert: exige una única comisión vigente.
    await expect(
      cargarPensionPlanilla(tx, financieroAfp, new Date('2027-01-31'))
    ).rejects.toThrow(ConflictException);
  });

  it('Debe omitir comisiones cuando el régimen previsional es ONP', async () => {
    // Arrange: un colaborador del SNP no necesita comisión AFP.
    const tx = {
      comisiones_afp: { findMany: jest.fn() },
    } as never;

    // Act: cargar la pensión del colaborador ONP.
    const resultado = await cargarPensionPlanilla(
      tx,
      financieroOnp,
      new Date('2027-01-31')
    );

    // Assert: responde ONP sin consultar comisiones.
    expect(resultado.esOnp).toBe(true);
    expect(resultado.pension).toBe('ONP');
    expect(resultado.comisiones).toEqual([]);
    expect((tx as any).comisiones_afp.findMany).not.toHaveBeenCalled();
  });

  it('Debe decidir ONP/AFP por es_afp y no por el texto del nombre del régimen (CAT-M2)', async () => {
    // Arrange: el nombre dice AFP/SPP pero la bandera explícita indica ONP.
    const financieroNombreEngañoso = {
      id_tipo_afp: 'afp-integra',
      regimen_pension: { nombre: 'SPP (AFP)', es_afp: false },
    } as never;
    const tx = {
      comisiones_afp: { findMany: jest.fn() },
    } as never;

    // Act
    const resultado = await cargarPensionPlanilla(
      tx,
      financieroNombreEngañoso,
      new Date('2027-01-31')
    );

    // Assert: se trata como ONP y no consulta comisiones AFP.
    expect(resultado.esOnp).toBe(true);
    expect(resultado.comisiones).toEqual([]);
    expect((tx as any).comisiones_afp.findMany).not.toHaveBeenCalled();
  });
});
