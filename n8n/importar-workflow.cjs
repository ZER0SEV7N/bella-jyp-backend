//n8n/importar-workflow.cjs
//Importa y publica el workflow jyp-trabajos de forma idempotente usando la CLI de n8n (INF-F6).
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const RUTA_POR_DEFECTO = '/opt/jyp/n8n/workflows/jyp-trabajos.json';

/**
 * Ejecuta un comando de la CLI de n8n.
 * @param {string[]} args - Argumentos para la CLI.
 * @param {Function} ejecutar - Ejecutor inyectable para pruebas.
 * @returns {string} Salida estándar del comando.
 */
function ejecutarCli(args, ejecutar) {
  return ejecutar('n8n', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

/**
 * Exporta todos los workflows actuales de n8n a un archivo temporal y los devuelve.
 * @param {Function} ejecutar - Ejecutor inyectable para pruebas.
 * @param {string} directorio - Directorio temporal de trabajo.
 * @returns {Array<Record<string, unknown>>} Workflows presentes en la base de n8n.
 */
function exportarWorkflows(ejecutar, directorio) {
  const salida = join(directorio, 'workflows-export.json');
  ejecutarCli(['export:workflow', '--all', `--output=${salida}`], ejecutar);
  const contenido = JSON.parse(readFileSync(salida, 'utf8'));
  if (Array.isArray(contenido)) return contenido;
  return Array.isArray(contenido?.workflows) ? contenido.workflows : [];
}

/**
 * Busca el workflow por nombre; si existe reutiliza su ID y si no lo crea una sola vez.
 * Luego lo publica para que el webhook quede registrado al arrancar n8n.
 * @param {{ archivo?: string, ejecutar?: Function }} opciones - Ruta del workflow y ejecutor inyectable.
 * @returns {{ id: string, name: string, actualizado: boolean }} Resultado de la importación.
 */
function importarYActivar(opciones = {}) {
  const archivo = opciones.archivo || RUTA_POR_DEFECTO;
  const ejecutar =
    opciones.ejecutar ||
    ((bin, args, opcionesCli) => execFileSync(bin, args, opcionesCli));
  const directorio = mkdtempSync(join(tmpdir(), 'jyp-n8n-workflow-'));

  try {
    const original = JSON.parse(readFileSync(archivo, 'utf8'));
    const existentes = exportarWorkflows(ejecutar, directorio);
    const actual = existentes.find((workflow) => workflow.name === original.name);
    const preparado = { ...original, active: false };
    if (actual?.id) preparado.id = actual.id;
    else delete preparado.id;

    const rutaImportacion = join(directorio, 'jyp-trabajos.json');
    writeFileSync(rutaImportacion, JSON.stringify(preparado, null, 2));
    ejecutarCli(
      ['import:workflow', `--input=${rutaImportacion}`],
      ejecutar
    );

    const despues = exportarWorkflows(ejecutar, directorio);
    const guardados = despues.filter(
      (workflow) => workflow.name === original.name
    );
    if (guardados.length !== 1 || !guardados[0].id)
      throw new Error(
        `No se pudo identificar un único workflow '${original.name}' tras importarlo.`
      );

    const workflow = guardados[0];
    try {
      ejecutarCli(['publish:workflow', `--id=${workflow.id}`], ejecutar);
    } catch {
      ejecutarCli(
        ['update:workflow', `--id=${workflow.id}`, '--active=true'],
        ejecutar
      );
    }

    return {
      id: workflow.id,
      name: workflow.name,
      actualizado: Boolean(actual),
    };
  } finally {
    rmSync(directorio, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try {
    const resultado = importarYActivar();
    console.log(
      `Workflow '${resultado.name}' ${resultado.actualizado ? 'actualizado' : 'importado'} y activado (${resultado.id}).`
    );
  } catch (error) {
    console.error(
      `No se pudo importar ni activar el workflow de n8n: ${error.message}`
    );
    process.exitCode = 1;
  }
}

module.exports = { importarYActivar, exportarWorkflows, RUTA_POR_DEFECTO };
