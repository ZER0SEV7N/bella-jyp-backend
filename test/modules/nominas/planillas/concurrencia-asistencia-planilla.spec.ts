//test/modules/nominas/planillas/concurrencia-asistencia-planilla.spec.ts
import { ConflictException } from '@nestjs/common';
import { GenerarPlanillaUseCase } from '@/modules/nomina/planillas/use-case/planillas/generarPlanilla.useCase';
import { AprobacionMasivaAsistenciaService } from '@/modules/asistencia/services/aprobacion-masiva-asistencia.service';
import { prepararPlanilla } from '@/modules/nomina/planillas/helpers/preparar-planilla.helper';
import {
  cargarContextoAsistencia,
  huellaAsistencia,
} from '@/modules/asistencia/helpers/asistencia-contexto.helper';

jest.mock('@/modules/nomina/planillas/helpers/preparar-planilla.helper', () => ({
  prepararPlanilla: jest.fn(),
}));
jest.mock('@/modules/asistencia/helpers/asistencia-contexto.helper', () => ({
  cargarContextoAsistencia: jest.fn(),
  huellaAsistencia: jest.fn(),
}));
jest.mock('@/modules/asistencia/helpers/periodo-editable.helper', () => ({
  validarPeriodoEditable: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@/modules/asistencia/helpers/acciones-resumen.helper', () => ({
  validarAccionResumen: jest.fn(),
}));

type ModoLlave = 'compartida' | 'exclusiva';

interface LlaveTomada {
  clave: string;
  modo: ModoLlave;
}

/**
 * Gestor en memoria con la misma semántica que los advisory locks de PostgreSQL:
 * varias lecturas comparten el período, pero una aprobación exclusiva espera a que
 * terminen las planillas que ya lo tomaron en modo compartido.
 */
class GestorLocks {
  private compartidas = new Map<string, number>();
  private exclusivas = new Set<string>();
  private esperas: (() => void)[] = [];

  async adquirirCompartida(clave: string): Promise<void> {
    while (this.exclusivas.has(clave)) await this.esperar();
    this.compartidas.set(clave, (this.compartidas.get(clave) ?? 0) + 1);
  }

  async adquirirExclusiva(clave: string): Promise<void> {
    while (
      this.exclusivas.has(clave) ||
      (this.compartidas.get(clave) ?? 0) > 0
    )
      await this.esperar();
    this.exclusivas.add(clave);
  }

  liberar(llaves: LlaveTomada[]): void {
    for (const llave of llaves) {
      if (llave.modo === 'compartida') {
        const cantidad = (this.compartidas.get(llave.clave) ?? 1) - 1;
        if (cantidad > 0) this.compartidas.set(llave.clave, cantidad);
        else this.compartidas.delete(llave.clave);
      } else {
        this.exclusivas.delete(llave.clave);
      }
    }
    this.despertar();
  }

  private esperar(): Promise<void> {
    return new Promise((resolver) => this.esperas.push(resolver));
  }

  private despertar(): void {
    const pendientes = this.esperas;
    this.esperas = [];
    pendientes.forEach((resolver) => resolver());
  }
}

interface EstadoCompartido {
  huella: string;
  planilla: { fuente_hash: string } | null;
  incidencia: {
    id: string;
    estado: string;
    version: number;
    fuente_hash: string;
  } | null;
}

const actor = { id: 'actor-1', ip: '127.0.0.1' };

describe('concurrencia entre aprobación de asistencia y planilla', () => {
  const locks = new GestorLocks();
  let estado: EstadoCompartido;
  let lecturaLista: Promise<void>;
  let liberarLectura: () => void;
  let continuarLectura: () => void;
  let pausarLectura = false;

  const crearTx = (tomadas: LlaveTomada[]) => ({
    async $executeRaw(strings: TemplateStringsArray, ...valores: unknown[]) {
      const sql = strings.join('');
      const clave = typeof valores[0] === 'string' ? valores[0] : '';
      if (sql.includes('pg_advisory_xact_lock_shared')) {
        await locks.adquirirCompartida(clave);
        tomadas.push({ clave, modo: 'compartida' });
      } else if (sql.includes('pg_advisory_xact_lock(')) {
        await locks.adquirirExclusiva(clave);
        tomadas.push({ clave, modo: 'exclusiva' });
      }
      return 1;
    },
    historial_planillas: {
      findUnique: jest.fn().mockImplementation(async () => estado.planilla),
      upsert: jest.fn().mockImplementation(async ({ create, update }) => {
        const fuente = create?.fuente_hash ?? update?.fuente_hash;
        estado.planilla = { fuente_hash: fuente };
        return estado.planilla;
      }),
    },
    incidencias_mes: {
      findMany: jest.fn().mockImplementation(async () =>
        estado.incidencia ? [estado.incidencia] : []
      ),
      update: jest.fn().mockImplementation(async () => {
        estado.incidencia = estado.incidencia
          ? {
              ...estado.incidencia,
              estado: 'APROBADO',
              version: estado.incidencia.version + 1,
            }
          : null;
        estado.huella = 'hash-v2';
        return estado.incidencia;
      }),
    },
  });

  const prisma = {
    $transaction: jest.fn(
      async (
        trabajo: (tx: ReturnType<typeof crearTx>) => Promise<unknown>
      ) => {
        const tomadas: LlaveTomada[] = [];
        try {
          return await trabajo(crearTx(tomadas));
        } finally {
          locks.liberar(tomadas);
        }
      }
    ),
  };

  const piscina = {
    calcular: jest.fn().mockResolvedValue({ version_motor: 'test' }),
  };

  const generar = new GenerarPlanillaUseCase(
    prisma as never,
    piscina as never
  );
  const aprobar = new AprobacionMasivaAsistenciaService(prisma as never);

  beforeEach(() => {
    jest.clearAllMocks();
    pausarLectura = false;
    estado = {
      huella: 'hash-v1',
      planilla: null,
      incidencia: {
        id: 'inc-1',
        estado: 'PENDIENTE',
        version: 1,
        fuente_hash: 'hash-v1',
      },
    };

    lecturaLista = new Promise((resolver) => (liberarLectura = resolver));
    const continuar = new Promise<void>(
      (resolver) => (continuarLectura = resolver)
    );

    (prepararPlanilla as jest.Mock).mockImplementation(async () => {
      const hash = estado.huella;
      liberarLectura();
      if (pausarLectura) await continuar;
      return { entrada: {}, hash, incidencia_version: 1 };
    });
    (cargarContextoAsistencia as jest.Mock).mockImplementation(async () => ({
      huella: estado.huella,
    }));
    (huellaAsistencia as jest.Mock).mockImplementation(() => estado.huella);
  });

  it('Debe impedir que la aprobación se cuele entre la lectura y el upsert de la planilla', async () => {
    // Arrange: la planilla toma el período compartido y queda pausada después de leer.
    pausarLectura = true;
    const promesaPlanilla = generar.execute(
      'emp-1',
      '2026-09',
      actor as never
    );
    await lecturaLista;

    let aprobacionTerminada = false;
    const promesaAprobacion = aprobar
      .aprobarLote('2026-09', 'emp-1', actor as never)
      .then(() => {
        aprobacionTerminada = true;
      });

    // Act: la aprobación intenta el candado exclusivo y debe esperar a la planilla.
    await new Promise((resolver) => setImmediate(resolver));

    // Assert: todavía no puede aprobar ni cambiar la huella.
    expect(aprobacionTerminada).toBe(false);
    expect(estado.huella).toBe('hash-v1');

    // Act: termina la lectura y la planilla confirma su hash.
    continuarLectura();
    await promesaPlanilla;
    await promesaAprobacion;

    // Assert: la planilla guardó la asistencia vigente al leer y luego la aprobación cambió la huella.
    expect(estado.planilla?.fuente_hash).toBe('hash-v1');
    expect(estado.huella).toBe('hash-v2');
    expect(estado.planilla?.fuente_hash).not.toBe(estado.huella);
    expect(
      () => {
        if (estado.planilla?.fuente_hash !== estado.huella)
          throw new ConflictException('Las fuentes cambiaron.');
      }
    ).toThrow(ConflictException);
  });

  it('Debe leer la nueva huella al regenerar después de la aprobación', async () => {
    // Arrange: aprobar primero deja la asistencia en hash-v2.
    await aprobar.aprobarLote('2026-09', 'emp-1', actor as never);

    // Act: generar la planilla después de la aprobación.
    await generar.execute('emp-1', '2026-09', actor as never);

    // Assert: la planilla usa la huella nueva, no la anterior.
    expect(estado.planilla?.fuente_hash).toBe('hash-v2');
  });
});
