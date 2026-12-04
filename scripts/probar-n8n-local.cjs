#!/usr/bin/env node
/**
 * Prueba de humo local del canal n8n (Transactional Outbox -> webhook -> ejecutor).
 *
 * Recorre el flujo real de BOLETAS con los datos demo:
 *   1. Importa las marcaciones de `scripts/pruebas-demo/excel/01-marcaciones-completas.xlsx`.
 *   2. Genera y aprueba las incidencias del período.
 *   3. Calcula las planillas y espera el trabajo de BullMQ/Piscina.
 *   4. Congela cada planilla; el backend crea un trabajo BOLETAS por cada una.
 *   5. Espera a que n8n reclame, genere los PDF/.eml y registre el resultado.
 *
 * Requisitos: backend escuchando en JYP_API_URL, PostgreSQL/Redis/n8n de Compose activos y
 * el workflow `jyp-trabajos` publicado. Ver docs/GUIA-N8N-LOCAL.md.
 */
'use strict';

const { randomUUID } = require('node:crypto');
const { access, readFile } = require('node:fs/promises');
const { resolve } = require('node:path');

const API = (process.env.JYP_API_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const PERIODO = process.env.JYP_PERIODO || '2026-09';
const PASSWORD = process.env.JYP_PASSWORD || 'Demo_JYP_2026!';
const DOC_ADMIN = process.env.JYP_DOC_ADMIN || '09900001';
const DOC_CONTADOR = process.env.JYP_DOC_CONTADOR || '09900003';
const RUTA_EXCEL = resolve(
  __dirname,
  'pruebas-demo',
  'excel',
  '01-marcaciones-completas.xlsx'
);
const RUTA_ARCHIVOS = resolve(
  process.env.ARCHIVOS_INTEGRACION_DIR || 'archivos/integraciones'
);
const SOLO_N8N = process.argv.includes('--solo-n8n');

let token = '';

function esperar(ms) {
  return new Promise((resolver) => setTimeout(resolver, ms));
}

async function api(metodo, ruta, cuerpo, estadoEsperado = 200) {
  const esFormulario = cuerpo instanceof FormData;
  const respuesta = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(cuerpo && !esFormulario ? { 'content-type': 'application/json' } : {}),
    },
    ...(cuerpo
      ? { body: esFormulario ? cuerpo : JSON.stringify(cuerpo) }
      : {}),
  });
  const texto = await respuesta.text();
  let datos;
  try {
    datos = JSON.parse(texto);
  } catch {
    datos = texto;
  }
  if (respuesta.status !== estadoEsperado) {
    throw new Error(
      `${metodo} ${ruta} -> HTTP ${respuesta.status}: ${texto.slice(0, 500)}`
    );
  }
  return datos?.data === undefined ? datos : datos.data;
}

async function login(documento) {
  const sesion = await api('POST', '/api/v1/core/auth/login', {
    tipo_documento: 'DNI',
    nro_documento: documento,
    password: PASSWORD,
  });
  if (!sesion?.accessToken) throw new Error('El login no devolvió accessToken.');
  token = sesion.accessToken;
}

async function esperarTrabajoPlanilla(trabajoId) {
  const limite = Date.now() + 120_000;
  while (Date.now() < limite) {
    const estado = await api('GET', `/api/v1/nomina/planillas/trabajos/${trabajoId}`);
    if (['completed', 'failed'].includes(estado.estado)) {
      if (estado.estado === 'failed') {
        throw new Error(`El cálculo de planillas falló: ${JSON.stringify(estado)}`);
      }
      return estado;
    }
    await esperar(500);
  }
  throw new Error(`El trabajo de planillas ${trabajoId} no terminó en 120 s.`);
}

async function esperarTrabajoN8n(trabajoId) {
  const limite = Date.now() + 300_000;
  while (Date.now() < limite) {
    const trabajo = await api('GET', `/api/v1/integraciones/trabajos/${trabajoId}`);
    if (['COMPLETADO', 'FALLIDO'].includes(trabajo.estado)) return trabajo;
    await esperar(1000);
  }
  throw new Error(`El trabajo n8n ${trabajoId} no terminó en 300 s.`);
}

async function comprobarManifiesto(trabajoId) {
  const directorio = resolve(RUTA_ARCHIVOS, trabajoId);
  const manifiesto = JSON.parse(
    await readFile(resolve(directorio, 'manifest.json'), 'utf8')
  );
  for (const archivo of manifiesto.archivos) {
    await access(resolve(directorio, archivo.nombre));
  }
  return { directorio, manifiesto };
}

async function prepararPeriodo() {
  await login(DOC_ADMIN);
  const formulario = new FormData();
  formulario.append(
    'archivo',
    new Blob([await readFile(RUTA_EXCEL)]),
    'marcaciones.xlsx'
  );
  const importacion = await api(
    'POST',
    '/api/v1/asistencia/importacion/importar-excel',
    formulario,
    201
  );
  const generado = await api('POST', '/api/v1/asistencia/incidencias/generar-cierre', {
    periodo: PERIODO,
    limite: 100,
  });
  const aprobado = await api('PATCH', '/api/v1/asistencia/incidencias/aprobar', {
    periodo: PERIODO,
  });
  console.log(
    `[1/5] Asistencia: ${importacion.insertadas} marcaciones, ` +
      `${generado.errores} errores, ${aprobado.registros_aprobados} incidencias aprobadas.`
  );
}

async function calcularPlanillas() {
  await login(DOC_CONTADOR);
  const solicitud = await api(
    'POST',
    '/api/v1/nomina/planillas/generar',
    { periodo: PERIODO, solicitud_id: randomUUID() },
    202
  );
  const estado = await esperarTrabajoPlanilla(solicitud.trabajo_id);
  console.log(
    `[2/5] Planillas: ${estado.resultado?.total ?? '?'} calculadas, ` +
      `${estado.resultado?.fallidos ?? '?'} fallidas.`
  );
}

async function congelarPlanillas() {
  const listado = await api(
    'GET',
    `/api/v1/nomina/planillas?periodo=${PERIODO}&page=1&limit=100`
  );
  const planillas = listado.data || listado;
  if (!planillas.length) throw new Error('No hay planillas calculadas para congelar.');

  let congeladas = 0;
  for (const resumen of planillas) {
    if (resumen.estado === 'CONGELADO' || resumen.estado === 'DECLARADO') continue;
    const planilla = await api('GET', `/api/v1/nomina/planillas/${resumen.id}`);
    await api(
      'POST',
      `/api/v1/nomina/planillas/${resumen.id}/congelar`,
      {
        version: planilla.version,
        motivo: 'Prueba local del canal n8n',
      },
      201
    );
    congeladas += 1;
  }
  console.log(`[3/5] Cierre: ${congeladas} planillas congeladas.`);
}

async function solicitarBoletas() {
  const trabajo = await api(
    'POST',
    '/api/v1/integraciones/exportaciones',
    {
      tipo: 'BOLETAS',
      periodo: PERIODO,
      idempotencia: randomUUID(),
      configuracion: {},
    },
    202
  );
  if (!trabajo.id) throw new Error('La exportación no devolvió el id del trabajo.');
  console.log(`[4/5] n8n: trabajo BOLETAS ${trabajo.id} encolado.`);
  return [trabajo.id];
}

async function validarBoletas(trabajos) {
  const resultados = [];
  for (const trabajoId of trabajos) {
    const trabajo = await esperarTrabajoN8n(trabajoId);
    const { directorio, manifiesto } = await comprobarManifiesto(trabajoId);
    resultados.push({ trabajoId, estado: trabajo.estado, directorio, manifiesto });
  }
  const fallidos = resultados.filter((r) => r.estado !== 'COMPLETADO');
  console.log(
    `[5/5] n8n: ${resultados.length - fallidos.length}/${resultados.length} ` +
      'trabajos completados con manifiesto y archivos verificados.'
  );
  return resultados;
}

async function main() {
  console.log(`Probando n8n contra ${API} (período ${PERIODO}).`);
  await api('GET', '/api/v1/health');
  if (SOLO_N8N) {
    console.log('[1/5] Se omite la preparación de asistencia (--solo-n8n).');
    console.log('[2/5] Se omite el cálculo de planillas (--solo-n8n).');
    await login(DOC_CONTADOR);
  } else {
    await prepararPeriodo();
    await calcularPlanillas();
  }
  await congelarPlanillas();
  const trabajos = await solicitarBoletas();
  const resultados = await validarBoletas(trabajos);

  console.log('Resultado:');
  for (const resultado of resultados) {
    const archivos = resultado.manifiesto.archivos.map((a) => a.nombre).join(', ');
    console.log(`  - ${resultado.trabajoId} [${resultado.estado}] ${archivos}`);
    console.log(`    ${resultado.directorio}`);
  }
}

main().catch((error) => {
  console.error(`\nLa prueba falló: ${error.message}`);
  process.exitCode = 1;
});
