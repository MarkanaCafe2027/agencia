# Decisiones y avance de la construcción

Este archivo registra cada bloque del plan de ejecución que ya se hizo y cada decisión tomada al construir que se aparta del plan original o lo completa. Se actualiza en el mismo commit que la decisión.

Prioridad de las fuentes: `markana_marca/` manda, luego `CLAUDE.md` y después `docs/plan_original.md`. Una decisión de aquí nunca contradice el libro de marca.

## Avance por bloque

| Bloque | Qué es | Estado | Commit en `main` |
|---|---|---|---|
| B0 | Revisar el repositorio y primer commit | Hecho el 2026-12-14 | `81d3aea` |
| B1 | Estructura, Node 26 y Dependabot (2.1 y 2.2) | Hecho el 2026-12-14 (Code). Falta la parte de Chrome | `4b5ea86` |
| B2 | Docker Compose y variables (2.3 a 2.5) | Hecho el 2026-12-14. Faltan tus `.env` reales | `240c145` |
| B3 | Esquema, catálogo y permisos (3.1 y 3.2) | Hecho el 2026-12-14 con IDs de modelos provisionales | `3721c66` |
| C1a | Cargar los 10 skills | Hecho el 2026-12-14 | `362fb14` |
| C1b | Worker de agentes (Paso 4.1, HU-04 y HU-26) | Hecho el 2026-12-14. Falta construir la imagen Docker en tu computadora | `936c11a` |
| C2a | Base del panel (Paso 5.1, HU-01 a HU-03) | En curso | — |

## Pendientes que no puede hacer Claude Code desde la nube

| Pendiente | De qué bloque | Quién |
|---|---|---|
| Seguridad del repositorio en GitHub: privado, Dependabot, secret scanning y regla para `main` | B1 (prompt de Chrome) | Tú + Chrome |
| Crear `.env`, `.env.markana` y `.env.panel` desde `.env.example` | B2 | Tú |
| Tabla de IDs, rutas y tipo de API de los 10 modelos de OpenCode Go | B3 (prompt de Chrome) | Tú + Chrome; luego Code actualiza `002_catalogo.sql` |
| `docker compose build worker-markana` (aquí Docker Hub limitó las descargas) | C1b | Tú |

## Decisiones

### B0 · Repositorio

- **D01. Las imágenes del libro de marca no van en Git.** `markana_marca/logos/`, `referencias/` y `patrones/` están en `.gitignore` y se suben al bucket con un script. En Git quedan `tokens.json`, `LEEME.md` y `referencias_marca.sql`. Las imágenes siguen en el historial del commit `74e252f`, que no se reescribió.
- **D02. La cuenta de Instagram es `@markanacafe`.** El Paso 7.1 del plan dice `@markana.cafe`; manda `CLAUDE.md` y `tokens.json`.

### B1 · Estructura y Node

- **D03. `apps/panel` quedó sin `package.json` hasta C2a.** `create-next-app` no crea el proyecto en una carpeta que ya tiene uno. Sus `engines` se agregan en C2a.
- **D04. Dependabot revisa Docker en carpetas que todavía no tenían Dockerfile.** Avisa un error hasta que existan; el del worker existe desde C1b.

### B2 · Docker Compose y variables

- **D05. Saltos de línea LF obligatorios** para `*.sh`, `*.md` y `*.sql` (`.gitattributes`). En Windows, Git los cambiaría a CRLF y Postgres fallaría al correr `db/init/000_bases_y_usuarios.sh`.
- **D06. Un solo `.env.example` con tres bloques** (`.env`, `.env.markana` y `.env.panel`), porque `.gitignore` solo permite subir `.env.example`. Sin valores.
- **D07. `npm run local:bucket`** crea el bucket `markana-local` en el emulador y no falla si ya existe.
- **D08. `.local/`**, donde el emulador guarda archivos, está en `.gitignore`.

### B3 · Base de datos

- **D09. IDs de modelos provisionales.** `002_catalogo.sql` usa los IDs del plan, `ruta_api` vacía y `tipo_api = 'openai'` hasta tener la tabla del catálogo de OpenCode Go. Cambiarlos solo toca `002` y, si cambia un ID, los dos `003_marca_*.sql`.
- **D10. `001_esquema.sql` ya trae** `modelos_ia.ruta_api`, `modelos_ia.tipo_api` y `linkedin` en `cuentas_sociales.red`.
- **D11. La fila de Markana en `marca`** copia `colores` y `tipografias` tal cual de `tokens.json` (una prueba los compara). Lleva `#34C29A` y las claves de Figma. Los productos van sin precio, y `reglas` guarda ciudad, llamados a la acción, canal WhatsApp, reglas de precios, testimonios y video, redes, logo y reglas de imagen.
- **D12. `npm run db:reset:local`** borra y vuelve a crear las dos bases y corre `db/sql/` en orden. Usa el `psql` del contenedor `db`, así que no necesitas `psql` en Windows. Un script con sufijo de marca (`_markana.sql`) corre solo en esa base.
- **D13. Dos grupos de pruebas Vitest:** `npm test` (unidad, sin nada corriendo) y `npm run test:db` (necesita `docker compose up -d db` y reinicia la base al empezar).

### C1a · Skills

- **D14. Los 10 skills se pasaron del PDF a `skills/<clave>/SKILL.md` con las reglas de marca aplicadas.** Cambios respecto del documento: hashtags con mayúsculas; cierre con un llamado permitido; sin «te esperamos hoy» ni horarios o ubicaciones inventados; sin precios mientras no existan; sin testimonios inventados; video de 10 a 15 s (el Editor rechaza más de 15); objetivo `reservas`; LinkedIn para empresas; Facebook para familias; prompt de ejemplo del Director de arte según `CLAUDE.md`; el Analista prioriza mensajes y reservas.
- **D15. Dos marcadores nuevos para que el mismo skill sirva a las dos marcas:** `{{llamados}}` y `{{reglas_imagen}}`, desde `marca.reglas`. La lista de marcadores válidos y su fuente está en `apps/worker/src/marcadores.ts`; una prueba falla si un skill usa otro.
- **D16. `npm run skills:cargar`** crea una versión nueva en `skill_versiones` solo si el texto cambió, e ignora la diferencia CRLF/LF.

### C1b · Worker

- **D17. El Director llama a su equipo con un protocolo JSON propio**, no con las herramientas nativas de cada API. En cada turno responde `{"llamar": {"agente", "tarea"}}` o el plan final. Funciona igual con los formatos OpenAI y Anthropic y se prueba con respuestas grabadas. Máximo 40 turnos.
- **D18. Cliente de IA con `fetch`, sin SDK.** Formato según `modelos_ia.tipo_api`; ruta por defecto `v1/chat/completions` (OpenAI) o `v1/messages` (Anthropic) si `ruta_api` está vacía.
- **D19. Reintentos:** 2 intentos al modelo principal (con 2 s entre ellos, `REINTENTO_ESPERA_MS`) y luego el respaldo, con `uso_respaldo = true`.
- **D20. El worker se construye desde la raíz del repositorio** (`docker-compose.yml`: `context: .` y `dockerfile: apps/worker/Dockerfile`), porque usa `packages/estilo`. El plan decía `build: ./apps/worker`.
- **D21. `packages/estilo` se compila a `dist/` para correr; las pruebas usan su código fuente** con un alias de Vitest.
- **D22. Una pieza que no cumple el estilo vuelve al Copywriter hasta 2 veces; si sigue fallando, no se guarda** y llega un aviso con el motivo. Marcarla «en amarillo» necesita una columna que llega con los Pasos 8 y 9.
- **D23. Campos del Director que todavía no tienen columna** (`combinacion`, `red`, `motivo`, `contexto`, `redes_extra`, `objetivo`, `modo_fuente`) no se guardan hasta el script 007. Los hashtags van al final de `piezas.texto`, `arte` va como JSON en `prompt_imagen` y guion, audio y montaje como JSON en `guion_video`.
- **D24. Tablas de pasos posteriores:** `reglas_estilo`, `referencias_marca`, `voces`, `distritos_objetivo`, `fechas_clave`, `tendencias`, `temas_vetados` y `preferencias_marca` se leen solo si ya existen. Sin `reglas_estilo`, se usan los valores de `CLAUDE.md` (2 emojis, 3 hashtags, 1 exclamación y sus frases prohibidas).
- **D25. Un solo `plan_semanal` a la vez** con un bloqueo de Postgres (`pg_advisory_xact_lock`). Una ejecución «en curso» de más de 45 minutos se da por caída (el trabajo dura 30 como máximo).
- **D26. El plan válido tiene de 5 a 10 piezas con fechas entre hoy y 7 días después**, en hora de Lima. Si no hay cuentas sociales activas, la ejecución falla antes de llamar a ningún modelo.
- **D27. Quedan para después:** el conector de Cloud SQL (Paso 13) y `publicador.ts` con las tareas `metricas` y `publicar` (Paso 7).
