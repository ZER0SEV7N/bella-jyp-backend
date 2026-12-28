//src/modules/core/audit/config/tablas-organizacion.config.ts
import type { TablaAuditoriaConfig } from './auditoria-tipos.config';
import { CAMPOS_BAJA, moneda, numero, opcion, referencia, texto } from './auditoria-campos.config';

export const TABLAS_AUDITORIA_ORGANIZACION: Record<string, TablaAuditoriaConfig> = {
  area: {
    moduloEtiqueta: 'Áreas',
    afectado: { tipo: 'area', origen: 'propio' },
    campos: {
      nombre: texto('Nombre'),
      descripcion: texto('Descripción'),
      ...CAMPOS_BAJA,
    },
    resumen: {
      CREACION: 'Creó el área {afectado}',
      EDICION: 'Editó el área {afectado}: {campos}',
      BAJA: 'Dio de baja el área {afectado}',
      REACTIVACION: 'Reactivó el área {afectado}',
      ELIMINACION: 'Eliminó el área {afectado}',
    },
  },
  cargo: {
    moduloEtiqueta: 'Cargos',
    afectado: { tipo: 'cargo', origen: 'propio' },
    campos: {
      id_area: referencia('Área', 'area'),
      nombre: texto('Nombre'),
      descripcion: texto('Descripción'),
      sueldo_minimo: moneda('Sueldo mínimo'),
      sueldo_maximo: moneda('Sueldo máximo'),
      ...CAMPOS_BAJA,
    },
    resumen: {
      CREACION: 'Creó el cargo {afectado}',
      EDICION: 'Editó el cargo {afectado}: {campos}',
      BAJA: 'Dio de baja el cargo {afectado}',
      REACTIVACION: 'Reactivó el cargo {afectado}',
      ELIMINACION: 'Eliminó el cargo {afectado}',
    },
  },
  jornada: {
    moduloEtiqueta: 'Jornadas',
    afectado: { tipo: 'jornada', origen: 'propio' },
    campos: {
      nombre: texto('Nombre'),
      descripcion: texto('Descripción'),
      duracion: opcion('Duración', {
        TIEMPO_COMPLETO: 'Tiempo completo',
        TIEMPO_PARCIAL: 'Tiempo parcial',
      }),
      turno: opcion('Turno', {
        MANANA: 'Mañana',
        TARDE: 'Tarde',
        NOCHE: 'Noche',
        MIXTO: 'Mixto',
        ROTATIVO: 'Rotativo',
      }),
      modalidad: opcion('Modalidad', {
        PRESENCIAL: 'Presencial',
        REMOTO: 'Remoto',
        HIBRIDO: 'Híbrido',
      }),
      tolerancia_minutos: numero('Tolerancia (minutos)'),
      total_horas_semana: numero('Horas por semana'),
      ...CAMPOS_BAJA,
    },
    resumen: {
      CREACION: 'Creó la jornada {afectado}',
      EDICION: 'Editó la jornada {afectado}: {campos}',
      BAJA: 'Dio de baja la jornada {afectado}',
      REACTIVACION: 'Reactivó la jornada {afectado}',
      ELIMINACION: 'Eliminó la jornada {afectado}',
    },
  },
  jornada_area: {
    moduloEtiqueta: 'Jornadas',
    afectado: { tipo: 'jornada', origen: 'campo', campo: 'jornada_id' },
    campos: {
      jornada_id: referencia('Jornada', 'jornada'),
      area_id: referencia('Área', 'area'),
    },
    resumen: {
      CREACION: 'Asignó el área {area_id} a la jornada {afectado}',
      EDICION: 'Cambió las áreas de la jornada {afectado}',
      ELIMINACION: 'Quitó el área {area_id} de la jornada {afectado}',
    },
  },
  configuracion_empresa: {
    moduloEtiqueta: 'Empresa',
    afectado: { tipo: 'empresa', origen: 'ninguno' },
    campos: {
      razon_social: texto('Razón social'),
      ruc: texto('RUC'),
      direccion: texto('Dirección'),
      regimen_laboral: opcion('Régimen laboral', {
        GENERAL: 'General',
        PEQUENA_EMPRESA: 'Pequeña empresa',
        MICROEMPRESA: 'Microempresa',
      }),
      cuenta_cargo: texto('Cuenta de cargo'),
    },
    resumen: {
      CREACION: 'Configuró los datos de la empresa',
      EDICION: 'Actualizó la configuración de la empresa: {campos}',
      BAJA: 'Dio de baja la configuración de la empresa',
      REACTIVACION: 'Reactivó la configuración de la empresa',
      ELIMINACION: 'Eliminó la configuración de la empresa',
    },
  },
};
