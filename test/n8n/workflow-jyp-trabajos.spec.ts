// test/n8n/workflow-jyp-trabajos.spec.ts
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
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

  it('Debe copiar el workflow y el importador en la imagen n8n (INF-F6)', () => {
    // Arrange
    const dockerfile = leer('n8n/Dockerfile');

    // Act y Assert
    expect(dockerfile).toContain('COPY n8n/workflows /opt/jyp/n8n/workflows');
    expect(dockerfile).toContain(
      'COPY n8n/importar-workflow.cjs /opt/jyp/n8n/importar-workflow.cjs'
    );
  });

  it('Debe importar y activar el workflow antes de iniciar n8n desde Compose (INF-F6)', () => {
    // Arrange
    const compose = leer(RUTA_COMPOSE);

    // Act y Assert
    expect(compose).toMatch(/n8n-workflow:/);
    expect(compose).toContain('node /opt/jyp/n8n/importar-workflow.cjs');
    expect(compose).toMatch(
      /n8n-workflow:\s*\n\s*condition:\s*service_completed_successfully/
    );
  });

  it('Debe importar y activar el workflow de forma idempotente (INF-F6)', () => {
    // Arrange: CLI simulada con almacenamiento en memoria y archivo de exportación temporal.
    const cargar = createRequire(resolve(process.cwd(), 'package.json'));
    const { importarYActivar } = cargar(
      resolve(process.cwd(), 'n8n/importar-workflow.cjs')
    ) as {
      importarYActivar: (opciones: {
        archivo: string;
        ejecutar: (bin: string, args: string[]) => string;
      }) => { id: string; name: string; actualizado: boolean };
    };
    const workflows: Array<Record<string, unknown>> = [];
    const ejecutar = (_bin: string, args: string[]) => {
      const ruta = args
        .find((arg) => arg.startsWith('--output=') || arg.startsWith('--input='))
        ?.split('=')[1];
      if (args[0] === 'export:workflow' && ruta) {
        writeFileSync(ruta, JSON.stringify(workflows));
      } else if (args[0] === 'import:workflow' && ruta) {
        const importado = JSON.parse(readFileSync(ruta, 'utf8')) as Record<
          string,
          unknown
        >;
        const existente = workflows.findIndex(
          (workflow) =>
            (importado.id && workflow.id === importado.id) ||
            workflow.name === importado.name
        );
        if (existente >= 0)
          workflows[existente] = { ...workflows[existente], ...importado };
        else workflows.push({ ...importado, id: 'wf-jyp-trabajos-1' });
      } else if (args[0] === 'publish:workflow') {
        const id = args.find((arg) => arg.startsWith('--id='))?.split('=')[1];
        const workflow = workflows.find((item) => item.id === id);
        if (workflow) workflow.active = true;
      }
      return '';
    };

    // Act: ejecutar dos veces la importación.
    const primera = importarYActivar({
      archivo: resolve(process.cwd(), RUTA_WORKFLOW),
      ejecutar,
    });
    const segunda = importarYActivar({
      archivo: resolve(process.cwd(), RUTA_WORKFLOW),
      ejecutar,
    });

    // Assert: se actualiza el mismo workflow, queda activo y no se duplica.
    expect(primera.actualizado).toBe(false);
    expect(segunda.actualizado).toBe(true);
    expect(segunda.id).toBe(primera.id);
    expect(workflows).toHaveLength(1);
    expect(workflows[0]).toMatchObject({
      id: 'wf-jyp-trabajos-1',
      name: 'JYP - Archivos y correos locales',
      active: true,
    });
  });
});
