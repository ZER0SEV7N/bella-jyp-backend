// test/n8n/workflow-jyp-trabajos.spec.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Regresión de INF-F5: el workflow de n8n no debe fijar el host del backend.
 * La URL se resuelve en ejecución desde la variable de entorno del contenedor.
 */
type NodoWorkflow = { name: string; parameters?: Record<string, unknown> };
type Workflow = { nodes: NodoWorkflow[] };

const RUTA_WORKFLOW = 'n8n/workflows/jyp-trabajos.json';
const RUTA_COMPOSE = 'docker-compose.yml';
const RUTA_ENTORNO = '.env.example';
const URL_FIJA = 'http://backend:3000';
const URL_ESPERADA =
  '={{$env.JYP_BACKEND_URL}}/api/v1/integraciones/n8n/validar';

function leer(ruta: string): string {
  return readFileSync(resolve(process.cwd(), ruta), 'utf8');
}

function leerWorkflow(): Workflow {
  return JSON.parse(leer(RUTA_WORKFLOW)) as Workflow;
}

function textosDe(valor: unknown): string[] {
  if (typeof valor === 'string') return [valor];
  if (Array.isArray(valor))
    return valor.flatMap((elemento) => textosDe(elemento));
  if (valor && typeof valor === 'object') {
    return Object.values(valor).flatMap((elemento) => textosDe(elemento));
  }
  return [];
}

describe('Workflow jyp-trabajos.json (INF-F5)', () => {
  it('Debe garantizar que no debe tener http://backend:3000 hardcodeado en ningún nodo', () => {
    // Arrange
    const workflow = leerWorkflow();

    // Act
    const textos = workflow.nodes.flatMap((nodo) => textosDe(nodo));

    // Assert
    expect(textos.some((texto) => texto.includes(URL_FIJA))).toBe(false);
  });

  it('Debe usar {{$env.JYP_BACKEND_URL}} en el nodo Verificar HMAC en backend', () => {
    // Arrange
    const workflow = leerWorkflow();

    // Act
    const nodo = workflow.nodes.find(
      (elemento) => elemento.name === 'Verificar HMAC en backend'
    );
    const url = nodo?.parameters?.['url'];

    // Assert
    expect(nodo).toBeDefined();
    expect(url).toBe(URL_ESPERADA);
    expect(typeof url).toBe('string');
    expect(url as string).toContain('{{$env.JYP_BACKEND_URL}}');
  });

  it('Debe declarar JYP_BACKEND_URL en Compose y en el ejemplo de entorno', () => {
    // Arrange
    const compose = leer(RUTA_COMPOSE);
    const ejemplo = leer(RUTA_ENTORNO);

    // Act
    const enCompose = /JYP_BACKEND_URL:\s*\$\{JYP_BACKEND_URL/.test(compose);
    const enEjemplo = /^JYP_BACKEND_URL=/m.test(ejemplo);

    // Assert
    expect(enCompose).toBe(true);
    expect(enEjemplo).toBe(true);
  });

  it('Debe habilitar $env en el nodo de n8n 2.44.6 desde Compose', () => {
    // Arrange
    const compose = leer(RUTA_COMPOSE);
    const variable = /N8N_BLOCK_ENV_ACCESS_IN_NODE:\s*"false"/;

    // Act
    const habilitada = variable.test(compose);

    // Assert
    expect(habilitada).toBe(true);
  });
});
