# agencia

Agencia privada de 10 agentes de marketing para Markana Café, con una consultora de TI preparada pero apagada. Las reglas de trabajo están en `CLAUDE.md`, el plan en `docs/plan_original.md` y las decisiones tomadas al construir en `docs/decisiones.md`.

## Servicios

| Servicio | Qué hace | Local (`docker compose`) | Nube |
| --- | --- | --- | --- |
| `db` | Postgres 16 con una base por marca | Contenedor | Cloud SQL |
| `gcs` | Almacenamiento de archivos | fake-gcs-server | Cloud Storage |
| `worker-markana` | Corre las tareas de los agentes (`apps/worker`) | Servidor local en el puerto 8081 que recibe `POST /lanzar` | Cloud Run Jobs |
| `panel` | El panel web (`apps/panel`) | http://localhost:3000 | Cloud Run con IAP |
| `programador` | Los horarios (`apps/programador`, node-cron) | Contenedor | Cloud Scheduler (no se despliega) |

## Variables de entorno por servicio (Paso 10.4)

Los nombres son los mismos que tendrán los secretos y variables en la nube. Los valores nunca van a Git: `.env.example` tiene solo los nombres y los archivos reales (`.env`, `.env.markana`, `.env.panel`) están en `.gitignore`. Lo que pone `docker-compose.yml` no hace falta escribirlo.

### `.env` · Postgres local

| Variable | Para qué |
| --- | --- |
| `POSTGRES_PASSWORD` | Clave del superusuario de la base local |
| `CLAVE_WORKER_MARKANA`, `CLAVE_PANEL_MARKANA` | Claves de los usuarios de base de Markana |
| `CLAVE_WORKER_CONSULTORA`, `CLAVE_PANEL_CONSULTORA` | Claves de los usuarios de base de la consultora |

### `.env.markana` · worker de Markana

| Variable | Para qué | En la nube |
| --- | --- | --- |
| `DB_NAME`, `DB_USER`, `DB_PASS` | Base y usuario propios de la marca (`DB_PASS` = `CLAVE_WORKER_MARKANA`) | Secreto |
| `OPENCODE_BASE_URL`, `OPENCODE_KEY` | Modelos de los agentes | Secreto |
| `APIFY_TOKEN` | Hashtags de TikTok por Apify (tendencias, D145) | Secreto `markana-apify` |
| `CLIMA_API_KEY` | Weather API de Google Maps Platform (tendencias, D145) | Secreto |
| `TENDENCIAS_GOOGLE_RSS`, `TENDENCIAS_NOTICIAS_RSS` | Opcionales: otros feeds de tendencias | Variable |
| `IG_TOKEN`, `FB_PAGE_TOKEN` | Tokens de Meta para publicar (D125) | Secreto |
| `IG_USER_ID`, `FB_PAGE_ID` | IDs de Meta de la marca | Variable |
| `BUCKET` | Bucket de la marca | Variable |
| `MEDIOS_MODO` | `simulado` en local; en la nube no existe | — |
| `VERTEX_REGION`, `GOOGLE_CLOUD_PROJECT` | Imagen y Veo en Vertex AI | Variable |
| `MARKANA_FLUX_KEY`, `MARKANA_FAL_KEY`, `MARKANA_RUNWAY_KEY` | Proveedores de imagen y video de respaldo | Secreto |
| `PUBLICAR_REAL` | `false` en local (publicación simulada) | `true` |
| `META_GRAPH_VERSION`, `META_ETIQUETA_IA` | Opcionales de la Graph API (D2a) | Variable |
| `MARCA`, `DB_HOST`, `ALMACENAMIENTO`, `STORAGE_EMULATOR_HOST` | Los pone `docker-compose.yml` | Variable (`MARCA`, `DB_HOST`) |
| `TAREA` | La tarea de cada ejecución | La pone cada trabajo |

### `.env.panel` · panel

| Variable | Para qué | En la nube |
| --- | --- | --- |
| `CORREO_DUENO` | Tu correo: el único que entra | Variable |
| `DB_PASS_PANEL_MARKANA`, `DB_PASS_PANEL_CONSULTORA` | Claves del panel en cada base | Secreto |
| `AUTH_MODO`, `LANZADOR`, `ALMACENAMIENTO`, `DB_HOST`, `WORKER_URL_MARKANA`, `STORAGE_EMULATOR_HOST` | Los pone `docker-compose.yml` (`local`) | `iap`, `cloudrun`, `gcs` |
| `IAP_AUDIENCE` | Solo en la nube, con IAP | Variable |
| `BUCKET_MARKANA`, `BUCKET_CONSULTORA` | Buckets de cada marca (en local, `markana-local`) | Variable |

### Programador

Solo usa `WORKER_URL_MARKANA` y `TZ`, que pone `docker-compose.yml`. No se despliega en la nube: allí los horarios son de Cloud Scheduler (D146).

## Comandos

```bash
npm run db:reset:local
```

```bash
npm test
```

```bash
npm run test:db
```

```bash
npm run verificar:fase-f
```

## Revisión de seguridad (Paso 10.3)

Antes de subir a la nube. Ninguna debe mostrar algo alto o crítico que tenga arreglo (D147).

```bash
node --version
```

```bash
npm audit --omit=dev --audit-level=high
```

```bash
gitleaks git --redact .
```

```bash
docker pull node:26-slim && docker compose build --no-cache
```

```bash
trivy image --severity HIGH,CRITICAL --ignore-unfixed agencia-worker-markana
```

- `gitleaks` lee `.gitleaksignore`: ahí solo van hallazgos revisados que no son claves.
- Las imágenes parten de `node:26-slim` fijada por su huella (`@sha256:…`); Dependabot propone la nueva cada semana.
- La etapa final aplica los parches de Debian (`apt-get upgrade`) y no lleva npm.
- Las altas de Debian sin arreglo publicado no frenan la subida: se revisan cuando Dependabot cambia la huella.
