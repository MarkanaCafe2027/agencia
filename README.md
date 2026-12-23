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
| `OPENCODE_BASE_URL`, `OPENCODE_KEY` | Modelos de los agentes. `OPENCODE_KEY` admite varias claves separadas por coma (D179) | Secreto |
| `APIFY_TOKEN` | Hashtags de TikTok por Apify (tendencias, D145) | Secreto `markana-apify` |
| `CLIMA_API_KEY` | Weather API de Google Maps Platform (tendencias, D145) | Secreto |
| `TENDENCIAS_GOOGLE_RSS`, `TENDENCIAS_NOTICIAS_RSS` | Opcionales: otros feeds de tendencias | Variable |
| `IG_TOKEN`, `FB_PAGE_TOKEN` | Tokens de Meta para publicar (D125) | Secreto |
| `IG_USER_ID`, `FB_PAGE_ID` | IDs de Meta de la marca | Variable |
| `BUCKET` | Bucket de la marca | Variable |
| `MEDIOS_MODO` | `simulado` en local; en la nube no existe | — |
| `VERTEX_REGION`, `GOOGLE_CLOUD_PROJECT` | Veo en Vertex AI (us-central1 si falta) | Variable |
| `GEMINI_REGION`, `LYRIA_REGION` | Opcionales: Gemini 2.5 Flash Image y Lyria 2 (`global` si faltan, D155) | Variable |
| `MARKANA_FLUX_KEY`, `MARKANA_FAL_KEY`, `MARKANA_RUNWAY_KEY` | Proveedores de respaldo, sin usar por ahora (D154) | Secreto |
| `PUBLICAR_REAL` | `false` en local (publicación simulada) | `true` |
| `META_GRAPH_VERSION`, `META_ETIQUETA_IA` | Opcionales de la Graph API (D2a) | Variable |
| `MARCA`, `DB_HOST`, `ALMACENAMIENTO`, `STORAGE_EMULATOR_HOST` | Los pone `docker-compose.yml` | `MARCA`, `DB_HOST=/cloudsql/…` y `ALMACENAMIENTO=gcs` (D148) |
| `TAREA` | La tarea de cada ejecución | La pone cada trabajo |

### `.env.panel` · panel

| Variable | Para qué | En la nube |
| --- | --- | --- |
| `CORREO_DUENO` | Tu correo: el único que entra | Variable |
| `DB_PASS_PANEL_MARKANA`, `DB_PASS_PANEL_CONSULTORA` | Claves del panel en cada base | Secreto |
| `AUTH_MODO`, `LANZADOR`, `ALMACENAMIENTO`, `DB_HOST`, `WORKER_URL_MARKANA`, `STORAGE_EMULATOR_HOST` | Los pone `docker-compose.yml` (`local`) | `iap`, `cloudrun`, `gcs` |
| `IAP_AUDIENCE` | Solo en la nube, con IAP | Variable |
| `GOOGLE_CLOUD_PROJECT`, `REGION` | Solo en la nube: dónde están los trabajos que lanza el panel (D148) | Variable |
| `BUCKET_MARKANA`, `BUCKET_CONSULTORA` | Buckets de cada marca (en local, `markana-local`) | Variable |
| `MARCAS_ACTIVAS` | Marcas encendidas, separadas por comas. Las demás salen «Apagada» y solo dejan usar Ajustes. Sin ella (en local) manda la base (D150) | `markana` |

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

## Nube (Pasos 11 a 13)

Los scripts de `infra/` crean todo en Google Cloud. Córrelos desde la raíz del repositorio, en orden, en Cloud Shell o en Git Bash con `gcloud` instalado. Necesitan `PROYECTO`; la región por defecto es `southamerica-west1`. Son idempotentes: si algo ya existe, no lo vuelven a crear. Las claves se escriben sin que se vean y viajan por stdin: nunca como argumento ni en el historial (D149).

| Script | Paso | Qué hace |
| --- | --- | --- |
| `01_apis.sh` | 11.3 | Activa las APIs |
| `02_cuentas_servicio.sh` | 11.3 | `sa-panel`, `sa-worker-markana`, `sa-worker-consultora`, `sa-scheduler` y `sa-cloudbuild` |
| `03_artifact_registry.sh` | 11.3 | Repositorio de imágenes `agencia` |
| `04_cloudsql.sh` | 11.4 | Instancia `agencia-db`, bases `markana` y `consultora`, clave de `postgres` |
| `05_buckets.sh` | 11.6 | Un bucket privado por marca y uno para Cloud Build |
| `06_permisos.sh` | 11.6, 11.7, 13.4 | Buckets, Cloud SQL, Vertex AI y despliegue |
| `07_secretos.sh` | 11.5, 11.8, 13.6, 13.8 | Claves de servicios externos; cada una la lee solo el worker de su marca |
| `08_db_scripts.sh` | 12.1, 12.2 | Usuarios de cada marca y scripts de `db/sql/` por Cloud SQL Auth Proxy |
| `09_copiar_config.sh` | 12.3 | Copia distritos, fechas clave, temas vetados y preferencias de tu base local |
| `99_verificar.sh` | 11 | «Listo cuando» del Paso 11 |
| `10_jobs.sh` | 13.1, 13.6 | Los 5 trabajos de Markana (construye las imágenes la primera vez) |
| `11_panel.sh` | 13.2, 13.3 | Panel privado con IAP, solo para tu correo |
| `12_scheduler.sh` | 13.5, 13.6 | Los 4 horarios en hora de Lima. Viven en São Paulo (`REGION_PROGRAMADOR`): Cloud Scheduler no existe en Santiago (D153) |
| `13_verificar.sh` | 13 | «Listo cuando» de 13.1 a 13.6 |
| `14_referencias.sh` | 13.7 | Sube el libro de marca al bucket y registra las referencias |
| `15_rehacer_secretos.sh` | — | Borra y vuelve a crear secretos de servicios externos malogrados, por nombre: `bash infra/15_rehacer_secretos.sh markana-facebook markana-flux-key` (D151) |
| `20_consultora.sh` | 14.1 | Consultora preparada pero apagada: secretos de relleno (solo si faltan) y sus 3 trabajos, sin horarios (D150) |
| `21_aislamiento.sh` | 14.2 | Las 4 pruebas de aislamiento y el «Listo cuando» del 14.1. Repítela al activar la consultora |

```bash
PROYECTO=tu-id-de-proyecto bash infra/01_apis.sh
```

Después de `11_panel.sh`, cada push a `main` despliega solo con `cloudbuild.yaml` (13.4): primero `npm audit`, luego las imágenes, el panel, los 5 trabajos de Markana y los 3 de la consultora (si ya existen).

Para activar la consultora, sigue los 7 pasos de Ajustes › Marca › «Activar marca» (Paso 14).
