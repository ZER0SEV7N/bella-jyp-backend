# Guía técnica: n8n local y pruebas del canal M2M

Esta guía explica cómo levantar n8n junto al backend de planillas, cómo publicar el workflow
`JYP - Archivos y correos locales` y cómo probar de extremo a extremo el canal
`backend → n8n → archivos/correos → backend`.

> **Alcance:** desarrollo local. No describe el despliegue en Azure ni reemplaza la guía general
> [`Instrucciones.md`](../Instrucciones.md). Para el contexto funcional del módulo, revisa
> [`README.md`](../README.md), sección 6.

---

## 1. Qué se levanta y cómo se comunican los servicios

```text
┌──────────────────────┐       1. crea trabajo PENDIENTE        ┌──────────────────────┐
│  Frontend / Postman  │ ─────────────────────────────────────▶ │   Backend NestJS     │
└──────────────────────┘                                        │  (Outbox + cron 15s) │
                                                                └──────────┬───────────┘
                                                                           │ 2. POST firmado HMAC
                                                                           │    /webhook/jyp/trabajos
                                                                           ▼
                                                                ┌──────────────────────┐
                                                                │        n8n           │
                                                                │  workflow publicado  │
                                                                └──────────┬───────────┘
                                                                           │ 3. POST /validar
                                                                           │ 4. reclama trabajo
                                                                           │ 5. pagina datos
                                                                           │ 6. ejecuta tareas .cjs
                                                                           ▼
                                                                ┌──────────────────────┐
                                                                │  Backend NestJS      │
                                                                │  rutas /n8n/*        │
                                                                └──────────────────────┘
                                                                           │
                                    7. POST /resultado (manifiesto + hashes)
                                                                           ▼
                                             ./archivos/integraciones/<trabajo_id>/
                                               ├─ boleta-....pdf / .eml / .txt
                                               └─ manifest.json
```

Piezas clave:

| Pieza | Dónde vive | Qué hace |
| :--- | :--- | :--- |
| `integracion_trabajo` | PostgreSQL de la app | Bandeja de salida. Estados `PENDIENTE → PROCESANDO → COMPLETADO/FALLIDO`. |
| `DespachoN8nService` | Backend | Cron cada 15 s; firma y envía los trabajos pendientes al webhook. |
| `FirmaN8NGuard` | Backend | Valida timestamp, nonce de un solo uso (Redis) y firma HMAC-SHA256. |
| Workflow `jyp-trabajos` | n8n | Recibe, valida, ejecuta `ejecutar.cjs` y devuelve el resultado. |
| `n8n/tareas/ejecutar.cjs` | Imagen de n8n | Reclama, pagina filas y genera PDF/TXT/EML usando el `dist` compilado del backend. |
| `./archivos/integraciones` | Host | Carpeta compartida: n8n escribe, el backend solo lee y sirve las descargas. |

---

## 2. Requisitos

| Herramienta | Versión recomendada | Verificación |
| :--- | :--- | :--- |
| Docker Desktop / Engine + Compose v2 | Actual | `docker version` y `docker compose version` |
| Node.js | 22 LTS o superior | `node -v` |
| pnpm | 10+ | `pnpm -v` |
| Git | 2.40+ | `git --version` |

Todos los comandos de esta guía se ejecutan desde la raíz del backend:

```powershell
cd "C:\Users\ZER0SEV7N\Documents\Senati\JyP\planillas doc\bella-planillas-backend"
```

---

## 3. Variables de entorno que realmente importan

El archivo `.env` de la raíz lo comparten Docker Compose y el backend cuando corre en el host.
No subas `.env` al repositorio.

| Variable | Para qué sirve | Valor típico en local |
| :--- | :--- | :--- |
| `N8N_WEBHOOK_SECRET` | Llave HMAC compartida entre backend y n8n. Mínimo 32 caracteres. | `jyp_n8n_webhook_secret_super_secret_2026` |
| `N8N_WEBHOOK_URL_TRABAJOS` | URL **backend → n8n**. Es el webhook que recibe el trabajo. | `http://localhost:5678/webhook/jyp/trabajos` (backend en host) |
| `JYP_BACKEND_URL` | URL **n8n → backend**. La usa el nodo “Verificar HMAC en backend”. | `http://host.docker.internal:3000` (backend en host) |
| `N8N_CORREOS_MODO` | `LOCAL` guarda `.eml`; `SMTP` envía a Mailpit u otro servidor. | `LOCAL` o `SMTP` |
| `SMTP_HOST` / `SMTP_PORT` | Servidor SMTP cuando `N8N_CORREOS_MODO=SMTP`. | `mailpit` / `1025` |
| `N8N_DB_PASSWORD` | Contraseña de la base exclusiva de n8n. | Cadena propia |
| `N8N_ENCRYPTION_KEY` | Cifra credenciales internas de n8n. No la cambies entre reinicios. | Cadena estable de 32+ caracteres |
| `ARCHIVOS_INTEGRACION_DIR` | Carpeta de archivos generados. En Compose, n8n usa `/files`. | `./archivos/integraciones` |
| `DATABASE_URL` / `DIRECT_URL` | Base de la aplicación (no la de n8n). | `postgresql://postgres:bella@localhost:5432/planillas_db?schema=public` |

### 3.1 La trampa de `/webhook-test`

El `.env` actual puede traer:

```dotenv
N8N_WEBHOOK_URL_TRABAJOS=http://localhost:5678/webhook-test/jyp/trabajos
```

Ese path **solo** funciona mientras el editor de n8n está esperando un evento de prueba
(*Listen for test event*). Para el flujo normal usa:

```dotenv
N8N_WEBHOOK_URL_TRABAJOS=http://localhost:5678/webhook/jyp/trabajos
```

con el workflow **publicado/activo**. Si el trabajo se queda en `PENDIENTE`, revisa primero esto.

### 3.2 Backend en host vs. backend en Compose

| Escenario | `N8N_WEBHOOK_URL_TRABAJOS` | `JYP_BACKEND_URL` |
| :--- | :--- | :--- |
| Backend con `pnpm start:dev` en el host | `http://localhost:5678/webhook/jyp/trabajos` | `http://host.docker.internal:3000` |
| Backend en el servicio `backend` de Compose | `http://n8n:5678/webhook/jyp/trabajos` | `http://backend:3000` |

`docker-compose.yml` ya fuerza el valor correcto para el backend en Compose, pero **no** fija
`JYP_BACKEND_URL` para n8n: ese valor sale del `.env` o del entorno con que se recrea el contenedor.

---

## 4. Modo recomendado: infraestructura en Docker y backend en el host

Es el modo más cómodo para desarrollar: n8n, PostgreSQL, Redis y Mailpit viven en Docker; NestJS
corre con recarga en caliente y no ocupa la imagen del backend.

### 4.1 Preparar `.env`

Copia `.env.example` si aún no tienes `.env` y ajusta, como mínimo:

```dotenv
NODE_ENV='development'
DATABASE_URL='postgresql://postgres:bella@localhost:5432/planillas_db?schema=public'
DIRECT_URL='postgresql://postgres:bella@localhost:5432/planillas_db?schema=public'

JYP_BACKEND_URL='http://host.docker.internal:3000'
N8N_WEBHOOK_SECRET='jyp_n8n_webhook_secret_super_secret_2026'
N8N_WEBHOOK_URL_TRABAJOS='http://localhost:5678/webhook/jyp/trabajos'
N8N_DB_PASSWORD='n8n_db_password_super_secret_2026'
N8N_ENCRYPTION_KEY='n8n_encryption_key_super_secret_2026'
N8N_CORREOS_MODO='LOCAL'
```

Valida que Compose vea las variables obligatorias:

```powershell
docker compose config --quiet
```

Si falta `N8N_WEBHOOK_SECRET`, `JWT_ACCESS_SECRET`, `COOKIE_SECRET` o una llave de cifrado,
Compose falla con `Defina ...`.

### 4.2 Levantar la infraestructura

```powershell
docker compose up -d --build archivos-permisos postgres redis n8n-postgres n8n mailpit
docker compose ps
```

Espera a ver `healthy` en `postgres`, `redis`, `n8n-postgres` y `mailpit`, y `Up` en `n8n`.
La primera vez puede tardar: `n8n` se construye desde `n8n/Dockerfile` e incluye el `dist` del
backend.

Servicios y puertos:

| Servicio | URL / puerto | Uso |
| :--- | :--- | :--- |
| `postgres` | `localhost:5432` | Base de la aplicación. |
| `redis` | `localhost:6379` | BullMQ, caché y nonces HMAC. |
| `n8n` | `http://localhost:5678` | Editor y webhooks. |
| `mailpit` | `http://localhost:8025` | Bandeja SMTP local. |
| `n8n-postgres` | red interna `n8n-postgres:5432` | Base exclusiva de n8n. |

### 4.3 Preparar la base de datos

Si la base ya tiene el esquema actual y datos, salta este paso. Si es una base nueva:

```powershell
pnpm install
pnpm prisma generate
pnpm db:crear
pnpm db:instalar-objetos
pnpm db:seed
node scripts/aplicar-sql.cjs demo-10
```

`demo-10` carga los 10 colaboradores y marcaciones de `scripts/pruebas-demo/`. También puedes usar
`pnpm db:demo` (3 colaboradores) o `pnpm db:demo-seed` (todas las demos).

`pnpm db:crear` **no es incremental**: está pensado para una base vacía. No lo ejecutes sobre una
base poblada. Para una prueba aislada puedes crear otra base y apuntar `DATABASE_URL`/`DIRECT_URL`
solo al proceso del backend:

```powershell
docker exec planillas_db createdb -U postgres planillas_n8n
$env:DATABASE_URL="postgresql://postgres:bella@localhost:5432/planillas_n8n?schema=public"
$env:DIRECT_URL=$env:DATABASE_URL
pnpm db:crear
pnpm db:seed
node scripts/aplicar-sql.cjs demo-10
```

La demo de 10 colaboradores crea usuarios con contraseña `Demo_JYP_2026!`. Los documentos van
de `09900001` a `09900010`; `09900001` es ADMIN y `09900003` es CONTADOR.

> En el resto de la guía las consultas usan `-d planillas_db`. Si levantaste una base aislada
> (`planillas_n8n`), cambia el nombre en los comandos `psql`.

### 4.4 Arrancar el backend

```powershell
pnpm start:dev
```

Comprueba:

```powershell
curl.exe http://127.0.0.1:3000/api/v1/health
```

Debe responder `status: "online"`. Swagger queda en `http://localhost:3000/api/docs`.

### 4.5 Primer arranque de n8n

1. Abre `http://localhost:5678`.
2. Completa el registro inicial de propietario (solo la primera vez; se guarda en la base
   `n8n-postgres` y en el volumen `n8n_data`).
3. Importa el workflow:
   - **Workflows → Add workflow → Import from File**, o
   - **Workflows → Import from File**.
   - Archivo: `n8n/workflows/jyp-trabajos.json`.
4. Abre el workflow importado y revisa:
   - Nodo **Recibir trabajo**: `POST`, path `jyp/trabajos`.
   - Nodo **Verificar HMAC en backend**: URL
     `={{$env.JYP_BACKEND_URL}}/api/v1/integraciones/n8n/validar` (no debe tener una URL fija).
   - Nodo **Generar archivos y despachar correo**: comando
     `node /opt/jyp/n8n/tareas/ejecutar.cjs {{$json.data.trabajo_id}}`.
5. Activa/publica el workflow con el interruptor **Inactive → Active** (en n8n 2.x puede aparecer
   como **Publish**). Sin este paso el webhook de producción devuelve
   `404 The requested webhook "POST jyp/trabajos" is not registered`.
6. Si el editor se queda con un workflow viejo, elimina el duplicado y deja solo el publicado.

> **Importante:** el JSON del repositorio tiene `"active": false`. Importarlo no lo activa.
> Además, cada importación crea un workflow nuevo; si ya existía uno con el mismo nombre, borra
> el anterior para evitar webhooks duplicados.

#### Importación por CLI (opcional)

Si prefieres automatizar la importación:

```powershell
docker compose cp n8n/workflows/jyp-trabajos.json n8n:/tmp/jyp-trabajos.json
docker compose exec -T n8n n8n import:workflow --input=/tmp/jyp-trabajos.json
```

Obtén el ID del workflow recién importado:

```powershell
docker exec bella-planillas-backend-n8n-postgres-1 psql -U n8n -d n8n -c 'select id,name,active from workflow_entity order by "createdAt" desc;'
```

Publícalo y reinicia n8n para que registre el webhook:

```powershell
docker compose exec -T n8n n8n publish:workflow --id=<nuevo_id>
docker compose restart n8n
```

Si usas Git Bash en Windows, prefija los comandos `docker exec` con `MSYS_NO_PATHCONV=1` para que
`/tmp/...` no se convierta en una ruta de Windows.

### 4.6 Verificar la conectividad n8n → backend

```powershell
docker compose exec -T n8n node -e "fetch('http://host.docker.internal:3000/api/v1/health').then(async r=>{console.log('HTTP',r.status);console.log((await r.text()).slice(0,120))}).catch(e=>{console.error(e.message);process.exit(1)})"
```

Debe imprimir `HTTP 200` y el JSON de salud. Si falla:

- Backend en host: confirma `JYP_BACKEND_URL=http://host.docker.internal:3000` y recrea n8n.
- Linux con Podman rootless: agrega `extra_hosts: ["host.docker.internal:host-gateway"]` en
  `docker-compose.override.yml` o usa la IP del host.

---

## 5. Modo completo: backend también en Docker

Útil para probar exactamente lo que se despliega, sin depender de `pnpm start:dev`.

1. En `.env`, usa:

   ```dotenv
   JYP_BACKEND_URL='http://backend:3000'
   N8N_WEBHOOK_URL_TRABAJOS='http://n8n:5678/webhook/jyp/trabajos'
   ```

2. Levanta todo:

   ```powershell
   docker compose up -d --build
   docker compose ps
   ```

3. Espera a que `backend` esté saludable y revisa:

   ```powershell
   curl.exe http://127.0.0.1:3000/api/v1/health
   docker compose logs -f backend
   ```

4. El backend en Compose usa `DATABASE_URL` construida con `DB_USER`, `DB_PASSWORD` y `DB_NAME`.
   Si cambias de base, crea esa base en el servicio `postgres` antes de arrancar el backend.

> **Cambios de código:** la imagen `jyp-n8n-local:2.44.6` contiene una copia compilada del backend
> (`/opt/jyp/dist`). Si cambias código del backend o `n8n/tareas/*.cjs`, reconstruye n8n:
>
> ```powershell
> docker compose build n8n
> docker compose up -d --force-recreate n8n
> ```
>
> Si solo cambias el workflow JSON, vuelve a importarlo y publícalo.

---

## 6. Cómo probar el canal como es debido

### 6.1 Prueba rápida: recuperación de contraseña

Este flujo no necesita planillas ni Excel. Valida webhook, HMAC, reclamo, ejecución y manifiesto.

Con el backend arrancado (host o Compose):

```powershell
curl.exe -X POST http://127.0.0.1:3000/api/v1/core/auth/recuperar-password `
  -H "Content-Type: application/json" `
  -d '{"nro_documento":"09900005"}'
```

Espera hasta 30 segundos (el cron despacha cada 15 s y n8n debe ejecutar la tarea) y consulta el
último trabajo:

```powershell
docker exec planillas_db psql -U postgres -d planillas_db -c "select id,tipo,estado,error,creado_en,despachado_en from integracion_trabajo order by creado_en desc limit 3;"
```

Debe aparecer un `RESET_PASSWORD` en `COMPLETADO`. Luego revisa el manifiesto y el `.eml`:

```powershell
Get-ChildItem ".\archivos\integraciones" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
Get-Content ".\archivos\integraciones\<trabajo_id>\manifest.json"
```

Con `N8N_CORREOS_MODO=LOCAL` verás un archivo `restablecer-<id>.eml`; no se envía nada.
Para verlo en Mailpit, cambia a `N8N_CORREOS_MODO=SMTP` y recrea n8n:

```powershell
docker compose up -d --force-recreate n8n
```

Luego abre `http://localhost:8025`. Para pruebas usa Mailpit; evita configurar credenciales SMTP
personales en `.env`.

### 6.2 Prueba completa automatizada: boletas PDF

El repositorio incluye un script que recorre el flujo real:

1. Importa `scripts/pruebas-demo/excel/01-marcaciones-completas.xlsx`.
2. Genera y aprueba las incidencias del período `2026-09`.
3. Calcula las planillas en BullMQ/Piscina.
4. Congela las planillas abiertas.
5. Crea el trabajo `BOLETAS` y espera a n8n.
6. Verifica el manifiesto y que cada archivo exista en disco.

Con una base demo recién cargada:

```powershell
node scripts/probar-n8n-local.cjs
```

Si las planillas ya están congeladas y solo quieres reprobar n8n:

```powershell
node scripts/probar-n8n-local.cjs --solo-n8n
```

Variables opcionales:

| Variable | Default |
| :--- | :--- |
| `JYP_API_URL` | `http://127.0.0.1:3000` |
| `JYP_PERIODO` | `2026-09` |
| `JYP_PASSWORD` | `Demo_JYP_2026!` |
| `JYP_DOC_ADMIN` | `09900001` |
| `JYP_DOC_CONTADOR` | `09900003` |

Salida esperada (resumida):

```text
[1/5] Asistencia: 880 marcaciones, 0 errores, 10 incidencias aprobadas.
[2/5] Planillas: 10 calculadas, 0 fallidas.
[3/5] Cierre: 10 planillas congeladas.
[4/5] n8n: trabajo BOLETAS <uuid> encolado.
[5/5] n8n: 1/1 trabajos completados con manifiesto y archivos verificados.
```

### 6.3 Prueba manual de una exportación PLAME o BCP

Si prefieres probar por HTTP:

1. Inicia sesión con un usuario CONTADOR y guarda el `accessToken`:

   ```powershell
   curl.exe -X POST http://127.0.0.1:3000/api/v1/core/auth/login `
     -H "Content-Type: application/json" `
     -d '{"tipo_documento":"DNI","nro_documento":"09900003","password":"Demo_JYP_2026!"}'
   ```

2. Solicita la exportación. Ejemplo PLAME:

   ```powershell
   curl.exe -X POST http://127.0.0.1:3000/api/v1/integraciones/exportaciones `
     -H "Content-Type: application/json" `
     -H "Authorization: Bearer <accessToken>" `
     -d '{"tipo":"PLAME","periodo":"2026-09","idempotencia":"<uuid-v4>","configuracion":{"confirmar_montos_pagados":true}}'
   ```

   Para BOLETAS usa `"tipo":"BOLETAS"` y `"configuracion":{}`.

3. Consulta el estado:

   ```powershell
   curl.exe -H "Authorization: Bearer <accessToken>" `
     http://127.0.0.1:3000/api/v1/integraciones/trabajos/<trabajo_id>
   ```

4. Descarga un archivo cuando el estado sea `COMPLETADO`:

   ```powershell
   curl.exe -H "Authorization: Bearer <accessToken>" `
     -o archivo.txt `
     http://127.0.0.1:3000/api/v1/integraciones/trabajos/<trabajo_id>/archivos/<nombre>
   ```

La `idempotencia` debe ser un UUID nuevo por solicitud. Si repites el mismo UUID con el mismo
cuerpo, el backend devuelve el trabajo existente; si cambias el cuerpo, responde `409`.

### 6.4 Inspección de resultados

| Qué revisar | Comando |
| :--- | :--- |
| Estado de los trabajos | `docker exec planillas_db psql -U postgres -d planillas_db -c "select id,tipo,estado,error,intentos,creado_en,finalizado_en from integracion_trabajo order by creado_en desc limit 10;"` |
| Resultado/manifiesto en BD | `docker exec planillas_db psql -U postgres -d planillas_db -t -A -c "select jsonb_pretty(resultado) from integracion_trabajo where id='<trabajo_id>';"` |
| Archivos generados | `Get-ChildItem ".\archivos\integraciones\<trabajo_id>"` |
| Manifiesto local | `Get-Content ".\archivos\integraciones\<trabajo_id>\manifest.json"` |
| Logs de n8n | `docker compose logs -f n8n` |
| Logs del backend | `docker compose logs -f backend` (si corre en Compose) |
| Correos | `http://localhost:8025` (Mailpit) |

El manifiesto incluye `sha256` y `bytes` de cada archivo. El backend recalcula el hash al
descargar; si no coincide, rechaza la entrega.

---

## 7. Cómo funciona la firma HMAC (para depurar)

El backend firma cada despacho con:

```text
HMAC-SHA256(secreto, método + "\n" + ruta + "\n" + timestamp + "\n" + nonce + "\n" + body_canonico)
```

Reglas que aplica `FirmaN8NGuard`:

| Regla | Valor |
| :--- | :--- |
| Timestamp | 10 dígitos, dentro de ±5 minutos. |
| Nonce | UUID v4; se guarda en Redis como `n8n:nonce:<nonce>` durante 10 minutos. |
| Firma | Debe coincidir exactamente; se compara en tiempo constante. |
| Secreto | `N8N_WEBHOOK_SECRET`, mínimo 32 caracteres. |

Detalle importante: el despacho firma la ruta `/api/v1/integraciones/n8n/validar`, no la ruta del
webhook. n8n reenvía las mismas cabeceras y el mismo cuerpo a `/validar`; por eso la firma valida.
Si haces una prueba manual del webhook, debes firmar esa ruta, no `/webhook/jyp/trabajos`.

Un nonce reutilizado responde `401 El mensaje ya fue utilizado`. Es el comportamiento esperado,
no un fallo de configuración.

---

## 8. Diagnóstico de problemas frecuentes

| Síntoma | Causa probable | Solución |
| :--- | :--- | :--- |
| `404 The requested webhook "POST jyp/trabajos" is not registered` | Workflow inactivo, no publicado o n8n aún arrancando. | Activa/publica el workflow; espera 10–15 s; reinicia n8n si cambiaste por CLI. |
| `access to env vars denied` en el nodo HMAC | `N8N_BLOCK_ENV_ACCESS_IN_NODE` no está en `false`. | Ya está en `docker-compose.yml`; si usas otro n8n, defínelo y reinicia. |
| `La firma del mensaje no es válida` | `N8N_WEBHOOK_SECRET` distinto entre backend y n8n, o reloj desincronizado. | Usa el mismo `.env`, recrea n8n y sincroniza la hora del host. |
| `La firma está ausente o fuera de su ventana temporal` | Timestamp viejo o formato incorrecto. | Reenvía el trabajo; no reutilices cabeceras guardadas. |
| `El mensaje ya fue utilizado` | Nonce repetido. | Es correcto; genera un nuevo despacho. |
| `401/500` al validar desde n8n | `JYP_BACKEND_URL` apunta mal o el backend no está arriba. | Prueba el comando de §4.6; ajusta `host.docker.internal` o `backend`. |
| Trabajo en `PENDIENTE` para siempre | URL `/webhook-test` sin editor escuchando, workflow inactivo o cron sin correr. | Usa `/webhook/jyp/trabajos`, publica el workflow y revisa logs del backend. |
| Trabajo en `PROCESANDO` y nunca termina | n8n se cayó o el ejecutor falló antes de reportar. | Revisa `docker compose logs n8n`; el trabajo requiere revisión manual/reintento. |
| `FALLIDO` con “No se pudo generar el archivo” | Faltan datos de la planilla, concepto PLAME, cuenta BCP o fuente de boleta. | Lee `error` y `manifest.json`; corrige el dato de negocio y vuelve a solicitar. |
| `EACCES` o no se pueden escribir archivos en `/files` | Permisos del volumen `./archivos/integraciones`. | `docker compose up archivos-permisos` y revisa propietario `1000:1000`. |
| El backend no arranca y Prisma falla | Base vieja o esquema incompleto. | Usa una base nueva (`db:crear`) o aplica la migración correspondiente; no ejecutes `db:crear` sobre datos. |
| n8n muestra dos workflows iguales | Cada importación crea uno nuevo. | Deja solo el publicado y elimina el duplicado. |
| n8n no refleja cambios del backend | La imagen contiene un `dist` compilado. | `docker compose build n8n && docker compose up -d --force-recreate n8n`. |
| Mailpit no recibe correos | `N8N_CORREOS_MODO=LOCAL` o SMTP mal configurado. | Cambia a `SMTP`, recrea n8n y revisa `SMTP_HOST=mailpit`, `SMTP_PORT=1025`. |

---

## 9. Limpieza y reinicio

Detener sin borrar datos:

```powershell
docker compose stop
```

Detener y eliminar contenedores conservando volúmenes:

```powershell
docker compose down
```

**Destructivo:** elimina también bases, Redis, workflows y archivos internos de n8n:

```powershell
docker compose down -v
```

Borrar solo los archivos generados por n8n (no toca la base):

```powershell
Remove-Item ".\archivos\integraciones\*" -Recurse -Force
```

Reiniciar solo n8n después de cambiar variables:

```powershell
docker compose up -d --force-recreate n8n
```

---

## 10. Checklist de aceptación

- [ ] `docker compose ps` muestra `postgres`, `redis`, `n8n-postgres` y `mailpit` saludables.
- [ ] `http://localhost:5678` abre y el workflow `JYP - Archivos y correos locales` está activo/publicado.
- [ ] El nodo “Verificar HMAC en backend” usa `{{$env.JYP_BACKEND_URL}}` y no una URL fija.
- [ ] `docker compose exec -T n8n node -e "fetch('http://host.docker.internal:3000/api/v1/health')..."` responde 200.
- [ ] `POST /api/v1/core/auth/recuperar-password` genera un trabajo `RESET_PASSWORD` que termina `COMPLETADO`.
- [ ] `node scripts/probar-n8n-local.cjs --solo-n8n` termina con `1/1 trabajos completados`.
- [ ] El manifiesto y los archivos existen en `./archivos/integraciones/<trabajo_id>`.
- [ ] Si `N8N_CORREOS_MODO=SMTP`, el correo aparece en `http://localhost:8025`.
- [ ] No hay secretos nuevos en el repositorio ni en capturas de la guía.
