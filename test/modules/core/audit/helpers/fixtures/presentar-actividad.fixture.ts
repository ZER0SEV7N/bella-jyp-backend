//test/modules/core/audit/helpers/fixtures/presentar-actividad.fixture.ts
import type { FilaAuditoriaActividad } from '@/modules/core/audit/helpers/fila-auditoria-actividad.helper';
import type { ClienteNombresAuditoria } from '@/modules/core/audit/helpers/resolver-nombres-auditoria.helper';

export const ID_EMPLEADO = '0192a000-0000-7000-8000-000000000001';
export const ID_EMPLEADO_2 = '0192a000-0000-7000-8000-000000000002';
export const ID_CARGO_ANTES = '0192a000-0000-7000-8000-0000000000c1';
export const ID_CARGO_DESPUES = '0192a000-0000-7000-8000-0000000000c2';
export const ID_AREA = '0192a000-0000-7000-8000-0000000000a1';
export const ID_USUARIO = '0192a000-0000-7000-8000-0000000000b1';
export const ID_BANCO = '0192a000-0000-7000-8000-0000000000d1';
export const ID_REGIMEN = '0192a000-0000-7000-8000-0000000000e1';
export const ID_JORNADA = '0192a000-0000-7000-8000-0000000000f1';
export const ID_DERECHOHABIENTE = '0192a000-0000-7000-8000-0000000000dd';

/** Prisma simulado: cada modelo de catálogo responde con datos fijos y cuenta sus consultas. */
export function crearPrismaSimulado() {
  const mock = {
    empleados: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: ID_EMPLEADO,
          nombre: 'Luis',
          apellido: 'Quispe',
          nro_documento: '45871236',
        },
        {
          id: ID_EMPLEADO_2,
          nombre: 'Rosa',
          apellido: 'Díaz',
          nro_documento: '40123987',
        },
      ]),
    },
    area: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: ID_AREA, nombre: 'Contabilidad' }]),
    },
    cargo: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: ID_CARGO_ANTES,
          nombre: 'Asistente contable',
          area: { nombre: 'Contabilidad' },
        },
        {
          id: ID_CARGO_DESPUES,
          nombre: 'Contador',
          area: { nombre: 'Contabilidad' },
        },
      ]),
    },
    jornada: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: ID_JORNADA, nombre: 'Oficina 44 h' }]),
    },
    bancos: {
      findMany: jest.fn().mockResolvedValue([{ id: ID_BANCO, nombre: 'BCP' }]),
    },
    tipo_afp: { findMany: jest.fn().mockResolvedValue([]) },
    regimen_pension: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: ID_REGIMEN, nombre: 'ONP' }]),
    },
    tipo_documento: { findMany: jest.fn().mockResolvedValue([]) },
    derechohabientes: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: ID_DERECHOHABIENTE,
          nombres: 'Carlos',
          apellidos: 'Quispe',
          vinculo: 'HIJO_MENOR',
        },
      ]),
    },
    usuarios: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: ID_USUARIO,
          email: 'ana@jyp.pe',
          empleados: { nombre: 'Ana', apellido: 'Torres' },
        },
      ]),
    },
  };
  return { mock, cliente: mock as unknown as ClienteNombresAuditoria };
}

export const ACTOR = {
  id: ID_USUARIO,
  rol: 'RRHH',
  email: 'ana@jyp.pe',
  empleados: { nombre: 'Ana', apellido: 'Torres' },
};

export function crearFila(
  sobrescribir: Partial<FilaAuditoriaActividad>
): FilaAuditoriaActividad {
  return {
    id: '0193a000-0000-7000-8000-000000000001',
    created_at: new Date('2026-11-08T15:20:00.000Z'),
    accion: 'UPDATE',
    tabla_afectada: 'empleados',
    registro_id: ID_EMPLEADO,
    valores_antes: null,
    valores_despues: null,
    afectado_tipo: 'empleado',
    afectado_id: ID_EMPLEADO,
    usuarios: ACTOR,
    ...sobrescribir,
  };
}

export const empleadoBase = {
  id: ID_EMPLEADO,
  nombre: 'Luis',
  apellido: 'Quispe',
  cargo_id: ID_CARGO_ANTES,
  area_id: ID_AREA,
  telefono: '999111222',
  activo: true,
  deleted_at: null,
  updated_at: '2026-11-01T10:00:00.000Z',
};
