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
| C2a | Base del panel (Paso 5.1, HU-01 a HU-03) | Hecho el 2026-12-14. Falta construir la imagen Docker en tu computadora | `c2edad7` |
| C2b | Semana y aprobación (HU-05, HU-06 y HU-08 a HU-11) | Hecho el 2026-12-14 | `e9e75c9` |
| C2c | Ajustes de agentes, Registro y avisos (HU-28, HU-33 y HU-26) | Hecho el 2026-12-14 | `2b245e5` |
| C3 | Agencia de Marketing 3D (Paso 6, HU-32) | Hecho el 2026-12-14. Si ya tenías la base local, `npm run db:reset:local` | `e93d1c6` |
| D2a | Publicador de Instagram y Facebook, Reintentar y Pasar a paquete (Paso 7, HU-24) | Hecho el 2026-12-14. `npm run db:reset:local` y llenar `cuentas_sociales.id_cuenta` | `55919ff` |
| D2b | Pantalla Publicar con los paquetes manuales (HU-25) | Hecho el 2026-12-14 | `0b160a0` |
| D2c | Métricas, Resultados e informe del Analista (HU-27) | Hecho el 2026-12-15 | `ba1a3ea` |
| E1 | Cargar el paquete de marca: `referencias:subir` y `tokens.json` como única fuente de colores | Hecho el 2026-12-15. Corre `npm run referencias:subir` con `gcs` y `db` arriba (y otra vez después de E2) | `256767f` |
| E1b | Las 7 plantillas de texto sobre imagen | Hecho el 2026-12-15. Compara las muestras de `npm run plantillas:muestras` con el libro | `f435361` |
| E2a | Esquema de medios y generador simulado (8.1 y 8.2) | Hecho el 2026-12-15. `npm run db:reset:local`, `npm run referencias:subir` y `docker compose build worker-markana` | `2c1c9a6` |
| E2b | Adaptadores reales de Vertex, FLUX, Kling (FAL) y Runway con respuestas grabadas (8.2) | Hecho el 2026-12-15. Sin cuentas: se conectan en 13.7 y 13.8 | `ba47607` |
| E2c | Ajustes › Medios (HU-29) y Ajustes › Estilo (HU-30) | Hecho el 2026-12-15. `npm run skills:cargar` (cambió el skill del Director) | `8a1c84d` |
| E2d | Biblioteca: subir fotos, usar una foto tal cual y ver todo (HU-20 a HU-22) | Hecho el 2026-12-15. `npm run db:reset:local`, `npm run referencias:subir` y `docker compose build panel worker-markana` | `5d6f8fb` |
| E3a | Voces, música y montaje en el worker (Pasos 8.3 a 8.6) | Hecho el 2026-12-15. `npm run db:reset:local` (nuevo `006_audio.sql`) y `docker compose build worker-markana` | `66f4826` |
| E3b | Panel: reproductor con subtítulos (HU-23), Ajustes › Voces (HU-31) y rehacer partes del video | Hecho el 2026-12-15. `npm run db:reset:local` (nuevo `007_montaje.sql`) y `docker compose build panel worker-markana` | `2fe5f42` (con D138, `63ec03f`) |
| E3c | Elegir las redes del plan semanal, con sugerencia (pedido del dueño) | Hecho el 2026-12-15. `npm run db:reset:local` (nuevo `009_redes_plan.sql`) y `docker compose build panel worker-markana` | `c691068` |
| E4 | Cierre de la Fase E: verificador del «Listo cuando» | Hecho el 2026-12-15. `npm run db:reset:local` (nuevo `010_montaje_tiempo.sql`), un plan con `MEDIOS_MODO=simulado` y `npm run verificar:fase-e` | `a2dfea9` |
| F3a | Esquema del contexto y el feedback (Paso 9.1) y ver combinación, red y motivo de cada pieza (HU-07) | Hecho el 2026-12-15. `npm run db:reset:local` (nuevo `011_contexto_y_feedback.sql`), `npm run skills:cargar` (cambiaron el Director y el Estratega) y `docker compose build panel worker-markana` | `ff81fef` |
| F3b | Ajustes › Público, Calendario y Temas vetados (HU-16, HU-17 y HU-19) | Hecho el 2026-12-15. `npm run db:reset:local` (nuevo `012_calendario_y_vetados.sql`) y `docker compose build panel worker-markana` | `7c6ed55` |
| F3c | Pedir alternativas con un comentario y elegir entre alternativas (HU-12 y HU-13) | Hecho el 2026-12-15. `npm run db:reset:local` (nuevo `013_alternativas.sql`) y `docker compose build panel worker-markana` | `29c50e1` |
| F3d | Comentar el plan completo (HU-14) y Ajustes › Preferencias (HU-15) | Hecho el 2026-12-15. `npm run db:reset:local` (nuevo `014_feedback_plan_y_preferencias.sql`), `npm run skills:cargar` (cambió el Analista) y `docker compose build panel worker-markana` | `011ed6d` |
| F4 | Tendencias de Perú (HU-18, parte de Code del Paso 9.2) y verificador del cierre de la Fase F | Hecho el 2026-12-15. `npm run db:reset:local` (nuevo `015_tendencias.sql`), `npm run skills:cargar` (cambió el Investigador), `docker compose build panel worker-markana`, poner `APIFY_TOKEN` y `CLIMA_API_KEY` y correr `npm run verificar:fase-f` | `208a3ff` |
| G0 | Programador local con node-cron (Paso 2.3, necesario para el 10.1) y variables por servicio en el README (10.4) | Hecho el 2026-12-15. `docker compose build programador` y `docker compose up -d programador` | 2d8ae87 |
| G2 | Pruebas y revisión de seguridad (10.2 y 10.3) | Hecho el 2026-12-15. `docker compose build --no-cache` y `trivy image` de las 3 imágenes en tu computadora | 0ce16a1 |
| H2-H3 | Código para la nube (D148) y scripts de `infra/` con `cloudbuild.yaml` (11.3 a 13.7, D149) | Hecho el 2026-12-15. Correr los scripts en tu proyecto de Google Cloud (H1 antes) | dacf286 |
| I1 | Consultora preparada pero apagada (Paso 14, HU-34, D150): `infra/20_consultora.sh`, `infra/21_aislamiento.sh`, `MARCAS_ACTIVAS`, Ajustes › Marca y Redes | Hecho el 2026-12-15. `docker compose build panel worker-markana`; en la nube, `20_consultora.sh`, `11_panel.sh` (para `MARCAS_ACTIVAS`) y `21_aislamiento.sh` | debabbd |
| J1 | Plan por piezas (D161): el Director entrega el esqueleto, el worker pide a cada especialista su parte pieza por pieza, el Director revisa cada pieza y el plan reanuda si Cloud Run lo reintenta | Hecho el 2026-12-15. Local: `npm run db:reset:local` (nuevo `018_plan_por_piezas.sql`) y `npm run skills:cargar`. Nube: `bash infra/08_db_scripts.sh` (aplica 018 y carga los skills) apenas termine el despliegue | 7f781e7 |
| J2 | Medios en vivo en la Agencia de Marketing (D162): el agente que genera se ve «Generando imagen», «Generando video», etc., y el panel «Medios en curso» muestra cada medio con su estado, costo y error, también en la repetición | Hecho el 2026-12-15. Local: `npm run db:reset:local` (nuevo `019_medios_en_vivo.sql`) y `docker compose build panel`. Nube: `bash infra/08_db_scripts.sh` (aplica 019) | e393ea3 |

## Pendientes que no puede hacer Claude Code desde la nube

| Pendiente | De qué bloque | Quién |
|---|---|---|
| Seguridad del repositorio en GitHub: privado, Dependabot, secret scanning y regla para `main` | B1 (prompt de Chrome) | Tú + Chrome |
| Crear `.env`, `.env.markana` y `.env.panel` desde `.env.example` | B2 | Tú |
| Tabla de IDs, rutas y tipo de API de los 10 modelos de OpenCode Go | B3 (prompt de Chrome) | Tú + Chrome; luego Code actualiza `002_catalogo.sql` |
| `docker compose build worker-markana` (aquí Docker Hub limitó las descargas) | C1b | Tú |
| `docker compose build panel` y abrir http://localhost:3000 | C2a | Tú |
| `docker compose up -d gcs db` y `npm run referencias:subir` (sube logos, referencias y patrones al bucket local) | E1 | Tú |
| Comparar las 7 muestras de `.local/muestras/` con el libro de marca (`npm run plantillas:muestras`) | E1b | Tú |
| `docker compose build worker-markana` (ahora instala FFmpeg y espeak-ng) y probar un plan con `MEDIOS_MODO=simulado` | E2a | Tú |
| Crear las cuentas de Google Cloud (11.1 y 11.2) y, si quieres comparar, de Black Forest Labs, FAL y Runway (13.8). No antes: los créditos de Google vencen a los 90 días | E2b | Tú |
| `npm run skills:cargar` para cargar la nueva versión del skill del Director (marcador `{{medios}}`) | E2c | Tú |
| `npm run db:reset:local` (cambió `005_medios.sql`), luego `npm run referencias:subir` y `docker compose build panel worker-markana` (el panel ahora trae sharp y heic-decode). Prueba subir una foto HEIC desde el celular en Biblioteca | E2d | Tú |
| Copiar `IG_USER_ID` y `FB_PAGE_ID` de `.env.example` a tu `.env.markana` con los IDs de Meta, y el mismo token en `IG_TOKEN` y `FB_PAGE_TOKEN` | D125 | Tú |
| `npm run db:reset:local` (nuevo `006_audio.sql`), `docker compose build worker-markana` y un plan con `MEDIOS_MODO=simulado`: el reel sale con voces de espeak-ng, música, subtítulos y cierre | E3a | Tú |
| Escuchar las voces de Gemini-TTS en `es-US` y elegir las 3 del catálogo (`VOZ_1` a `VOZ_3`) cuando Text-to-Speech esté activo (11.3) | E3a (D127) | Tú + Code |
| `npm run db:reset:local` (nuevo `007_montaje.sql`) y `docker compose build panel worker-markana`. Luego, con `MEDIOS_MODO=simulado` y la voz encendida en Ajustes › Medios: escuchar una muestra en Ajustes › Voces, abrir un reel y probar Otra voz | E3b | Tú |
| `npm run db:reset:local` (nuevo `008_cuenta_instagram_markana.sql`) y revisar en Ajustes que la cuenta de Instagram diga `@markana_cafe` | D138 | Tú |
| `npm run db:reset:local` (nuevo `009_redes_plan.sql`), `docker compose build panel worker-markana` y generar un plan eligiendo solo algunas redes | E3c | Tú |
| Cerrar la Fase E en tu computadora: `npm run db:reset:local`, `docker compose build worker-markana`, encender los 4 medios en Ajustes › Medios con `MEDIOS_MODO=simulado`, lanzar un plan (`docker compose exec worker-markana node dist/lanzar.js plan_semanal`) y correr `npm run verificar:fase-e` | E4 (D140) | Tú |
| `npm run db:reset:local` (nuevo `011_contexto_y_feedback.sql`), `npm run skills:cargar` y `docker compose build panel worker-markana`. Luego abrir una pieza del plan y revisar sus etiquetas, el bloque «Por qué» y las pestañas de redes extra | F3a (D141) | Tú |
| `npm run db:reset:local` (nuevo `012_calendario_y_vetados.sql`) y `docker compose build panel worker-markana`. Luego, en Ajustes: agregar tus distritos (Público), revisar el calendario y completar las palabras clave de «competidores mencionados por nombre» con los nombres reales | F3b (D142) | Tú |
| `npm run db:reset:local` (nuevo `013_alternativas.sql`) y `docker compose build panel worker-markana`. Luego, con un plan generado: en una pieza, «Pedir alternativas» con «muy formal, más cercano y sin voz»; esperar el aviso, compararlas y «Usar esta» (Listo cuando del 9.4) | F3c (D143) | Tú |
| `npm run db:reset:local` (nuevo `014_feedback_plan_y_preferencias.sql`), `npm run skills:cargar` y `docker compose build panel worker-markana`. Luego, con un plan generado: «Comentar el plan» con «más videos y nada de carruseles»; esperar el aviso y revisar la semana. Después, en Ajustes › Preferencias, activar una regla y generar el plan siguiente (Listo cuando del 9.5) | F3d (D144) | Tú |
| F4: `npm run db:reset:local` (nuevo `015_tendencias.sql`), `npm run skills:cargar` y `docker compose build panel worker-markana`. En `.env.markana`, `APIFY_TOKEN` (Apify) y `CLIMA_API_KEY` (Google Maps Platform con la Weather API activada). Luego `docker compose exec worker-markana node dist/lanzar.js tendencias`, revisar Semana › Tendencias (la primera corrida real confirma las direcciones de los RSS de RPP, Andina y El Comercio, y el costo de Apify por debajo de US$0.50) y, después de un plan y una ronda de alternativas, `npm run verificar:fase-f` | F4 (D145) | Tú |
| G0: `docker compose build programador` (desde la nube de Code, Docker Hub respondió 429 y no se pudo construir la imagen) y `docker compose up -d programador`; `docker compose logs programador` muestra los 4 horarios | G0 (D146) | Tú |
| G2: `docker compose build --no-cache` (aquí npm no puede bajar paquetes dentro de la construcción y Debian no está en la red permitida) y `trivy image --severity HIGH,CRITICAL --ignore-unfixed` de `agencia-worker-markana`, `agencia-panel` y `agencia-programador`: sin altas ni críticas con arreglo. Marcar en la pestaña Historias de usuario los criterios de prioridad Alta que ya pasan (10.2) | G2 (D147) | Tú |
| H2-H3: con el proyecto creado (H1), correr `infra/01` a `09`, `99_verificar.sh`, `10` a `12`, `13_verificar.sh` y `14_referencias.sh` (README, sección «Nube»). Escribir las claves cuando las pidan. En la consola: el activador de Cloud Build sobre `main` con la cuenta `sa-cloudbuild` (13.4), la alerta `trabajo-fallido` (11.9) y la pantalla de consentimiento de IAP si la pide (13.3) | H2-H3 (D148, D149) | Tú + Chrome |
| H2-H4 e I1 en la nube: hechos el 2026-12-15 con Claude for Chrome (D152, D153). Falta (D154): cargar distritos, fechas y temas vetados en Ajustes del panel en la nube, `IG_USER_ID` y `FB_PAGE_ID` para publicar de verdad (`10_jobs.sh`), y los IDs y costos de los modelos de Google con las 3 voces (en lugar de 13.8 y 13.9) | H2-H4, I1 | Tú + Chrome + Code |
| (Hecho, ver la fila de arriba) I1: en la nube, después de H2-H3, `PROYECTO=… bash infra/20_consultora.sh`, otra vez `11_panel.sh` (para que el panel reciba `MARCAS_ACTIVAS=markana`) y `21_aislamiento.sh`. La prueba 3 necesita que tu cuenta pueda actuar como `sa-worker-markana` (el script da el comando si falta). En local: `docker compose build panel worker-markana` y revisar Ajustes › Marca y Redes en la consultora | I1 (D150) | Tú |
| Con las cuentas: copiar los IDs de modelo y el `costo_unidad_usd` de cada proveedor, y hacer la primera llamada real de cada adaptador | E2b | Tú + Code (13.7 a 13.9) |

## Decisiones

### B0 · Repositorio

- **D01. Las imágenes del libro de marca no van en Git.** `markana_marca/logos/`, `referencias/` y `patrones/` están en `.gitignore` y se suben al bucket con un script. En Git quedan `tokens.json`, `LEEME.md` y `referencias_marca.sql`. Las imágenes siguen en el historial del commit `74e252f`, que no se reescribió.
- **D02. La cuenta de Instagram es `@markanacafe`.** El Paso 7.1 del plan dice `@markana.cafe`; manda `CLAUDE.md` y `tokens.json`. **Reemplazada por D138:** ahora es `@markana_cafe`.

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

### C2a · Base del panel

- **D28. Next.js 16 usa `proxy.ts` en lugar de `middleware.ts`** (HU-01 dice `middleware.ts`). Corre en Node, valida el acceso en todas las rutas menos `/api/salud`, lleva `/` a la última marca usada y guarda la cookie `marca`. Cada ruta de API vuelve a validar el acceso (defensa en profundidad).
- **D29. El panel es dinámico de punta a punta:** sin `cacheComponents` ni `partialPrefetching` (venían activados por `create-next-app`). Cada pantalla lee datos privados en cada petición.
- **D30. El panel se construye desde la raíz del repositorio** (`docker-compose.yml`: `context: .` y `dockerfile: apps/panel/Dockerfile`), como el worker (D20). La salida standalone deja el servidor en `apps/panel/server.js`. Un `.dockerignore` en la raíz deja fuera `node_modules`, `.next`, `.env*`, las pruebas y las imágenes de marca.
- **D31. La consultora empieza apagada con `marca.reglas = {"activa": false}`** en `003_marca_consultora.sql`, como pide HU-02. El selector la muestra con la etiqueta «Apagada»; sus pantallas muestran «Esta marca está apagada» con enlace a Ajustes; Ajustes siempre abre; su API responde 423 `MARCA_APAGADA`. Cualquier `/api/{marca}/...` que todavía no existe responde 404 con el formato común (`MARCA_DESCONOCIDA` o `NO_EXISTE`).
- **D32. Acceso:** con `AUTH_MODO=local` entras como `CORREO_DUENO`; si además existe `K_SERVICE`, el panel no arranca (`instrumentation.ts`) y, por si acaso, cada petición responde 403. Con `AUTH_MODO=iap` se valida el JWT de IAP (ES256, claves públicas con caché de 1 hora, emisor, vencimiento y audiencia `IAP_AUDIENCE`), y el correo se compara con `CORREO_DUENO` sin importar mayúsculas. `IAP_AUDIENCE` se agrega en el Paso 13.
- **D33. Conexiones por marca:** en local, `DB_HOST` y `DB_PASS_PANEL_{MARCA}`; el conector de Cloud SQL y Secret Manager llegan en el Paso 13. La marca solo elige el pool; nunca va como parámetro SQL.
- **D34. Selector de marca:** un menú con enlaces (sirve con teclado y sin esperar a JavaScript). Al cambiar, quedas en la misma pantalla de la otra marca; desde una pieza vuelves a Semana, porque una pieza es de una sola marca. La cookie `marca` dura 365 días y es `httpOnly`.
- **D35. Colores del panel:** los títulos de Markana van en verde oscuro `#12916B`, porque el verde Markana sobre blanco no tiene contraste suficiente para texto. El verde de la marca va en la línea bajo la cabecera y en el punto del selector; el texto sobre ese color se calcula (negro sobre verde Markana). Para otra marca, el título toma su color si se lee bien sobre blanco. Sin modo oscuro: fondos blanco y menta claro.
- **D36. Datos de Inicio:** la semana va de lunes a domingo en hora de Lima. «Por revisar» cuenta borradores por `programada_para` (o `creada_en` si no tiene fecha) de esta semana y la siguiente. «Paquetes pendientes» son piezas aprobadas de una cuenta con `publica_auto = false` cuya hora ya llegó. «Alternativas en curso» cuenta el estado `rehaciendo`, que llega en el Paso 9 (por ahora 0). El gasto y el límite de medios y las fechas clave se leen solo si sus tablas ya existen (Pasos 8 y 9). Los avisos muestran como máximo 20.
- **D37. Semana, Pieza, Publicar, Registro y Ajustes quedan como pantallas «en construcción»** que dicen en qué bloque llegan (C2b, C2c y D2). Así el menú y el selector ya funcionan.
- **D38. Sin ESLint en el panel por ahora.** `typescript-eslint` no funciona con TypeScript 7 (el del worker, que npm deja en la raíz). El panel usa TypeScript 5, que es el que pide Next. Los tipos se revisan con `npm run typecheck -w @agencia/panel`, que incluye las pruebas; el build de la imagen no las revisa.
- **D39. Pruebas de pantalla:** Playwright contra `next start` en el puerto 3100, con la base local reiniciada y 5 piezas de ejemplo; dos proyectos, a 1440 y 390 px. Si tu Chromium no es el que instala Playwright, se indica con `PW_CHROMIUM`. Se ejecutan con `npm run e2e` después de `npm run build`.
- **D40. El panel no se indexa** (`robots.txt` con `Disallow: /` y `noindex`) y no envía el encabezado `X-Powered-By`.

### C2b · Semana y aprobación

- **D41. Esquema y permisos ajustados en su script original**, porque ninguna base fuera de tu computadora los usa todavía: `aprobaciones.accion` admite además `descartar`, `recuperar` y `volver_a_borrador` (`001_esquema.sql`), y `panel_{marca}` puede crear ejecuciones y cambiar su estado (`004_permisos_*.sql`, ver D44). Si ya creaste tu base local, vuelve a crearla con `npm run db:reset:local`.
- **D42. La revisión de estilo es una sola** en `packages/estilo`: además de `revisarTexto`, ahí están `reglasDesdeFilas` (lee `reglas_estilo`; el worker también la usa ahora) y `separarHashtags` y `unirHashtags`. El panel revisa en vivo en el navegador y otra vez en la API.
- **D43. «Alerta» de una pieza = su primer fallo de estilo**, calculado al leerla (solo en borrador o aprobada), mientras no exista una columna para eso (D22). «Aprobar todo» omite las piezas con alerta.
- **D44. Generar plan ahora:** el panel crea la ejecución con el mismo bloqueo que el worker (así puede devolver `ejecucion_id` en el 202 y responder 409 `EJECUCION_EN_CURSO`) y lanza `plan_semanal` con `EJECUCION_ID`; el worker usa esa ejecución en lugar de crear otra. Si el worker no responde, la ejecución queda en error y la API responde 500 `LANZAMIENTO_FALLIDO`. Con `LANZADOR=cloudrun` responde 500 `LANZADOR_NO_DISPONIBLE` hasta el Paso 13. El enlace a la vista 3D lleva a `/{marca}/agencia`, que llega en C3.
- **D45. Editar:** el texto y los hashtags se editan por separado y se guardan con los hashtags al final del texto (D23). El estilo se revisa solo si cambian el texto o los hashtags; el largo (2,200, o 1,500 en Google), si cambian el texto o la red. Cambiar la red elige la primera cuenta activa de esa red. Una aprobada vuelve a borrador si cambian el texto o la red; si solo cambia la hora, sigue aprobada.
- **D46. Horas:** aprobar una pieza con la hora vencida responde 400 `HORA_VENCIDA`; el panel lo sabe antes y pide una hora nueva (por defecto, dentro de 30 minutos). Toda hora nueva tiene que ser futura (400 `HORA_PASADA`). Volver a borrador a 5 minutos o menos de su hora responde 409 `ESTADO_INVALIDO`. Las horas se escriben y se muestran en hora de Lima.
- **D47. Colores de estado:** borrador gris, aprobada celeste y publicada verde Markana (los dos de `tokens.json`); rehaciendo ámbar `#E8A317` y error rojo `#D64545`, que no están en el libro de marca y se usan solo como señal de estado del panel, siempre con la palabra al lado. Descartada va tachada.
- **D48. Semana:** la semana se elige con `?semana=AAAA-MM-DD` (se lleva a su lunes) y los filtros de red y estado van en la URL. El detalle se abre con `?pieza={id}` como panel lateral (pantalla completa en el celular), así funciona sin JavaScript y el enlace se puede compartir; `/{marca}/pieza/{id}` lo muestra a pantalla completa. En el celular, los días sin piezas no se muestran. El filtro y el ícono de combinación llegan con su columna (Paso 9) y las miniaturas con la Biblioteca (E2): por ahora la API devuelve `combinacion` y `miniatura_url` en `null`.
- **D49. Descartar:** el motivo es opcional (hasta 1,000 caracteres) y siempre queda en `aprobaciones.comentario`. Si tiene 10 caracteres o más y ya existe la tabla `feedback` (Paso 9), también va ahí con `cambiar = '{todo}'` y `estado = 'listo'`; ese paso debe dar a `panel_{marca}` permiso para insertar en `feedback`.
- **D50. Aprobar todo** acepta rangos de hasta 31 días y dice, por ejemplo, «4 aprobadas, 2 con alertas por revisar» (y cuántas tenían la hora vencida).
- **D51. Pruebas de pantalla:** cada archivo carga sus datos (`e2e/datos.ts`) y `e2e/preparar.ts` levanta un worker de mentira en el puerto 3199 para Generar plan ahora.
- **D52. `packages/estilo` declara su propio TypeScript** (`devDependencies`, la misma versión que el worker). Sin eso, la imagen del panel no lo compilaba: `npm ci -w @agencia/panel -w @agencia/estilo` no instala el TypeScript del worker. Se vio al construir la imagen en Windows; aquí Docker Hub no deja descargar `node:26-slim`.

### C2c · Ajustes de agentes, Registro y avisos

- **D53. Ajustes › Agentes y modelos se abre aunque la marca esté apagada** (HU-34): la página y `GET/PATCH /api/{marca}/agentes` no exigen la marca activa. `PATCH` hace las mismas validaciones que `asignar_modelo` (modelo activo y que no entrena con datos: 400 `MODELO_NO_DISPONIBLE`; respaldo distinto: 400 `RESPALDO_IGUAL`) y además temperatura de 0 a 2 (se guarda con un decimal), tokens de 256 a 16,000 y versión del skill activa y del mismo agente (400 `SKILL_INVALIDO`). Otros datos: 400 `DATOS_INVALIDOS`. Todo en una transacción, con `actualizado_en = now()`.
- **D54. Versión del skill:** «La última» (`skill_version_id = null`) usa la versión activa más alta, igual que `v_config_agentes`; elegir una fija la deja aunque llegue otra. «Ver skill» lee `GET /api/{marca}/agentes/{clave}/skill`, solo lectura.
- **D55. Costo promedio de 30 días** = promedio, entre las ejecuciones de los últimos 30 días donde trabajó el agente, de la suma de sus pasos en cada una. Sin pasos: «—».
- **D56. Registro:** lista de 50 en 50, de la más nueva a la más vieja; filtros `desde`, `hasta` (días de Lima), `tipo`, `estado` y `agente` (ejecuciones donde trabajó ese agente) en la URL; un filtro inválido responde 400 `FILTRO_INVALIDO` (la pantalla muestra todo y lo avisa). El detalle se abre con `?ejecucion={id}`. El costo de medios de una ejecución suma `medios_generados` de sus piezas cuando esa tabla exista (Paso 8); hasta entonces es 0.
- **D57. Gasto del mes en un solo lugar:** `lib/gasto.ts` lo calcula para Inicio y para los totales de Registro.
- **D58. CSV:** `GET /api/{marca}/registro.csv` usa los filtros de la lista; una fila por paso con todas sus columnas (más tipo y estado de la ejecución y el número de paso), hasta 50,000 filas, con BOM y fin de línea `\r\n` para que Excel lea bien las tildes. Una celda que empieza con `=`, `+`, `-` o `@` se guarda con un apóstrofo delante, para que Excel no la ejecute como fórmula.
- **D59. Enlaces de los avisos:** se guardan sin la marca (`/semana`, `/registro?ejecucion={id}`) y el panel les antepone `/{marca}`; si no empiezan con una sola `/`, el aviso se muestra sin enlace. El worker y el aviso de error de Inicio ahora llevan al detalle de esa ejecución en Registro.
- **D60. La campana pregunta cada 4 segundos** (`GET /api/{marca}/avisos`, solo con la pestaña visible) hasta que exista el canal en vivo `GET /api/{marca}/eventos` (C3); así cumple «menos de 5 segundos». *Desde C3 usa el canal en vivo (D63) y pregunta cada minuto solo por si el canal se cae sin avisar.* Muestra los 30 más recientes y el número sin leer; al abrir uno se marca leído y lleva a su pantalla. Con la marca apagada no aparece y la API responde 423.
- **D61. Costos en pantalla:** bajo un dólar se muestran con 4 decimales (5 en cada paso), para que un paso barato no salga como US$0.00; desde un dólar, con 2.

### C3 · Agencia de Marketing 3D

- **D62. Dos canales más en Postgres:** además de `pasos` (del plan), `001_esquema.sql` avisa en `avisos` cada aviso nuevo y en `ejecuciones` cada cambio de estado de una ejecución. Así la campana (HU-26) y la barra de la vista 3D usan el mismo canal en vivo, como pide HU-26. Si ya tienes tu base local, vuelve a crearla con `npm run db:reset:local`.
- **D63. Canal en vivo:** `GET /api/{marca}/eventos` (corrección 5) con Server-Sent Events: `hola` al conectar, `paso { id, agente, estado, ejecucion_id }` (con la clave del agente, como dice HU-32, no su id), `aviso { id, tipo }`, `ejecucion { id, tipo, estado }` y `ping` cada 25 s. Una sola conexión `LISTEN` por marca para todos los navegadores, con el usuario `panel_{marca}` y el nombre `panel-en-vivo`; se abre con el primero, se cierra con el último y, si se cae, se reabre a los 3 s. Con la marca apagada responde 423.
- **D64. Reconexión (CA3):** cada conexión SSE se cierra sola a los 55 minutos (Cloud Run corta a los 60) y el navegador reconecta a los 2 s (`retry`); si el servidor responde con error, se reintenta a los 5 s. En cada (re)conexión la vista pide la foto completa (`GET /api/{marca}/agencia`) y le aplica los eventos que llegaron mientras tanto. `EVENTOS_DURACION_MS` acorta esa duración en las pruebas.
- **D65. Un solo `EventSource` por pestaña y marca**, compartido por la campana y la vista 3D (`lib/en-vivo-cliente.ts`).
- **D66. Escena:** el Director al centro y los 9 especialistas en un círculo de radio 4 (el plan decía 7). Nombre y modelo van en etiquetas HTML de Drei (`<Html>`) y no en `<Text>`: usan las letras del panel (DM Sans) y no descargan una fuente de internet. En el celular la etiqueta muestra solo el nombre y la cámara se aleja para que quepa la sala. Colores: gris `#9A9A9A` en espera, verde Markana con pulso al pensar, verde oscuro al terminar y el rojo de estado `#D64545` (D47) al fallar. Piso menta claro y escritorios blancos.
- **D67. Estado de un agente** = el de su último paso en la ejecución que se mira. La vista muestra la ejecución en curso o, si no hay, la última; una ejecución nueva la reemplaza sola, sin recargar. Debajo de la sala siempre está la lista del equipo con su estado (sirve en el celular y para lectores de pantalla); sin WebGL, es lo único que se muestra (CA4).
- **D68. Panel lateral:** `GET /api/{marca}/pasos/{id}` da modelo, respaldo, tokens, costo, duración, error, un resumen de 280 letras de la salida y la entrada y salida completas. La temperatura es la que el agente tiene configurada ahora, porque el paso no la guarda.
- **D69. Repetición a 10x:** se elige una de las últimas 20 ejecuciones terminadas; cada paso aparece pensando a su hora de inicio y cambia a su estado final a su hora de término, 10 veces más rápido. Durante la repetición se ignoran los eventos en vivo; «Volver a en vivo» pide la foto actual.
- **D70. Rendimiento:** `dpr={[1, 1.5]}`; `frameloop="demand"` cuando nadie piensa ni hay repetición. Mientras se anima, `PerformanceMonitor` de Drei mide en ventanas de 5 s y, si baja de 20 cuadros por segundo, quita las sombras. La escena se carga con `dynamic(..., { ssr: false })`. Librerías: `three` 0.187, `@react-three/fiber` 9.8 y `@react-three/drei` 10.7.
- **D71. Menú:** «Agencia» va entre Semana y Publicar.

### D2a · Publicador (Paso 7, HU-24)

- **D72. D2 se parte en tres:** D2a (publicador del worker y los botones Reintentar y Pasar a paquete), D2b (pantalla Publicar con los paquetes manuales, HU-25) y D2c (métricas, Resultados e informe del Analista, HU-27). D1 (app de Meta y token) lo haces tú.
- **D73. Esquema:** `cuentas_sociales.id_cuenta` guarda el id de la cuenta de Instagram o de la página de Facebook a la que se publica (sin él, la pieza queda en error con ese motivo). `piezas` suma `enlace` (permalink), `error` (motivo legible), `etiqueta_ia`, `manual` (pasada a paquete) y `aviso_paquete_en`. `aprobaciones.accion` admite `reintentar`, `a_paquete` y `publicada_manual`. Si ya tienes tu base local, `npm run db:reset:local`.
- **D74. Publicador (`apps/worker/src/publicador.ts` y `meta.ts`):** toma de a una las piezas aprobadas con hora vencida, con `for update skip locked`, así dos publicadores a la vez nunca publican la misma (CA4). Instagram: crea el contenedor (`image_url`, o `video_url` con `REELS` o `STORIES`), espera a que esté `FINISHED` preguntando cada 10 s (hasta 5 minutos con video, 1 con imagen; CA2), publica y guarda `id_externo` y el permalink. Facebook: `/photos`, `/videos` o `/feed`. Graph API `v23.0` por defecto (`META_GRAPH_VERSION`).
- **D75. Errores (CA3):** si Meta falla, la pieza queda en `error` con el motivo (con «token vencido» delante si es el código 190) y llega un aviso a la campana que lleva a la pieza. En la pieza se ve el motivo y los botones **Reintentar** (vuelve a aprobada con hora ahora; CA5) y **Pasar a paquete** (queda aprobada con `manual = true` y sale en la pantalla Publicar de D2b). Las dos acciones quedan en el historial.
- **D76. Van como paquete y no por API:** TikTok, WhatsApp, Google Business y LinkedIn (como dice el plan); los carruseles, hasta que se arme el carrusel por API; y las piezas con `etiqueta_ia`, porque «Información de IA» todavía no se puede marcar por API (`META_ETIQUETA_IA=true` lo activa cuando Meta lo permita; se revisa en D3). A la hora de cada paquete llega un aviso «hora de publicar en …», una sola vez.
- **D77. Modo simulado:** con `PUBLICAR_REAL` distinto de `true` no se llama a Meta: la pieza pasa a publicada con `id_externo = simulado-…`. Así se prueba en local sin token.
- **D78. Dirección del archivo:** Meta descarga la imagen o el video desde una URL pública. Si `archivo_url` ya es `https://`, se usa tal cual; en local se arma la del emulador de Storage (que Meta no alcanza: en local solo sirve el modo simulado); en la nube, las URL firmadas llegan en el Paso 13. La prueba real (D4) necesita una URL pública.
- **D79. Cuándo corre:** `docker compose exec worker-markana node dist/lanzar.js publicar` lo corre a mano; el programa cada 5 minutos llega con `apps/programador`. La tarea `metricas` responde «se construye en D2c».

### D2b · Publicar (HU-25)

- **D80. Archivos en el panel:** en local (`ALMACENAMIENTO=emulador`) el panel lee el archivo del emulador y lo sirve él mismo, como dice el plan (2.3): el emulador no firma URLs. Cada marca lee solo su bucket: `BUCKET_MARKANA` y `BUCKET_CONSULTORA`, o `markana-local` y `consultora-local` en local. La ruta del archivo no puede salirse del bucket (`..`). En la nube la descarga responde 501 hasta que lleguen las URL firmadas (Paso 13).
- **D81. Qué es un paquete:** una pieza aprobada que el publicador no publica solo: su cuenta tiene `publica_auto = false`, no es Instagram ni Facebook, se pasó a paquete (`manual`) o es un carrusel. La misma condición (`lib/paquetes.ts`) cuenta los «Paquetes pendientes» de Inicio, que antes miraba solo `publica_auto` (D36). Las piezas con etiqueta de IA aparecen cuando el publicador las pasa a paquete a su hora (D76).
- **D82. Pantalla Publicar:** paquetes de hoy y los próximos 7 días (días completos de Lima) y, arriba, todos los vencidos sin publicar, con borde y la palabra «Vencido» en ámbar (D47). Cada paquete trae vista previa, Descargar, Copiar texto y «Ya lo publiqué» con el enlace opcional. `?pieza={id}` resalta el paquete al que lleva el aviso. El detalle de una pieza que va a mano enlaza a su paquete.
- **D83. API:** `GET /api/{marca}/paquetes?desde&hasta` (por defecto hoy y 7 días; como mucho 31; si no, 400 `RANGO_INVALIDO`); `GET /api/{marca}/paquetes/{id}/descarga` con `Content-Disposition: attachment` y el nombre `markana_AAAAMMDD_HHMM_red.ext` (hora de Lima), o `inline` con `?ver=1` para la vista previa; 404 si no es un paquete, ya se publicó o no tiene archivo. `POST /api/{marca}/piezas/{id}/publicada-manual` con `{ "enlace" }` opcional: si viene, tiene que ser `https://` con un dominio (si no, 400 `ENLACE_INVALIDO`). Pasa la pieza de aprobada (o error) a publicada, guarda `publicada_en` y el enlace, y deja `publicada_manual` en el historial.
- **D84. Formato de cada red:** la descarga entrega el archivo tal como está en el bucket. El Generador y el Montador (bloque E) lo crean ya en el formato de la red de la pieza (TikTok y WhatsApp 1080x1920, Google Business 1200x900), porque cada pieza es de una sola red; no se recorta al descargar. Copiar texto copia texto y hashtags juntos; en Google Business, sin hashtags.
- **D85. CA5 (celular):** Descargar es un enlace con `download` y el nombre del archivo, así el celular ofrece guardarlo en la galería o en Archivos. Las pruebas comprueban el nombre de la descarga a 390 px; guardarlo en la galería se revisa en un celular de verdad.

### D2c · Métricas y Resultados (Paso 7.3, HU-27)

- **D86. Tarea `metricas` (6:00):** crea una ejecución `metricas` y guarda en `metricas` una fila por pieza y día (la fecha de hoy en Lima) para cada pieza publicada en los últimos 30 días. Los números son los acumulados desde que salió, así que la fila más reciente es la que vale; si corre dos veces el mismo día, pisa la fila. Instagram: `reach`, `views` (solo cuenta como reproducciones en video), `saved`, `shares` y `comments`; en historias, `replies` cuenta como comentarios y no hay guardados. Facebook: `post_impressions_unique` (alcance), `post_clicks`, `post_video_views` en video, y compartidos y comentarios de la publicación. Mensajes por pieza no existe en la API: queda vacío. Si Meta falla con una pieza, sigue con las demás, la ejecución queda en error y llega un aviso (con «token vencido» si es el código 190).
- **D87. Publicadas a mano y simuladas:** las piezas publicadas a mano (con o sin enlace) se registran con una fila vacía, sin pisar números que alguien haya cargado. Las publicadas en modo simulado (D77) reciben métricas simuladas, estables y que crecen con los días, solo para probar Resultados y el Analista en local; en la nube no existen piezas simuladas.
- **D88. Resultados:** período de 7, 30 o 90 días que termina hoy (`?periodo=`), contra el período anterior del mismo largo. Cada pieza usa su última fila de métricas. Totales de piezas y de las 7 métricas con su variación en %; sin dato antes, «sin comparación». Gráficos: alcance total por red y alcance promedio por hora de publicación, por combinación y por tipo de contexto. Los dos últimos llegan con las columnas `combinacion` y `contexto` del Paso 9: mientras no existan, el gráfico lo dice. La tabla de piezas se ordena por cualquier métrica (sin dato, al final) y enlaza a la pieza y a su publicación. «Resultados» va en el menú entre Publicar y Registro. API: `GET /api/{marca}/resultados?desde&hasta` (o `?periodo=`; como mucho 366 días; si no, 400) y `GET /api/{marca}/reportes/ultimo` (404 `SIN_REPORTE` si todavía no hay).
- **D89. Gráficos:** barras horizontales de un solo tono, el verde oscuro `#12916B` (pasa el contraste 3:1 sobre blanco; el verde Markana no llega), con el número al final de cada barra. El detalle sale al pasar el mouse, al enfocar con el teclado o al tocar en el celular. La tabla de piezas sirve también como vista en tabla. En el celular la tabla se desliza hacia un lado.
- **D90. Reporte del Analista:** corre dentro del plan del lunes, antes que el Director, con una fila por pieza publicada en los últimos 7 días y sus últimas métricas (las manuales van marcadas «sin métricas»). Su respuesta se valida: como mucho 5 aprendizajes, 3 cambios y 3 mejores y peores, solo con piezas que de verdad analizó; con menos de 3 piezas la confianza queda en baja (CA4). El reporte limpio queda como salida de su paso y entra como `{{reporte_analista}}` (CA3). Sin piezas publicadas no se le llama. Si falla o no responde un JSON, el plan sigue con el reporte anterior (antes, un fallo del Analista tumbaba el plan).

### E1 · Paquete de marca y colores (Paso 8.1)

- **D91. `tokens.json` es la única fuente de colores y letras.** La copia vive en `packages/estilo/src/tokens.json` y no en `packages/estilo/tokens.json` como dice el prompt: así el compilador la lleva a `dist` junto al código que la importa. Una prueba falla si la copia deja de ser igual a `markana_marca/tokens.json`. `@agencia/estilo` exporta `TOKENS`, `COLOR` (los 7 colores por nombre), `LETRA` (Fredoka y DM Sans) y `FORMATOS` (tamaños por red). El panel recibe los colores como variables CSS `--t-*` que arma `app/layout.tsx` desde `COLOR`; `globals.css` y los componentes ya no escriben ningún hex. Las letras se cargan con `next/font`, que exige el nombre escrito: una prueba comprueba que son las de `LETRA`.
- **D92. Tintas del panel en vez de grises.** Los grises `#5C5C5C` y `#9A9A9A` no estaban en el libro y el libro dice «grises no». Se cambian por `TINTA.secundaria` (el negro de marca al 72 % sobre blanco, `#5B5B5B`, contraste 7:1) para textos secundarios y `TINTA.apagada` (al 45 %) para estados apagados como borrador o descartada. Solo se usan en el panel, nunca en piezas.
- **D93. Prueba de hex.** `packages/estilo/test/marca.test.ts` revisa el panel (`app`, `components`, `lib`), `apps/worker/src`, `apps/programador`, `packages/estilo/src` y `scripts`. Falla con cualquier hex escrito fuera de `marca.ts` y `tokens.json`, y si `marca.ts` tiene un hex que no sea de `tokens.json` o una de las dos señales de estado (ámbar y rojo, D47). Las carpetas de pruebas no se revisan: ahí aparece, por ejemplo, el color de la consultora, que es su propia marca y sale de su fila en `marcas`, nunca del código.
- **D94. `npm run referencias:subir`** (`scripts/subir-referencias.mjs`): crea el bucket si falta (`BUCKET` o `markana-local`), sube cada archivo de `markana_marca/logos`, `referencias` y `patrones` como `marca/<carpeta>/<archivo>` (si ya estaba lo reemplaza, así un logo corregido llega al bucket) y antes comprueba que estén los 24 archivos que nombra `referencias_marca.sql`. Después ejecuta ese SQL en la base markana solo si ya existe la tabla `referencias_marca` (la crea `005_medios.sql` en E2, corrección 4) y si todavía no tiene filas `libro_marca`, así se puede correr varias veces. Hasta E2 sube los archivos y avisa que hay que volver a correrlo. Es solo para el emulador local; en la nube los archivos se suben en el Paso 11.
- **D95. Simulador de imágenes y subtítulos.** Todavía no existen (llegan en E2 y E3). Toman sus colores, letras y tamaños de `COLOR`, `LETRA` y `FORMATOS` de `@agencia/estilo`; la prueba de hex ya revisa `apps/worker/src`, donde van a estar.

### E1b · Plantillas de texto sobre imagen (Paso 8)

- **D96. Cómo se arman:** las plantillas están en `apps/worker/src/plantillas/` y se arman con sharp. El texto se convierte en trazos con opentype.js, así la imagen sale igual en Windows, en Docker y en la nube, sin depender de las letras instaladas. Fredoka (SemiBold y Medium) y DM Sans (Regular y Medium) vienen de los paquetes `@fontsource/fredoka` y `@fontsource/dm-sans`, que son las letras de Google Fonts con su licencia SIL OFL. Van como dependencias de npm en vez de archivos sueltos en el repositorio. Cada plantilla entrega un JPEG (lo que pide Instagram) de calidad 90, sin submuestreo de color para que el texto quede nítido y sin metadatos: la ubicación de una foto subida nunca llega a la red. Los tamaños salen de `FORMATOS` de `tokens.json`: 1080x1350 para posts y 1080x1920 para historias. `npm run plantillas:muestras` deja una muestra de cada una en `.local/muestras/`.
- **D97. Reglas que la plantilla hace cumplir:**
  - **Títulos:** en Fredoka y mayúsculas, como mucho dos líneas. Si no entran, la letra baja hasta un mínimo; si aun así no entran, falla con `TEXTO_LARGO` y nunca corta el texto. La frase de `post_frase` puede usar hasta 4 líneas, porque es la pieza entera.
  - **Colores:** cada texto se valida contra los pares del libro: las «combinaciones_si» de `tokens.json`, más negro y blanco entre sí. El menta y el menta claro nunca van como texto.
  - **Caracteres:** un carácter que la letra no tiene, como un emoji, da `CARACTER_NO_SOPORTADO` en vez de salir como cuadrito.
  - **Logo:** siempre abajo a la derecha, en una caja fija de 260x180 px. En posts va a 64 px de los bordes; en historias, a 270 px de abajo para quedar fuera de la barra de respuesta de Instagram. Se encoge sin deformarse (el círculo queda en 180 px, por encima de su mínimo de 170). La versión depende del fondo: negro sobre verde, menta claro y blanco; blanco sobre negro; el círculo verde sobre una foto. Sobre blanco el libro también permite el menta; se usa el negro.
  - **Datos que no cumplen:** dan `DATOS_INVALIDOS`, con el campo y el problema en español.
- **D98. Qué lleva cada plantilla:**
  - `post_producto`: foto arriba (880 px) y franja negra con una etiqueta verde, el nombre en blanco y verde y una línea.
  - `post_frase`: el patrón verde, la frase en negro y el botón «Conversemos por WhatsApp».
  - `post_evento`: fondo negro, el título en blanco y verde, de 1 a 5 etiquetas en píldora (como mucho dos filas) y la foto, o la del carrito si la pieza no trae una.
  - `post_testimonio`: exige la foto, la frase y el nombre. El Montador la usará solo con una foto real subida (E2), porque los testimonios nunca se inventan. La muestra no trae un testimonio: dice dónde va la frase.
  - `historia_encuesta`: menta claro, la pregunta y un espacio blanco para el sticker de encuesta. La API no puede poner stickers, así que esa historia va como paquete: el sticker se pone a mano. Se conecta cuando el Montador use las plantillas.
  - `historia_reserva`: el patrón verde, «Reserva tu fecha», una línea opcional, el vaso (o la foto de la pieza) y el botón «Escríbenos».
- **D99. `historia_menu`:** toma la ficha `marca.productos` y la separa en «Para adultos» y «Para niños». Mientras los productos no tengan precio, no escribe ninguno y el botón dice «Cotiza tu evento por WhatsApp». Con precio lo muestra como `S/ 12` o `S/ 12.50`, y el botón dice «Reserva tu fecha por WhatsApp». Si la lista no entra en la historia, falla y no se sale del borde.

### E2a · Esquema de medios y generador simulado (Pasos 8.1 y 8.2)

- **D100. E2 se parte en cuatro:**
  - **E2a:** el esquema `005_medios.sql` y el generador del worker con el proveedor simulado.
  - **E2b:** los adaptadores de Vertex, FLUX, Kling y Runway, con respuestas grabadas.
  - **E2c:** Ajustes › Medios (HU-29) y Ajustes › Estilo (HU-30).
  - **E2d:** la Biblioteca (HU-20 a HU-22).

  En `reglas_estilo` van los valores de `CLAUDE.md` (2 emojis, 3 hashtags, 1 exclamación y las 7 frases prohibidas), no los del plan (3 y 5). Son los mismos que `REGLAS_INICIALES`, así que el panel y el worker revisan igual que antes.
- **D101. `referencias_marca`** suma `miniatura`, `nota` y `creada_en` para la Biblioteca. Archivar una referencia es `activa = false`: deja de ofrecerse a los agentes y no se borra el archivo. Se crea antes del `alter` de `piezas` (corrección 4). `npm run referencias:subir` ya registra las 24 referencias del libro.
- **D102. Proveedores e interruptor:**
  - **Simulado:** son dos filas más, `simulado_imagen` y `simulado_video`, sin costo. Así `medios_generados` siempre apunta a un proveedor.
  - **Secretos:** llevan el prefijo de la base (`markana-flux-key`, `consultora-flux-key`).
  - **`usar_proveedor`:** falla si la clave no existe o es de otro tipo, y quita el respaldo si quedaría igual al principal.
  - **Límite:** no puede ser negativo.
  - **Permisos:** van en `005_medios_permisos_<marca>.sql`, como en 004. El worker solo escribe `medios_generados`; el panel puede mover el interruptor y editar reglas y referencias.
- **D103. Medios de cada pieza:** el plan guarda las piezas con `modo_fuente` y las `referencias` que eligió el Director (solo las que son UUID). Después genera los medios de a una pieza.
  - **Qué genera según la combinación:** `texto_imagen` lleva una imagen. `texto_carrusel` lleva hasta 10; la pieza muestra la primera y todas quedan en `medios_generados`. `texto_video` y `solo_video` llevan un clip por escena, con los prompts del Director de arte y los segundos del Productor de video. Si las escenas suman más de 15 s, la última se acorta. Los clips se unen en un MP4 sin audio, que es provisorio: el montaje con voces, música y subtítulos llega en E3. `solo_texto` y `foto_tal_cual` no generan nada.
  - **Formato:** el que pidió el Director de arte; si no lo dio, 9:16 para historias, reels, videos y estados, y 4:5 para el resto.
  - **Referencias:** solo se usan las que existen y no están archivadas. Con `foto_subida`, la foto del dueño va primero y queda como `foto_base`.
  - **Etiqueta de IA:** lo generado la activa.
  - **Si falla:** la pieza queda con la columna `alerta` («No se pudo generar la imagen: …» o «Límite de gasto alcanzado») y llega un aviso, pero el plan no se cae. El panel muestra esa alerta en Semana y en el detalle, y «Aprobar todo» la salta.
  - **Interruptor apagado:** no se genera nada ni queda alerta; solo se entregan los prompts.
  - **Presupuesto:** antes de cada medio se suma lo gastado en el mes (hora de Lima) para ese tipo y se agrega lo estimado: el costo por imagen o por segundo de `proveedores_medios`. Si pasa el límite, no se genera y llega el aviso `limite_gasto`, que lleva a Ajustes. Vertex y Runway todavía no tienen precio cargado, así que se estiman en 0: hay que cargar `costo_unidad_usd` al configurarlos (13.7).
  - **Reintentos:** dos con el principal y, si los dos fallan, dos con el respaldo. Cada intento queda en `medios_generados` como `ok` o `error`.
- **D104. Bucket del worker** (`apps/worker/src/almacen.ts`): en local habla con el emulador (`STORAGE_EMULATOR_HOST`) y usa el bucket `BUCKET`, o `<marca>-local`. Lo generado va en `medios/AAAA/MM/<pieza>/<medio>.<ext>`. En la nube responde «se conecta en el Paso 11», igual que el panel (D80).
- **D105. El simulado nunca corre en la nube:** el worker se detiene con error si `MEDIOS_MODO=simulado` y además existe `K_SERVICE` (como dice el plan) o `CLOUD_RUN_JOB`. Se agrega `CLOUD_RUN_JOB` porque el worker corre como Cloud Run Job, que define esa variable y no `K_SERVICE`. La guardia corre en `index.ts` y en el servidor local. La imagen del worker instala FFmpeg y espeak-ng; no se pudo construir aquí y queda en tu lista.
- **D106. Inicio:** el límite de medios que muestra es la suma de los límites por tipo (imagen y video), porque `medios_config` tiene una fila por tipo.

### E2b · Adaptadores reales (Paso 8.2)

- **D107. Sin SDK y sin cuentas:** los seis adaptadores (`vertex_imagen`, `vertex_veo`, `flux`, `kling_imagen`, `kling_video` y `runway`) hablan con la API REST de cada proveedor con `fetch`, sin el SDK de Google ni otros paquetes. Así no se suman dependencias y todos se prueban igual.
  - **Respuestas grabadas:** están en `apps/worker/test/grabaciones/`. Cada archivo dice de dónde sale: se armaron con el formato de la documentación pública de cada servicio, porque todavía no hay cuentas. Nadie las comparó con una llamada real, así que la primera llamada de 13.7 o 13.8 puede pedir un ajuste chico en un adaptador.
  - **Vertex:** pide el token de su cuenta de servicio al servidor de metadatos de Cloud Run y lo reutiliza hasta un minuto antes de que venza. No usa API key. La región sale de `VERTEX_REGION` (por defecto `us-central1`, porque Imagen y Veo no suelen estar en `southamerica-west1`). El proyecto sale de `GOOGLE_CLOUD_PROJECT` o, si falta, del servidor de metadatos.
  - **Claves de FLUX, FAL y Runway:** se leen de una variable con el nombre del secreto en mayúsculas: `markana-flux-key` → `MARKANA_FLUX_KEY`. En Cloud Run se montan con `--update-secrets=MARKANA_FLUX_KEY=markana-flux-key:latest` (13.8). Cada marca lee solo las suyas.
- **D108. Qué se manda a cada uno:**
  - **Referencia:** va como PNG de 1536 px como mucho. Imagen la usa solo con un modelo «capability» (referencia de producto); FLUX, solo con Kontext; Kling, en imagen y video; Veo y Runway animan esa imagen. Runway siempre necesita una imagen: sin referencia falla y se pasa al respaldo.
  - **Formato:** se pide la proporción más cercana que acepta cada uno (el 4:5 va como 3:4 en Imagen y Kling Image, como 9:16 en Veo, como 1:1 en Kling video y como 832:1104 en Runway). Después se recorta.
  - **Prompt negativo de la marca:** Veo y Kling video lo aceptan, así que reciben la lista de `CLAUDE.md` («Imagen»): texto, logo, caras, noche, flash, sepia, vintage, marrones y fondos desordenados. Veo 3 va sin audio: la voz y la música llegan en E3.
- **D109. Lo que sale es igual al simulado:** cada imagen se recorta al tamaño exacto del formato (1080x1350, 1080x1920 o 1080x1080) y se guarda en JPEG sin metadatos. Cada video se recorta con FFmpeg al formato, a 30 cuadros por segundo, sin audio y con los segundos pedidos.
- **D110. Segundos cobrados y presupuesto:**
  - **Clips por proveedor:** Kling y Runway hacen clips de 5 o 10 s. Veo 3 los hace de 4, 6 u 8 s y Veo 2, de 5 a 8 s. Se pide el menor que alcance y luego se recorta. Una escena más larga que el máximo del proveedor sale más corta.
  - **Presupuesto:** se estima con los segundos que se cobran, no con los pedidos. Por ejemplo, 6 s de Kling cuestan 10 s.
  - **`costo_usd`:** también guarda los segundos cobrados.
  - **Orden:** el generador crea el adaptador antes de estimar, para conocer esos segundos.
- **D111. Esperas y errores:**
  - **Consulta de estado:** los videos se consultan cada 10 s (8.2), hasta 10 minutos. Las imágenes, cada 2 s, hasta 2 minutos.
  - **Tiempo máximo:** cada pedido tiene 60 s; cada descarga, 3 minutos. Los resultados solo se bajan por https y con un tamaño máximo (30 MB por imagen y 200 MB por video). La descarga va sin la clave.
  - **Dónde viaja la clave:** solo a los servidores del proveedor (`*.bfl.ai`, `*.fal.run`). Si el proveedor devuelve otra dirección para consultar, no se sigue.
  - **Mensajes:** los errores salen en español. Explican 401 y 403 (clave), 402 (saldo), 429 (demasiados pedidos) y los filtros de seguridad. Si el proveedor repite la clave, el mensaje la cambia por `***`.
  - **Falta de configuración:** sin clave o con el modelo de ejemplo (`MODELO_FLUX`, …), el adaptador no se crea. El generador pasa directo al respaldo, sin gastar intentos ni dejar filas en `medios_generados`. Antes decía «todavía no está conectado».
- **D112. Arreglo aparte:** el `typecheck` del panel fallaba en `test/db/d2b.test.ts` (desde D2b) por el tipo de `params`. Se corrigió el ayudante de la prueba; no cambia nada del panel.
- **D113. `.env.example`** suma `VERTEX_REGION`, `GOOGLE_CLOUD_PROJECT`, `MARKANA_FLUX_KEY`, `MARKANA_FAL_KEY` y `MARKANA_RUNWAY_KEY`, sin valores. En local no se usan: `MEDIOS_MODO=simulado` sigue mandando.

### E2c · Ajustes › Medios y Ajustes › Estilo (HU-29 y HU-30)

- **D114. Ajustes › Medios** (`lib/medios.ts`, `components/ajustes/medios.tsx`):
  - **Tarjetas:** hay una por fila de `medios_config`. Hoy son imagen y video. Voz y música aparecen solas cuando E3 agregue sus filas con `006_audio.sql`.
  - **Contenido de cada tarjeta:** proveedor, interruptor, límite mensual, gasto del mes con su barra y costo por unidad, como pide la historia. Se suma el selector de respaldo, que ya existe en la tabla.
  - **Proveedores que se ofrecen:** el simulado no aparece en la lista. Solo corre en local con `MEDIOS_MODO=simulado`, y la pantalla lo dice.
  - **Proveedor sin configurar:** si todavía tiene el modelo de ejemplo o no tiene costo, la tarjeta dice «Antes de encenderlo: falta…». No se bloquea: si se enciende así, el worker deja la alerta en la pieza (D111).
  - **Barra de gasto:** usa el verde de la marca. Desde el 80 % pasa a ámbar con «Cerca del límite» y desde el 100 % a rojo con «Límite alcanzado». El color nunca va solo (D47).
  - **Límite:** va de US$0 a US$1,000. Un número negativo responde 400 (CA4).
- **D115. `PATCH /api/{marca}/medios/{tipo}`** acepta `{ proveedor, respaldo, activo, limite_usd }`, en una transacción.
  - **Cambio de proveedor:** usa `usar_proveedor`, como pide la historia. Se le pasa el estado actual del interruptor, porque la función, por defecto, lo encendería. Si el respaldo queda igual al principal, se quita.
  - **Errores:** `PROVEEDOR_INVALIDO` (de otro tipo, inactivo o el simulado), `RESPALDO_IGUAL`, `TIPO_NO_EXISTE` (404) y `DATOS_INVALIDOS`. Responden con el formato común.
  - **Marcas separadas:** cada marca cambia solo su base.
- **D116. HU-29 CA3, video apagado:**
  - **Director:** el skill recibe el marcador nuevo `{{medios}}` («imagen: encendida · video: apagado (no propongas texto_video ni solo_video)») y una línea en «Cómo trabajas».
  - **Respaldo en el código:** si igual llega una pieza de video con el video apagado, el plan la descarta con el motivo «el video está apagado en Ajustes › Medios» y avisa, como con una red inactiva.
  - **Imagen apagada:** el Director propone `foto_tal_cual`. El código no la cambia: sigue guardando los prompts (D103).
  - **Qué cuenta como encendido:** el interruptor de `medios_config`. En modo simulado todo cuenta como encendido, para probar en local.
  - **Skill del Director:** cambió `skills/director/SKILL.md`, no `docs/skills_agentes.md`. Se carga con `npm run skills:cargar`.
- **D117. Ajustes › Estilo** (`lib/estilo.ts`, `components/ajustes/estilo.tsx`):
  - **Guardar:** `PUT /api/{marca}/estilo` reemplaza todas las reglas de una vez, en una transacción.
  - **Rangos:** emojis de 0 a 5, hashtags de 0 a 10 y exclamaciones de 0 a 3, en enteros. Cada frase tiene de 2 a 80 caracteres, y hay como máximo 100 frases.
  - **Frases repetidas:** se quitan sin mirar mayúsculas ni tildes («Sumérgete» y «sumergete» cuentan como una).
  - **Probar:** `POST /api/{marca}/estilo/probar` responde `{ ok, problemas }` con los mismos mensajes de `packages/estilo`. Acepta `reglas` opcionales, para probar antes de guardar.
  - **Pantalla:** revisa en vivo, en el navegador, con la misma función y los valores todavía sin guardar, y avisa cuando son esos.
  - **Reglas inactivas:** `reglasDesdeFilas` ignora las filas con `activa = false`, igual en el worker y en el panel.
- **D118. HU-30 CA3, aprobar revisa el estilo:** aprobar una pieza suelta ahora revisa su texto con las reglas vigentes. Antes solo lo hacían «Aprobar todo» y la edición. Si las reglas cambiaron y el texto ya no cumple, responde 400 `ESTILO` con «Antes de aprobar, corrige el texto: …».

### E2d · Biblioteca (HU-20, HU-21 y HU-22)

- **D119. La «URL firmada» en local:** el emulador de GCS no firma URLs (plan, 2.3). Por eso, en local, la URL de subida es una ruta del panel: `PUT /api/{marca}/biblioteca/subidas/{id}/archivo?tipo=&tamano=&expira=&firma=`.
  - **Firma:** es un HMAC-SHA256 de la marca, el id, el tipo, el tamaño y el vencimiento. La clave sale de `DB_PASS_PANEL_<MARCA>`, así que cada marca firma con la suya (una URL de Markana no sirve en la consultora) y no hace falta otra variable.
  - **Qué acepta:** vence a los 10 minutos y solo acepta `PUT` (no hay `GET`: no sirve para leer, CA5). El tipo debe ser el declarado, y un byte más que el tamaño declarado corta la subida (413).
  - **Dónde queda:** en `subidas/pendientes/{id}` hasta que se confirma. Al confirmar se borra.
  - **Tamaño:** el proxy de Next corta los cuerpos en 10 MB, así que `experimental.proxyClientMaxBodySize` sube a 21 MB.
  - **En la nube (Paso 13):** `POST /subidas` devolverá una URL firmada V4 de GCS, con la misma respuesta `{ subida_id, url, expira }`. La pantalla no cambia.
- **D120. Todo se guarda como JPG, no solo el HEIC:** al confirmar, la foto se pasa a JPG, cualquiera sea su formato. Así cada foto subida es igual para el worker y para las redes.
  - **Formato real:** se mira por los primeros bytes, no por el nombre. Un PDF con nombre `.jpg` se rechaza.
  - **Cambios a la foto:** se gira según la cámara y se le quitan los metadatos (la ubicación GPS y los datos del teléfono no quedan en el bucket). Se pone fondo blanco donde había transparencia, y el lado largo queda en 4096 px como mucho.
  - **Archivos:** quedan en `subidas/AAAA/MM/{id}.jpg` y la miniatura de 400 px en `subidas/AAAA/MM/{id}_400.jpg`, con el mes en hora de Lima. La fila de `referencias_marca` usa el mismo id que la subida.
  - **Fotos chicas:** con menos de 1080 px en el lado corto, la respuesta y la pantalla avisan «puede verse pixelada», pero la foto se guarda.
  - **HEIC:** sharp trae libvips sin el decodificador de HEVC (solo AVIF). El HEIC lo abre `heic-decode` (licencia ISC), que usa `libheif-js` (LGPL-3.0, en WASM y sin modificar), y luego sharp lo pasa a JPG. Los dos paquetes, más sharp, van fuera del bundle de Next (`serverExternalPackages`) y entran en la imagen standalone.
  - **Tipo sin informar:** a veces el celular manda el HEIC sin tipo. En ese caso vale la extensión (`.heic` o `.heif`).
- **D121. Biblioteca** (`lib/biblioteca.ts`, `app/[marca]/(activa)/biblioteca`):
  - **Pestañas:** Libro de marca y Mis fotos salen de `referencias_marca` (`origen`). Generado sale de `medios_generados` que terminaron bien y tienen archivo.
  - **Filtros:** tipo y mes (en hora de Lima). Van de a 40, la más nueva primero; el libro de marca va por categoría y nombre. Los filtros de voz y música ya están, pero vacíos hasta E3.
  - **Miniaturas:** las fotos subidas usan la suya. El libro de marca y las imágenes generadas no tienen, así que el panel la hace al vuelo en WEBP (conserva la transparencia de los logos) con `cache-control` privado de 5 minutos. Los videos se muestran con su reproductor.
  - **Elemento abierto:** vista grande o reproductor, origen, fecha, nota, y para lo generado, proveedor, costo, duración y prompt. También las piezas que lo usan: como `foto_base`, en `referencias` o, si es generado, la suya.
  - **Archivar:** es `activa = false`. Solo aplica a referencias; lo generado responde 400 `NO_ARCHIVABLE`. Lo archivado sigue a la vista con la marca «Archivada» y se puede desarchivar. El worker solo manda a los agentes las activas (CA2).
  - **Índices nuevos en `005_medios.sql`:** `(origen, creada_en desc)`, `(estado, creado_en desc)` y `piezas (foto_base)`. Con 500 fotos, la primera página carga muy por debajo de 1.5 s (CA3).
- **D122. HU-21, la tarea `pieza_foto` del worker** (`apps/worker/src/pieza-foto.ts`):
  - **Cómo se lanza:** el panel la lanza con `REFERENCIA_ID`, `PROGRAMADA_PARA` y `RED` (vacía = que decida la agencia). Se registra como ejecución `pieza_foto` («Pieza con tu foto» en Registro). Al terminar avisa con el tipo nuevo `pieza_lista`, que enlaza a la pieza; si falla, avisa con `error`, que enlaza al Registro.
  - **Red:** se ofrecen solo las redes con cuenta activa que publican una imagen. El Estratega elige si el dueño no eligió y hay más de una red posible. Si no responde o propone una red sin cuenta, queda Instagram (o la primera que haya).
  - **Formato:** la foto se recorta centrada al de la red, sin el generador de imágenes. Instagram y Facebook van en 1080x1350, LinkedIn en 1200x1200, Google en 1080x1080 y el estado de WhatsApp en 1080x1920.
  - **Texto:** lo escribe el Copywriter con la nota del dueño. Pasa por la misma corrección de estilo que el plan; si igual no cumple, la pieza queda con la alerta «Revisa el texto: …».
  - **La pieza:** queda en borrador, con `modo_fuente = 'foto_tal_cual'`, `foto_base` y `referencias` con la foto, `etiqueta_ia = false` y sin filas en `medios_generados` (CA2). `piezas` no tiene columna `combinacion`: el formato `imagen` o `post` ya es texto con imagen.
  - **Desde la Biblioteca:** «Usar en una pieza nueva» lanza la misma tarea con una foto subida o una imagen del libro de marca. Con lo generado no aparece, porque ya está en su pieza.
  - **Fecha:** el formulario propone mañana a las 8:00, en hora de Lima (UTC-5). Una fecha pasada responde 400 `FECHA_PASADA`.
- **D123. Panel:** el menú suma Biblioteca (entre Agencia y Publicar). Registro suma el tipo «Pieza con tu foto» y los avisos, `pieza_lista`. `005_medios.sql` suma `pieza_foto` y `pieza_lista` a sus restricciones, por eso hace falta `npm run db:reset:local`.
- **D124. Pruebas:**
  - **Foto HEIC de prueba:** `apps/panel/test/fixtures/foto.heic`, de 5 KB, es un dibujo hecho con pillow-heif (sin personas ni marcas).
  - **Storage de mentira:** guarda en memoria y lo comparten las pruebas de base y las de pantalla (`test/almacen-falso.ts`). Reemplaza al de D2b, que solo servía una imagen.

### Meta · IDs de las cuentas en el entorno

- **D125. Los IDs de Meta se leen del `.env` de la marca:** a pedido del dueño, el worker lee `IG_USER_ID` (la cuenta profesional de Instagram) y `FB_PAGE_ID` (la página de Facebook) de su entorno, `.env.markana` en local y variables del trabajo en Cloud Run. Así están junto a los tokens, en un solo lugar.
  - **Prioridad:** el valor del entorno manda sobre `cuentas_sociales.id_cuenta` (D73). La columna queda como respaldo y la consultora sigue igual. Igual hace falta la fila de cada red en `cuentas_sociales`, activa: dice a qué red va cada pieza.
  - **Validación:** cada ID son solo dígitos. Si se copió mal (por ejemplo, el @ de la cuenta), el publicador no arranca y dice cuál variable revisar. Sin ningún ID, la pieza queda en error con «… (IG_USER_ID en el .env de la marca)».
  - **Token:** con Instagram conectado a la página, el token de la página sirve para las dos redes. Va el mismo valor en `IG_TOKEN` y `FB_PAGE_TOKEN`.
  - **Fuera de Git:** los IDs no son secretos, pero van solo en el `.env` de la marca, como pidió el dueño. `.env.example` los nombra sin valores.


### E3a · Voces, música y montaje (Pasos 8.3 a 8.6)

- **D126. E3 en dos partes:** E3a es todo lo del worker (esquema, voces, música, lista de edición y render). E3b es el panel: reproductor con subtítulos (HU-23), Ajustes › Voces (HU-31) y los botones Otra voz, Otra música y Volver a montar.
- **D127. `006_audio.sql`:**
  - **Proveedores nuevos:** `google_tts_gemini` (principal de voz), `google_tts_chirp3` (su respaldo), `elevenlabs` (secreto `markana-elevenlabs-key`), `vertex_lyria` (música) y los simulados `simulado_voz` y `simulado_musica`. Como en E2b, el modelo es un marcador `MODELO_*` hasta que haya cuentas (13.7): con el marcador el adaptador no se llama.
  - **Costo:** la voz se cobra por carácter y la música por pista de 30 s (una alcanza para un video de 15 s). `medios_config` suma las filas `voz` y `musica`, apagadas y con US$5 de límite cada una. Inicio suma los 4 límites (D106).
  - **Catálogo `voces`:** `narradora`, `barista` y `cliente` (una mamá o un papá que celebra), en `es-US` (corrección 8) y con Gemini-TTS. Los nombres de voz son `VOZ_1` a `VOZ_3` hasta escucharlas en 11.3. `usar_voz(clave, proveedor, voz_id)` cambia el proveedor y la voz de una clave; lo usará el panel en E3b.
  - **`medios_generados.rol`:** `imagen`, `clip`, `voz` o `musica`, para que la Biblioteca y el reproductor separen las pistas.
  - **`montajes`:** una fila por render, con la lista de edición, el MP4 final, los subtítulos WebVTT, la duración, el volumen medido (LUFS), el estado y una alerta. El reproductor de E3b lee la última.
  - **Frase de muestra de las voces:** el plan decía «te esperamos hoy… hasta las once», que las reglas de marca prohíben. Queda «Hola, somos Markana. Llevamos el café a tu evento. Escríbenos por WhatsApp y reserva tu fecha.»
  - **Simulado:** las voces salen de espeak-ng (`es-419`) con un tono distinto por clave, así un diálogo se distingue. La música es un acorde suave hecho con FFmpeg. Ninguno cuesta.
- **D128. Una pista de voz por línea:** Gemini-TTS puede hacer un diálogo de dos voces en una llamada, pero entonces no se sabe cuándo empieza cada línea. Con una llamada por línea, el worker mide cada pista y los subtítulos caen justo. La instrucción de estilo de la línea se suma a la de la voz del catálogo. La voz usa primero el proveedor que le asignó el catálogo (HU-31 CA2) y después el principal y el respaldo de `medios_config`, con dos intentos cada uno y el mismo control de presupuesto que las imágenes.
- **D129. La lista de edición la arma el worker, no el modelo:** el skill del Editor de video pide un JSON con los cortes, pero los cortes dependen de las duraciones reales de los clips y de las voces, que solo se conocen después de generarlos. El worker aplica las reglas del skill en código (`apps/worker/src/editor/edl.ts`) y guarda el resultado en `montajes.edl`, con el mismo formato:
  - las voces van una detrás de otra desde 0,5 s, con 0,3 s entre líneas, y nunca se aceleran;
  - con voz, las escenas duran lo que la voz más 0,5 s; sin voz, lo que suman los clips;
  - si sobra, se recorta la escena más larga; si falta, se alarga la última con su último cuadro;
  - del guion se usan las líneas del Productor de audio (o, si no hay, la locución del Productor de video), el prompt de música, la mezcla y el texto del cierre.
- **D130. Subtítulos en DM Sans:** el plan los ponía en Fredoka, pero en CLAUDE.md Fredoka es solo para títulos. Van en DM Sans Medium, verde Markana sobre una caja negra (par aprobado del libro), abajo al centro y por encima de la barra de Instagram. Como mucho 2 líneas de 32 caracteres; cada bloque dura según cuántas letras tiene. Se queman en el video (mucha gente ve sin sonido) y se guardan en WebVTT para el reproductor del panel. Sin voz, los subtítulos salen del texto en pantalla de cada escena.
- **D131. Duración y cierre:** el video dura de 10 a 15 s (CLAUDE.md; el skill decía hasta 30 y la prueba del plan, 20). Eso incluye el cierre de 1,5 s, así que las escenas van de 8,5 a 13,5 s. Si la locución no cabe, la línea que sobra queda fuera y la pieza lleva la alerta «Acorta el guion». El skill pedía en el cierre «el logo y la ubicación u horario», pero Markana no tiene local ni horario. El cierre es el logo círculo sobre blanco y el CTA en Fredoka mayúscula verde oscuro. El CTA es uno de los tres de la marca; si el guion trae otro texto, va «Escríbenos por WhatsApp». Si el logo no está en el bucket, el cierre sale solo con el CTA y avisa: el logo nunca se dibuja.
- **D132. Mezcla y volumen:**
  - **Música:** va en bucle hasta el final, con fundidos. Baja sola cuando alguien habla (compresor con la voz como guía), según la mezcla del Productor de audio (por defecto, −10 dB sola y −18 dB bajo la voz).
  - **Volumen:** se normaliza en dos pasadas a −14 LUFS con picos de −1,5 dB, y se vuelve a medir en el MP4 final. La medida queda en `montajes.lufs` (HU-23 CA2 pide −14 ±1).
  - **Salida:** H.264 a 30 cuadros por segundo y AAC a 160 kbps.
  - **Si una voz o la música fallan** (o llegan al límite de gasto), el video sale igual sin esa pista y con la alerta («Sin locución: …»). Si el render falla, la pieza queda con la alerta y la fila de `montajes` en `error`. Los clips quedan pagados en `medios_generados`, y en E3b se pueden volver a montar sin generarlos otra vez.
- **D133. Pruebas:**
  - **Adaptadores:** Gemini-TTS, Chirp 3, ElevenLabs y Lyria se prueban con respuestas grabadas en `apps/worker/test/grabaciones/`, como en E2b. Se confirman con la primera llamada real (11.3 y 13.7).
  - **Pruebas con base:** las de `montaje.test.ts` miden la duración y los LUFS del MP4 final con FFmpeg. También prueban que la voz del barista con ElevenLabs va por ElevenLabs, el respaldo de Chirp 3, el límite de voz y una locución que no cabe.

### E3b · Reproductor, voces y rehacer partes del video (HU-23 y HU-31)

- **D134. `007_montaje.sql`:** `006` ya está en `main`, así que los cambios van en un script nuevo, que corre después:
  - `montajes.origen`: `plan`, `otra_voz`, `otra_musica` o `volver_a_montar`. El reproductor dice de dónde salió cada versión.
  - `ejecuciones.tipo` suma `montaje`: cada «Otra voz» queda en el historial como cualquier tarea del worker.
  - `medios_generados.pieza_id` puede quedar vacío, pero solo en una voz: así se guardan las muestras de Ajustes › Voces, que no son de ninguna pieza y sí cuentan en el gasto del mes.
  - `voces` suma `muestra_firma`, `muestra_archivo`, `muestra_estado`, `muestra_error` y `muestra_pedida_en` (D136). El worker solo puede cambiar el archivo, el estado y el error de la muestra; el panel ya podía cambiar `voces` desde 006.
- **D135. Otra voz, Otra música y Volver a montar:** el panel lanza la tarea del worker `montaje` con `PIEZA_ID` y `PARTE` (`voz`, `musica` o `montaje`).
  - **Nada se paga dos veces:** los clips salen del último montaje (D132), y lo que no se rehace también. Otra voz conserva la música, Otra música conserva las voces, y Volver a montar usa todo igual (sirve después de un render que falló).
  - **Otra voz:** cada línea pasa a la siguiente voz del catálogo, en orden, desde la que usó la última vez (narradora → barista → cliente → narradora). Para eso la lista de edición ahora guarda en cada pista de voz su texto, su duración y la clave de la voz. Si la voz está apagada en Ajustes › Medios, la tarea falla y lo dice.
  - **Reglas:** solo en una pieza en `borrador` que ya tiene un montaje, y uno a la vez (un montaje `renderizando` de menos de 10 minutos cuenta como en curso). Al terminar llega el aviso «el video de «…» está listo con otra voz» a la campana, con enlace a la pieza. El panel pregunta cada 4 s y cambia el video solo.
- **D136. Muestras de voz (HU-31 CA1):** el botón Escuchar muestra lanza la tarea del worker `muestra_voz` con `CLAVE`.
  - **Frase:** la de D127, no la del plan.
  - **Caché:** la clave es una firma del proveedor, la voz, el idioma y el estilo. El archivo va a `muestras/voces/<clave>-<firma>.wav` (o `.mp3`). Mientras no cambie nada de eso, la muestra suena al instante sin volver a pagarla. Al guardar otra voz, la firma cambia y la próxima vez se genera otra.
  - **Gasto:** la muestra pasa por el mismo presupuesto que las voces de los videos y queda en `medios_generados` sin pieza. Si la voz está apagada en Ajustes › Medios, el panel lo dice y no gasta nada.
  - **Tiempo:** el panel pregunta cada segundo. En local tarda 1 a 2 s (CA1 pide menos de 5). En la nube, un trabajo de Cloud Run tarda más en arrancar; se mide en el Paso 13. Si pasan 2 minutos sin respuesta, la muestra queda en error y se puede volver a pedir.
  - **Historial:** la muestra no queda en `ejecuciones`, porque es una prueba de Ajustes y no trabajo de la agencia.
- **D137. URLs firmadas de 15 minutos (HU-23 CA4):** el video, los subtítulos, las imágenes de la pieza y las muestras se leen con una URL que vence a los 15 minutos.
  - **En local** es una ruta del panel, `/api/{marca}/archivos`, con una firma HMAC hecha con la clave de base del panel de esa marca. Una URL de Markana no abre nada de la consultora, y una alterada o vencida da 403.
  - **En la nube** serán URLs firmadas V4 de Cloud Storage (Paso 13).
  - **Refresco:** el panel pide otras un minuto antes de que venzan.
  - **Pendiente:** la ruta local no atiende pedidos por partes (Range): el video se baja entero. Basta para 15 s.
- **Otras notas de E3b:**
  - **Etiqueta de IA:** queda fija en «sí» si la imagen o el video los hizo la IA (`libro_marca` o `foto_subida`). Con `foto_tal_cual` decides tú.
  - **Biblioteca:** ahora muestra y reproduce las voces y la música generadas. Los montajes finales no se listan ahí: se ven en la pieza.
  - **Detalle de pieza:** el bloque «Guion» con el JSON sigue debajo, para revisar todo. La sección nueva se llama «Voces y música».
  - **Números:** la duración y los LUFS van con punto decimal, como se usa en Perú (`es-PE`).
  - **Pruebas:** 168 de unidad, 230 de base y 110 de Playwright (a 1440 y 390 px), todas en verde, y 0 vulnerabilidades. La prueba de `skills:cargar` reinicia la base entera y, con 7 scripts, pasaba de los 5 s por defecto: ahora tiene 30 s.

### Cambios del dueño

- **D138. La cuenta de Instagram es `@markana_cafe` (por ahora).** El dueño lo confirmó el 15 de diciembre; reemplaza a D02.
  - **Dónde cambió:** `CLAUDE.md`, `markana_marca/tokens.json` y su copia en `packages/estilo/src/tokens.json`, y los datos de prueba.
  - **Base:** `003` ya está en `main`, así que el cambio va en `008_cuenta_instagram_markana.sql`, como en D134. Cambia `marca.reglas.redes.instagram` y la fila de Instagram de `cuentas_sociales` que tenga la cuenta vieja. Una prueba compara la base con `tokens.json`.
  - **Sin cambio:** el hashtag `#MarkanaCafe` y la web `markanacafe.pe` siguen igual.
- **D139. Elegir las redes del plan semanal, con sugerencia (E3c).** El dueño pidió elegir para qué redes se hace el plan y que el sistema sugiera dónde.
  - **En el panel:** al pulsar Generar plan ahora, la confirmación muestra una casilla por red activa. Las sugeridas vienen marcadas y con la etiqueta «Sugerida». Cada red dice su motivo en una línea, y las que se publican a mano lo indican. Sin ninguna marcada no se puede generar.
  - **La sugerencia** son reglas fijas, sin IA y sin costo. Está en la base (`redes_sugeridas()`, en `009_redes_plan.sql`), así el panel y el worker usan las mismas reglas. En orden:
    1. **LinkedIn va a mano:** se sugiere cada 2 semanas. Cuenta la última pieza aprobada o publicada.
    2. **Sin métricas** en las últimas 4 semanas: Instagram y Facebook.
    3. **10 días o más sin publicar:** se sugiere y dice cuántos días.
    4. **Por rendimiento:** no se sugiere si su alcance promedio por pieza es menos del 30 % del de la mejor red. Si no tiene métricas propias, sí se sugiere.
  - **Fechas de empresa:** cuando exista el calendario de fechas (HU-17), una fecha de empresa también sugerirá LinkedIn. Esa tabla todavía no existe.
  - **API:** `POST /api/{marca}/ejecuciones` acepta `redes` (una lista). Sin ella, el plan usa las sugeridas. Errores: `SIN_REDES` (lista vacía), `RED_NO_ACTIVA` (red sin cuenta activa) y `REDES_INVALIDAS` (no es una lista). En ninguno de esos casos se crea la ejecución.
  - **Registro:** `ejecuciones.redes` guarda las redes de cada plan. El Registro las muestra al abrir la ejecución («Redes: Instagram, LinkedIn»).
  - **En el worker:**
    - El plan solo usa las redes de su ejecución. `{{redes_activas}}` del Director lista solo esas.
    - El pedido al Director nombra cada red con su motivo y si fue sugerida o elegida por el dueño.
    - Una pieza de otra red se descarta con «no está entre las elegidas para este plan».
    - Si ninguna red elegida tiene cuenta activa, el plan falla antes de gastar en modelos.
  - **Plan automático del lunes:** como no hay nadie para elegir, usa las redes sugeridas, o todas las activas si no hay ninguna sugerida. Lo mismo pasa con una ejecución del panel que llegue sin redes.
  - **De paso:** el filtro de tipos del Registro no tenía «Montaje de video» (E3b). Ya lo tiene.
  - **Pruebas:** 168 de unidad, 242 de base y 112 de Playwright (1440 y 390 px) en verde, y 0 vulnerabilidades. Una vez falló la prueba del canal en vivo de C3 (una conexión por marca) con la suite completa. Sola pasó 3 de 3 veces: depende del tiempo cuando la máquina está cargada. No la toca E3c.

### E4 · Cierre de la Fase E

- **D140. Verificar el «Listo cuando» de la Fase E.** El plan de ejecución no tenía un bloque E4: la Fase E termina con E3. Lo que faltaba era comprobar su «Listo cuando» con el worker de verdad, y eso es E4.
  - **El «Listo cuando» corregido:** «en local, un plan crea piezas con imagen, video, voces y música simulados, y un reel de 10 a 15 s se arma en menos de 5 minutos». Decía 20 s; la regla de marca es de 10 a 15 (D131).
  - **Por qué hace falta tu computadora:** el plan real necesita la clave de OpenCode y el worker en Docker. Aquí la red no llega a los paquetes de Debian para construirlo. En la nube se comprobó lo mismo con respuestas de modelo grabadas: es la prueba «el reel sale…» de `montaje.test.ts`.
  - **`npm run verificar:fase-e`** (`scripts/verificar-fase-e.mjs`) lee la última ejecución `plan_semanal`, o la que le pases por id, y marca cada punto con ✓ o ✗:
    - el plan terminó bien y creó piezas, todas con imagen o video;
    - hay imagen, clip de video, voces y música generados, y ningún medio falló;
    - cada reel quedó montado, dura de 10 a 15 s, suena a −14 ±1 LUFS y tiene subtítulos;
    - cada reel se armó en menos de 5 minutos, contados desde su primer medio hasta el fin del montaje.
  - **Qué más dice:** los proveedores usados, para que se vea si fue simulado, y las alertas de cada reel. Termina con código 1 si algo no cumple.
  - **Cómo lee la base:** corre `psql` dentro del contenedor `db`, como `db:reset:local`. Solo lee y no necesita claves.
  - **`010_montaje_tiempo.sql`:** suma `montajes.terminado_en`, que el worker llena al terminar bien o mal. Antes solo se sabía cuándo empezaba un montaje.
  - **Pruebas:** la prueba del reel corre el verificador sobre su plan simulado. Comprueba que todo sale en verde y que marca un reel de 20 s, un montaje sin hora de término, un id inválido y la base sin planes.
  - **Resultado:** 168 pruebas de unidad, 242 de base y 112 de Playwright en verde, y 0 vulnerabilidades.

### F3a · Contexto, feedback y HU-07

- **D141. El esquema del Paso 9 y ver combinación, red y motivo (F3a).** F3 es grande (8 historias), así que va en 4 partes: F3a (esquema y HU-07), F3b (Ajustes › Público, Calendario y Temas vetados: HU-16, 17 y 19), F3c (pedir y elegir alternativas: HU-12 y 13) y F3d (comentar el plan y preferencias: HU-14 y 15).
  - **`011_contexto_y_feedback.sql`** es el `007_contexto_y_feedback.sql` del plan. Del 007 al 010 ya se usaron, así que va con el número siguiente. Corre en las dos bases, con sus permisos por marca. Cambios frente al plan:
    - **Sin `piezas.red`:** la red sale de `cuenta_social_id`, como hasta ahora. Una segunda columna podría contradecirla.
    - **`piezas.objetivo`** usa `reservas` en lugar de `visitas` (CLAUDE.md).
    - **`fechas_clave.tipo`** suma `empresa`, para las fechas de RR. HH. (gratificaciones, cierre de año). El calendario trae además la Navidad de 2026, que cae dentro de esta semana.
    - **`ejecuciones.tipo`** conserva `pieza_foto` y `montaje` (E2d y E3b) y suma `rehacer` y `tendencias`. `piezas.estado` suma `rehaciendo`.
    - **Permisos:** el worker lee todo y escribe tendencias, feedback y preferencias. El panel edita distritos, fechas, temas vetados y preferencias, agrega feedback y marca una tendencia como usada.
  - **Validación de cada pieza en el worker (`fallosDePieza`, en `src/piezas.ts`):**
    - motivo de 20 caracteres o más;
    - contexto presente (fecha, tendencia o distrito);
    - lo que pide su combinación: un prompt para texto e imagen; de 3 a 10 para carrusel; al menos una escena (prompt del Director de arte o escena del guion) y formato de video para texto y video o solo video; nada para solo texto;
    - una foto tal cual no pide prompts, pero sí la foto (`referencias`).
    - La red activa ya se revisaba con las cuentas del plan (E3c).
  - **Si una pieza falla, vuelve una vez al Estratega** con sus problemas (`corregirPieza`). Responde `{ "pieza": {…} }` o la pieza sola. Si la corrige, sigue al Copywriter. Si no, la pieza no se guarda y su motivo queda entre las descartadas del aviso. Se revisan de nuevo la red y el video apagado, por si el Estratega los cambió.
  - **Al menos 3 combinaciones (HU-07 CA2):** va en `validarPlan`. Un plan con menos vuelve al Director como inválido, igual que un JSON roto (2 intentos).
  - **Se guardan** `combinacion`, `redes_extra`, `motivo`, `contexto` y `objetivo` de cada pieza.
  - **Skills:** el Estratega pide el motivo de 20 caracteres y sabe cómo responder a una corrección. El Director pide al menos tres combinaciones. Hay que correr `npm run skills:cargar`.
  - **Verificador de la Fase E (D140):** las piezas de solo texto y las de foto tal cual ya no cuentan como «sin imagen ni video».
  - **En el panel (HU-07):**
    - La Semana trae la combinación de cada pieza.
    - El detalle muestra la combinación y la red como etiquetas, las redes extra como «+ Facebook» y un bloque «Por qué» con el motivo, el contexto («Fecha: Navidad», «Tendencia: …», «Distrito: Miraflores»), sus distritos y el objetivo.
    - El texto va en pestañas: la red principal y una por red extra con su texto adaptado. Sin redes extra se ve como antes.
    - La vista previa va en el marco de su formato: 9:16 para reels, videos, historias y estados; 4:5 para publicaciones y carruseles. Es la misma regla del worker.
    - **Aviso de formato (CA5):** al elegir otra red en el editor aparece el aviso en vivo, y el detalle lo sigue mostrando después de guardar. TikTok y WhatsApp piden un medio 9:16. LinkedIn, Google, la web y TikTok no tienen historias ni estados. La red nueva se guarda igual, y el aviso sugiere pedir alternativas (llega en F3c).
  - **Resultados (D88):** con la columna ya creada, el gráfico por combinación dice «Ninguna pieza del período tiene combinación» en lugar de «Llega con … (Paso 9)» mientras no haya piezas nuevas.
  - **Pruebas:** 177 de unidad, 249 de base y 116 de Playwright (1440 y 390 px) en verde, y 0 vulnerabilidades.
  - **Datos de prueba del worker:** el plan de ejemplo ahora mezcla texto e imagen, solo texto y carrusel. Las pruebas de medios y montaje cuentan una pieza menos con medio y 3 imágenes más del carrusel.

### F3b · Público, Calendario y Temas vetados

- **D142. Ajustes › Público, Calendario y Temas vetados (F3b).** Son tres secciones nuevas al inicio de Ajustes, con su API. Las tres se abren aunque la marca esté apagada, como el resto de Ajustes.
  - **`012_calendario_y_vetados.sql`** (corre en las dos bases):
    - Llena las palabras clave de 4 de los 5 temas vetados de 011, por ejemplo «candidato», «elecciones», «accidente», «Alianza Lima» o «misa». «Competidores mencionados por nombre» queda sin palabras: los nombres los pones tú.
    - Agrega una regla: una fecha `local` necesita su distrito.
    - **Tendencias (HU-19 CA1):** un disparador revisa cada tendencia que se marca para usar. Si toca una palabra de un tema vetado activo, la deja sin usar y anota el motivo («Toca un tema vetado: política y elecciones.»). Así vale para cualquiera que escriba tendencias: el lector de F2, el panel o una carga a mano.
  - **Público (HU-16):**
    - Una tabla con prioridad en estrellas, latitud y longitud, notas e interruptor de activo.
    - El buscador usa la lista fija de los 43 distritos de Lima y los 7 del Callao (`lib/distritos-lima.ts`). Sus coordenadas son aproximadas (el centro del distrito) y se pueden cambiar a mano.
    - La columna de la base se llama `peso`, como en el plan. La API y la pantalla la llaman `prioridad`, como la historia.
    - Errores: `COORDENADAS` (fuera del Perú), `PRIORIDAD`, `DISTRITO_REPETIDO` (409) y `DATOS_INVALIDOS`.
    - Borrar un distrito que usa una fecha clave lo desactiva.
  - **Sin distritos activos (HU-16 CA3):**
    - Al generar el plan, la confirmación dice «Agrega al menos un distrito» y enlaza a Ajustes › Público.
    - El worker le pasa al Director «Sin distritos activos: habla de Lima en general». Ese texto queda en el Registro, dentro de lo que recibió el Director.
  - **Calendario (HU-17):**
    - Tiene vista de mes y vista de lista. Cada tipo de fecha tiene un color del libro de marca y siempre lleva su palabra al lado. Al hacer clic en una fecha, se abre para editarla.
    - «Repetir cada año» crea también la fecha del año siguiente; el 29 de febrero pasa al 28. Si esa fecha ya existe, la deja como está.
    - Errores: `FECHA_INVALIDA`, `FECHA_REPETIDA` (409), `DISTRITO_OBLIGATORIO`, `TIPO_INVALIDO` y `RELEVANCIA`.
    - El tipo `empresa` (D141) también se puede elegir.
  - **Calendario del año siguiente (HU-17 CA4):** desde el 1 de diciembre, si no hay fechas del año siguiente, Inicio muestra «Carga el calendario de …» con enlace a Ajustes › Calendario.
  - **Fechas en el plan (HU-17 CA3):**
    - `{{fechas}}` trae las fechas de los próximos 14 días, con su tipo, relevancia, distrito e idea base. Las de distritos inactivos no van.
    - Cada fecha de relevancia 5 que cae en la semana del plan (hoy y los 6 días siguientes) debe tener al menos una pieza con esa fecha en su contexto.
    - El pedido al Director las nombra, y `validarPlan` devuelve el plan como inválido si falta alguna. La comparación no distingue mayúsculas ni tildes.
  - **Distritos en el plan (HU-16 CA4):** `{{distritos}}` lista solo los activos, por prioridad («Miraflores · prioridad 5 · notas»). Antes leía una columna `prioridad` que no existe.
  - **Temas vetados (HU-19):**
    - Cada tema tiene un interruptor de activo y sus palabras clave separadas por comas. Se pueden agregar y quitar temas.
    - Errores: `TEMA_INVALIDO` (de 3 a 120 caracteres) y `TEMA_REPETIDO` (409). Las palabras repetidas se guardan una sola vez.
  - **Revisión de estilo con temas vetados (HU-19 CA2):**
    - `packages/estilo` revisa también las palabras clave de los temas activos: palabra completa, sin distinguir mayúsculas ni tildes.
    - El worker devuelve el texto al Copywriter con «Toca un tema vetado (política y elecciones): "candidato".» El panel lo muestra como alerta al revisar y al aprobar.
    - La historia lo ubicaba en `src/estilo.ts`. Va en el paquete compartido para que el worker y el panel revisen igual (D23).
  - **Un tema apagado (HU-19 CA3)** deja de ir en `{{temas_vetados}}` y deja de revisarse.
  - **De paso:** al volver al mes inicial, el Calendario no recargaba sus fechas. Lo encontró la prueba de pantalla y quedó corregido.
  - **Pruebas:** 180 de unidad, 270 de base y 122 de Playwright (1440 y 390 px) en verde, y 0 vulnerabilidades.

### F3c · Pedir y elegir alternativas

- **D143. Pedir alternativas con un comentario y elegir (F3c, HU-12 y HU-13).**
  - **`013_alternativas.sql`** (corre en las dos bases) agrega tres columnas a `piezas`:
    - `vigente`: la versión que se ve en Semana, Inicio y Aprobar todo. Las alternativas llegan con `false`. Al elegir, la elegida pasa a `true` y las demás de la ronda a `false`. La historia pide «solo la versión vigente de cada cadena»; una columna lo hace explícito y no depende de adivinar por estado.
    - `cambio`: la frase de qué cambió, que el Director entrega en `cambios`. `motivo` sigue siendo el porqué de la combinación y la red (HU-07).
    - `medios_de`: cuando lo no marcado se copia, la alternativa apunta a la pieza dueña de las imágenes y del montaje. El panel y la tarea `montaje` (Otra voz, Otra música) los leen de ahí. Así no se copian filas de `medios_generados` (HU-12 CA2: sin filas nuevas).
    - Su archivo de permisos deja al panel marcar en error un feedback cuyo rehacer no pudo lanzar.
  - **Panel, `POST /api/{marca}/piezas/{id}/feedback`** (202):
    - En una transacción valida, calcula la ronda, crea la ejecución `rehacer`, guarda el feedback, deja la pieza en «rehaciendo» y anota `pedir_version` en el historial. Después lanza `rehacer` con `FEEDBACK_ID` y `MODO=rehacer`.
    - Si el worker no responde, deshace: la pieza vuelve a borrador, y el feedback y la ejecución quedan en error (500 `LANZAMIENTO_FALLIDO`).
    - Errores: `TEXTO_INVALIDO`, `CAMBIAR_INVALIDO` (también si marcas algo que no aplica a la combinación) y `ALTERNATIVAS_INVALIDAS` (400); `ESTADO_INVALIDO`, `MAX_RONDAS`, `LIMITE_GASTO`, `NO_VIGENTE` y `ALTERNATIVAS_PENDIENTES` (409).
    - **La ronda** cuenta solo los pedidos de alternativas (feedback con ejecución) de la pieza y sus antecesoras. El motivo de Descartar también se guarda en `feedback`, pero no es una ronda.
    - **Una ronda a la vez:** si ya llegaron alternativas sin elegir, primero eliges (`ALTERNATIVAS_PENDIENTES`). La historia no lo dice; evita dos rondas cruzadas sobre la misma pieza.
    - **Límite de gasto:** se compara el gasto de medios del mes con la suma de los límites, como en Inicio (D106). Solo bloquea si lo marcado (o «todo») incluye imagen, video o audio.
  - **`GET /feedback`** da la ronda, el bloqueo si lo hay y lo necesario para el costo estimado:
    - las casillas que aplican: imagen solo con imagen; video y audio solo con video; nada visual con la foto tal cual;
    - el costo por llamada de modelo: el promedio de los últimos 30 días, o US$0.01 si no hay datos;
    - el precio de cada medio encendido.
    - La cuenta la hace `lib/alternativas-costo.ts`, que comparten la API y el formulario.
  - **Worker, `TAREA=rehacer`** (`src/rehacer.ts`):
    - Lee el feedback, la pieza original, los comentarios anteriores de la cadena y las preferencias activas.
    - El detalle completo va en el pedido al Director y en `{{feedback}}`.
    - `conversarDirector` (antes el cuerpo de `correrDirector`) recibe la lista de especialistas permitidos y su propio validador. Al Director solo se le presentan los de lo marcado. Si llama a otro, se le contesta que no está disponible.
    - Qué se marca y quién corre: texto → Copywriter; imagen → Director de arte; video → Productor de video, Director de arte, Productor de audio y Editor; audio → Productor de audio y Editor; formato → Estratega, Copywriter, Director de arte y Productor de video; red → Estratega y Copywriter; horario → Estratega.
    - **Lo no marcado se copia siempre de la original**, aunque el Director mande otra cosa. El Director puede omitir los campos que no cambian.
    - Se pide exactamente N alternativas. Con el texto marcado, deben ser distintas entre sí y distintas de la original; si no, el Director corrige una vez.
    - **Medios:**
      - Se copian (mismo archivo, `medios_de`) si no se marcó lo visual y no cambió la combinación ni la proporción.
      - Se regeneran si se marcó imagen o video, o si cambió la forma.
      - Con solo el audio marcado en un video, se vuelve a montar con los clips del último montaje de la original y el audio nuevo. Así «sin voz, solo música» sale sin pista de voz y sin clips nuevos (HU-12 CA3).
    - Cada alternativa pasa por la revisión de la pieza (HU-07) y por el estilo; el Copywriter corrige solo si el texto estaba marcado. Si ninguna sirve, es un fallo.
    - **Al terminar bien:** las alternativas quedan con `version + 1`, `pieza_padre_id`, en borrador y no vigentes. La original vuelve a borrador; el feedback pasa a `listo`; llega el aviso «llegaron N alternativas», que abre la comparación.
    - **Si falla (HU-12 CA6):** la original vuelve a borrador con la alerta «No se pudieron generar alternativas», el feedback queda en `error` y llega un aviso.
    - **`preferencia_sugerida`:** se guarda apagada en `preferencias_marca` (origen `feedback`); si ya existía, suma una vez. Aprobarla es HU-15 (F3d).
  - **Panel, versiones y elegir:**
    - `GET /versiones` devuelve la cadena completa desde la raíz, las rondas con su comentario y sus alternativas, y la ronda pendiente si hay alternativas sin elegir.
    - `POST /elegir {alternativa_id, aprobar}`: la elegida queda vigente, en borrador, o aprobada con su fila en `aprobaciones` («Elegida entre alternativas»). La original y las demás de la ronda pasan a descartadas y dejan de ser vigentes, con «Elegiste otra versión» en su historial. Elegir la original también vale.
    - Una alternativa sin elegir, o una versión descartada al elegir, no acepta Aprobar, Editar, Descartar ni Recuperar (409 `NO_VIGENTE`). Su detalle lleva a la comparación.
  - **Pantallas:**
    - **Pedir alternativas:** modal en la computadora y hoja inferior en el celular. Tiene la ronda, las casillas que aplican, 1 a 3 alternativas y el costo estimado («≈ US$0.40, incluye 2 videos»). En la ronda 4 muestra el mensaje y Editar a mano (HU-12 CA5).
    - **Comparación (`/pieza/{id}/alternativas`):** la original a la izquierda y las alternativas a la derecha; en el celular se deslizan. Cada tarjeta muestra la vista previa, el texto, la combinación, la red, qué cambió, Usar esta y Usar y aprobar. Arriba va tu comentario y, abajo, el historial de todas las rondas.
    - **Detalle de la pieza:** muestra la versión y qué cambió, y enlaza al historial.
  - **Pruebas:** 188 de unidad, 286 de base y 130 de Playwright (1440 y 390 px) en verde, y 0 vulnerabilidades.

### F3d · Comentar el plan y preferencias

- **D144. Comentar el plan completo y preferencias aprendidas (F3d, HU-14 y HU-15).**
  - **Esquema, `014_feedback_plan_y_preferencias.sql`:**
    - `feedback.excluir uuid[]`: las piezas que el dueño desmarcó al comentar el plan.
    - `preferencias_marca.feedback_ids uuid[]`: de qué comentarios sale cada regla, para mostrarlos en Ajustes.
    - La regla tiene de 5 a 200 caracteres y no se repite sin distinguir mayúsculas (índice único sobre `lower(btrim(regla))`).
  - **Comentar el plan (HU-14):**
    - El botón «Comentar el plan» aparece en la Semana cuando la semana tiene borradores vigentes de un plan semanal. Abre un modal (hoja inferior en el celular) con el comentario y la lista de borradores, con casillas para excluir alguno.
    - `GET` y `POST /api/{marca}/ejecuciones/{id}/feedback` (202). El POST guarda el feedback **sin pieza** y con `ejecucion_id` = el plan, crea la ejecución `rehacer`, deja en «rehaciendo» las piezas no excluidas y lanza `rehacer` con `FEEDBACK_ID`, `MODO=plan` y `EJECUCION_ID`.
    - Errores: `TEXTO_INVALIDO` y `EXCLUIR_INVALIDO` (400); `EJECUCION_NO_EXISTE` (404); `NO_ES_PLAN`, `SIN_PIEZAS` y `EN_CURSO` (409). Si el worker no responde, se deshace como en F3c (500 `LANZAMIENTO_FALLIDO`).
    - Las piezas del plan incluyen las versiones nuevas que ya elegiste (se siguen por `pieza_padre_id`). Las aprobadas y publicadas no se tocan.
    - **El worker** rehace con todos los especialistas una alternativa por pieza, en el mismo orden (`validarPlanRehecho`). Puede cambiar combinación, red, formato y horario.
    - **Decisión: la versión nueva reemplaza a la original sin pasar por la comparación.** Queda vigente y en borrador; la original pasa a descartada y sigue en el historial de versiones. La historia pide «rehace todas las piezas», y elegir pieza por pieza en todo el plan sería lento.
    - Comentar el plan **no cuenta como ronda** de HU-12.
    - Cada pieza pasa por la revisión de HU-07 y por el estilo. La que no sirve queda como estaba y llega un aviso con el motivo. Si ninguna sirve, o el Director falla, todo vuelve a borrador sin alerta en las piezas: el plan no se perdió.
    - Al terminar llega el aviso «rehicimos N piezas del plan con tu comentario», que abre la Semana.
  - **Preferencias (HU-15):**
    - **Cuándo propone el Analista:** en el plan semanal, después de su reporte. Lee los comentarios de las últimas 4 semanas (de piezas y del plan). Con menos de 3 no se le llama.
    - Responde `{"reglas": [{"regla", "feedback_ids"}]}`. Solo quedan los grupos con 3 comentarios o más que de verdad existen y reglas de 5 a 200 caracteres. Se añadió esa sección al `SKILL.md` del Analista.
    - La regla queda **propuesta y apagada**. Si ya existe, `veces` suma solo los comentarios nuevos (no se cuentan dos veces). La `preferencia_sugerida` del Director al rehacer también se guarda con su comentario de origen.
    - **Ajustes › Preferencias:** Propuestas (con «Pedido N veces» y los comentarios de origen) y Activas. Botones: Activar, Desactivar, Editar texto, Borrar y Agregar regla (manual, activa).
    - `GET` y `POST /api/{marca}/preferencias`, `PATCH` y `DELETE /api/{marca}/preferencias/{id}`. Se pueden usar con la marca apagada, como el resto de Ajustes.
    - Errores: `REGLA_INVALIDA` (400); `PREFERENCIA_NO_EXISTE` (404); `PREFERENCIA_REPETIDA` y `MAX_PREFERENCIAS` (409).
    - **Máximo 20 activas**, para no alargar las instrucciones de cada agente.
    - `{{preferencias}}` recibe solo las reglas activas, una por línea. Antes mezclaba otras columnas.
  - **Pruebas:** 192 de unidad, 298 de base y 136 de Playwright (1440 y 390 px) en verde, y 0 vulnerabilidades.

### F4 · Tendencias de Perú y cierre de la Fase F

- **D145. Tendencias de Perú (HU-18) y verificador de la Fase F (F4).**
  - **Qué es F4.** El plan de ejecución no tiene un bloque F4: la Fase F es F1 (tus distritos, en Chrome), F2 (tendencias de Perú, Chrome + Code) y F3. F4 junta la parte de Code de F2 que faltaba (el Paso 9.2 y HU-18) y el cierre de la fase con un verificador, como E4 en la Fase E.
  - **Esquema, `015_tendencias.sql`:**
    - `ejecuciones.fuentes` (jsonb): el estado de cada fuente en la corrida (`ok` con sus filas, `fallo` con el error u `omitida` por falta de clave).
    - `tendencias.ajustada`: la marca el panel cuando cambias Usar a mano.
    - Un tema no se repite en la misma semana y fuente (índice único sin distinguir mayúsculas).
    - El worker puede borrar tendencias (para reemplazar las de la semana al actualizar).
  - **Worker, `TAREA=tendencias`** (`src/tendencias/`):
    - Un lector por fuente:
      - Google Trends: el RSS público con `geo=PE`, hasta 20 temas.
      - TikTok: el actor de Apify `data_xplorer/tiktok-trends` con la entrada del plan, hasta 50 hashtags.
      - Noticias: RSS de RPP, Andina y El Comercio de las últimas 48 horas, hasta 30 titulares.
      - Clima: 7 días por cada distrito activo que tenga coordenadas.
    - **Apify por su API REST con `fetch`, no con `apify-client`:** es el mismo actor y la misma llamada, sin otra dependencia. El token va en la cabecera `Authorization`, nunca en la URL. Si una corrida falla o trae 0 filas, se reintenta una vez.
    - **Clima con la Weather API de Google Maps Platform** (`CLIMA_API_KEY`): su licencia permite uso comercial, pertenece al mismo proveedor que la nube del Paso 11 y unas 30 llamadas al mes entran en el uso gratuito. Una fila por distrito con el resumen de la semana («lun 14: 19-24 °C, soleado…»).
    - **RSS sin dependencias:** un lector mínimo de `<item>` (título, enlace, fecha y etiquetas como `ht:approx_traffic`). Las direcciones de los diarios y de Google se pueden cambiar con `TENDENCIAS_NOTICIAS_RSS` y `TENDENCIAS_GOOGLE_RSS` sin tocar código. Desde la nube de Code no se pueden abrir esos sitios: la primera corrida real en tu computadora las confirma.
    - Una fuente que falla no tumba a las otras. Sin `APIFY_TOKEN` o sin `CLIMA_API_KEY`, esa fuente queda «omitida» (no es un fallo).
    - **Semana:** el domingo en la noche ya cuenta la semana del lunes siguiente; de lunes a sábado, la de esa semana. El plan lee la misma semana.
    - **El Investigador** puntúa la lista numerada (trabajo del domingo de su skill, ahora con `n` en la respuesta). Se empareja por número o por fuente y tema; lo que no puntúa queda sin usar. Si falla, todo queda sin usar y llega un aviso. Un tema vetado nunca queda en usar: lo impide el disparador de 012, con el motivo «Toca un tema vetado: …» (HU-18 CA3).
    - **Al volver a correr:** reemplaza lo automático de la semana, salvo lo que ajustaste a mano, que conserva tu Usar.
    - **Avisos:** uno si alguna fuente falló («TikTok falló. Se guardaron las demás fuentes», HU-18 CA2), otro si quedaron sin puntuar, y otro si ninguna fuente trajo temas. Todos abren Semana › Tendencias.
    - **`{{tendencias}}`** recibe solo las marcadas para usar de la semana del plan, de la más a la menos relevante, con su enlace para citarlas (HU-18 CA4). Antes leía todas las semanas.
    - El horario del domingo a las 8 p.m. lo pone el programador (Paso 10) en local y el trabajo `markana-tendencias` en la nube (Paso 13.6).
  - **Panel, Semana › Tendencias** (`/{marca}/semana/tendencias`, con un enlace desde la Semana):
    - Arriba: la última actualización, el estado de cada fuente (ok, falló o sin clave) y Actualizar ahora.
    - Abajo: la lista agrupada por fuente con tema (enlace), detalle, relevancia, motivo e interruptor Usar.
    - `GET /api/{marca}/tendencias?semana=`; `PATCH /api/{marca}/tendencias/{id}` con `{ usar }`, que la deja ajustada. Encender un tema vetado responde 409 `TEMA_VETADO`.
    - `POST /api/{marca}/ejecuciones` con `{ "tipo": "tendencias" }`. Una corrida a la vez (409 `EJECUCION_EN_CURSO`; una de más de 20 minutos se da por caída) y 500 `LANZAMIENTO_FALLIDO` si el worker no responde.
  - **Cierre, `npm run verificar:fase-f [id]`:** revisa en la base local el «Listo cuando» de 9.1 a 9.5:
    - distritos activos y fechas en los próximos 30 días;
    - tendencias de al menos 3 fuentes y un plan cuyo contexto cita una tendencia marcada o una fecha de sus 14 días;
    - al menos 3 combinaciones y un motivo en cada pieza;
    - las alternativas pedidas llegaron completas y en menos de 10 minutos;
    - había una preferencia activa antes del plan.
    - Lo que pide criterio (si las alternativas cumplen el comentario, si la preferencia se nota) se marca para revisar a mano.
  - **Pruebas:** 199 de unidad, 307 de base y 140 de Playwright (1440 y 390 px) en verde, y 0 vulnerabilidades.

### G0 · Programador local

- **D146. El programador local con node-cron (G0).**
  - **Por qué antes de G1.** La semana simulada del 10.1 (paso 5) deja que «el programador local corra el publicador», pero `apps/programador` solo tenía su `package.json`, y `docker compose up --build` fallaba al construirlo. Es código del Paso 2.3 que había quedado pendiente.
  - **Qué hace** (`apps/programador/src/`):
    - Copia los horarios de Cloud Scheduler en hora de Lima: tendencias el domingo a las 8 p.m., el plan el lunes a las 7 a.m., las métricas todos los días a las 6 a.m. y publicar cada 5 minutos.
    - En cada horario llama a `POST /lanzar` del worker de cada marca que tenga `WORKER_URL_{MARCA}`; hoy solo Markana, porque la consultora está apagada. Es el mismo servidor local que usa el panel.
    - Si la llamada anterior de la misma tarea sigue en curso, se omite la nueva. Un error del worker o de red queda en el registro y no detiene al programador.
    - Se niega a arrancar en Cloud Run (`K_SERVICE` o `CLOUD_RUN_JOB`): en la nube no se despliega.
  - **node-cron 4** (la dependencia que nombra el plan), con `timezone: America/Lima`, además del `TZ` del contenedor.
  - **Imagen:** como el worker, se construye desde la raíz (`context: .`, `dockerfile: apps/programador/Dockerfile`) para usar el `package-lock.json` de los workspaces. Corre como el usuario `node`.
  - **README:** la tabla de variables de cada servicio (10.4, paso 2), con qué va como secreto en la nube.
  - **Pruebas:** los horarios son válidos y los mismos de 13.5 y 13.6; el lanzador llama a `/lanzar`, omite si hay una llamada en curso y sigue si el worker falla. Se probó el arranque con Node (los 4 horarios, la negativa en la nube y la falta de `WORKER_URL`). La imagen no se pudo construir aquí porque Docker Hub respondió 429 (límite de descargas): queda para tu computadora.

### G2 · Pruebas y seguridad

- **D147. Revisión de seguridad antes de subir (10.2 y 10.3).**
  - **Pruebas (10.2):** unidad, base y pantallas (Playwright a 1440 y 390 px) pasan completas.
  - **Prueba intermitente arreglada:** `rehacer.test.ts` (CA2) esperaba las dos alternativas en un orden fijo. Nacen en la misma transacción, con la misma `creada_en`, y el desempate por `id` (uuid) es al azar. Ahora la prueba las compara sin importar el orden.
  - **Node:** `node --version` da 26.15.0 aquí y en `node:26-slim`. `.npmrc` tiene `engine-strict=true`.
  - **`npm audit --omit=dev --audit-level=high`:** 0 vulnerabilidades.
  - **gitleaks** (`gitleaks git`, toda la historia): un solo hallazgo. Es el `figma_file_key` de CLAUDE.md, el id público del archivo de Figma, no una clave. Va en `.gitleaksignore` con su huella. No hay claves en el repositorio. El plan dice `npx gitleaks detect`, pero gitleaks no se publica en npm: se instala aparte, y en la versión 8 el comando es `gitleaks git`.
  - **Imagen base fijada por su huella:** `node:26-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818` (Node 26.15.0, Debian 13.8, del 9 de diciembre), en las dos etapas de los 3 Dockerfiles. Se bajó del espejo oficial de Google (`mirror.gcr.io`), que sirve la misma huella que Docker Hub. Dependabot (`docker`) propone la nueva cada semana.
  - **Escaneo de la imagen base (trivy):** 0 críticas.
    - npm, que viene dentro de la imagen, trae un `tar` con 22 altas. En ejecución no se usa npm, así que la etapa final lo borra después de `npm ci`. Con eso, esas altas desaparecen (comprobado con trivy en una imagen de prueba).
    - Debian tiene 49 altas: 3 con arreglo (`libc6`, `libc-bin`, `libzstd1`), 1 aplazada y 45 sin arreglo publicado. La etapa final corre `apt-get upgrade`, que aplica las 3 con arreglo. Las que no tienen arreglo no frenan la subida: se revisan cuando cambia la huella.
  - **Lo que no se pudo aquí:** construir las 3 imágenes. Dentro de la construcción, npm no confía en el proxy de este entorno, y `deb.debian.org` no está en su red. Por eso `docker compose build --no-cache` y el escaneo de las imágenes finales quedan para tu computadora, con los comandos del README (sección «Revisión de seguridad»).
  - **Criterios de prioridad Alta (10.2):** marcarlos en la pestaña de historias es tuyo. Cada historia ya cerrada tiene sus pruebas en verde.

### H2-H3 · Nube

- **D148. Lo que el código necesitaba para correr en la nube.** Antes de escribir los scripts aparecieron cuatro huecos en el código de la app:
  - **Variables de cada ejecución.** El arranque del worker en la nube (`index.ts`) solo pasaba `BRIEF`, `FEEDBACK_ID`, `FEEDBACK` y `MODO`, y perdía `EJECUCION_ID`, `PIEZA_ID`, `PARTE`, `CLAVE`, `REFERENCIA_ID`, `PROGRAMADA_PARA` y `RED`. Ahora la lista está en un solo lugar (`VARIABLES_TAREA`, en `tipos.ts`), y una prueba revisa que cubra todas las que leen las tareas.
  - **Cloud SQL.** Sin librería nueva: Cloud Run monta el socket de la instancia y `DB_HOST=/cloudsql/PROYECTO:REGION:agencia-db` funciona con `pg` tal cual, en el worker y en el panel.
  - **Cloud Storage.** El worker y el panel ya hablaban con el emulador por la API JSON de Cloud Storage. Con `ALMACENAMIENTO=gcs` usan la misma API en `storage.googleapis.com`, con el token de su cuenta de servicio, que da el servidor de metadatos. No hay claves ni dependencias nuevas.
    - El worker en la nube solo acepta un `BUCKET` que termine en `-<su marca>`.
    - **Cambia D137:** el panel no firma URLs V4 de GCS. Sirve los archivos por su propia ruta firmada con HMAC, la misma de local, que en la nube queda detrás de IAP. Así no hace falta el permiso de firmar como la cuenta de servicio (`signBlob`), el bucket sigue cerrado y las subidas usan la misma ruta (hasta 20 MB, por debajo del límite de 32 MB de Cloud Run).
  - **Lanzador `cloudrun`.** El panel llama a la API de Cloud Run Jobs: `POST …/jobs/{marca}-{trabajo}:run`. Pasa `TAREA` y las variables de la ejecución como entorno solo de esa ejecución. Necesita `GOOGLE_CLOUD_PROJECT` y `REGION`.
    - El plan semanal va a `markana-plan` y las tendencias a `markana-tendencias`.
    - Las alternativas y las tareas cortas que piden FFmpeg o medios (foto subida, montaje y muestra de voz) van a `markana-rehacer`, que tiene 2 GB y 2 CPU.
    - **Se aparta del 13.6:** el plan da `run.jobsExecutorWithOverrides` a `sa-panel` solo sobre `markana-rehacer`. Pero «Generar plan ahora» y «Actualizar tendencias» también pasan `EJECUCION_ID`, así que el permiso va sobre `markana-plan`, `markana-tendencias` y `markana-rehacer`. Métricas y publicar los lanza solo el programador.
  - **Pruebas:** 6 del worker y 4 del panel, con respuestas falsas del servidor de metadatos, de Cloud Storage y de Cloud Run. La prueba de descarga de paquetes (D2b), que esperaba un 501 «hasta el Paso 13», ahora comprueba que la descarga sale de Cloud Storage con el token.

- **D149. Los scripts de `infra/` y `cloudbuild.yaml`.**
  - **Forma.** Son scripts bash idempotentes: comprueban si algo existe antes de crearlo y, si ya está, lo actualizan con la misma configuración. Reciben `PROYECTO` y `REGION` (por defecto `southamerica-west1`) y cargan lo común de `config.sh`. Corren en Cloud Shell o en Git Bash; la tabla está en el README.
  - **Claves.** Se escriben con `read -s` (dos veces, para confirmar) y viajan por stdin: `printf … | gcloud secrets create --data-file=-`, o el SQL por la entrada de `psql`. Nunca van como argumento ni quedan en el historial.
    - Cada secreto tiene un solo lector: el worker de su marca, o `sa-panel` para `<marca>-db-panel`.
    - `REEMPLAZAR=1` agrega una versión nueva.
    - `99_verificar.sh` comprueba que cada secreto tenga un solo lector.
  - **Usuarios de la base.** Se crean con SQL en `08_db_scripts.sh`, no con `gcloud sql users create`. En Cloud SQL, los usuarios que crea `gcloud` entran al rol `cloudsqlsuperuser`, que puede crear roles y bases. Con SQL quedan con `nocreatedb nocreaterole` y solo los permisos de `004_permisos_*`, como en local. Además, `gcloud sql users create` solo acepta la clave como argumento.
  - **Clave de `postgres`.** La pide `gcloud sql users set-password --prompt-for-password`, sin mostrarla.
  - **Instancia.** Postgres 16 Enterprise con `db-f1-micro`, la más pequeña; con `TIER` se cambia. 10 GB SSD con aumento automático. Copias a las 09:00 UTC, que son las 4:00 en Lima.
  - **Base en la nube.**
    - `08_db_scripts.sh` corre todos los scripts de `db/sql/` con el mismo filtro por marca que `db:reset:local` (el plan decía «001 a 007», pero ya hay hasta el 015).
    - Cada script va en una transacción y queda anotado en `control.scripts_aplicados`: al volver a correrlo, solo aplica los nuevos.
    - Se conecta por Cloud SQL Auth Proxy en el puerto 5433. Usa `psql` si lo tienes o, si no, el del contenedor `db` de docker compose, así no hace falta instalarlo en Windows.
  - **Copiar tu configuración local (12.3).** Solo se copian distritos, fechas clave, temas vetados y preferencias: tablas que escribes tú y que no apuntan a ids de catálogo.
    - Las otras tablas del plan (`marca`, `agente_config`, `reglas_estilo` y `voces`) ya vienen con sus valores iniciales. Además apuntan a agentes y proveedores cuyos ids cambian de una base a otra, y copiarlas fallaría. Lo que ajustaste ahí se repite en Ajustes, en el panel en la nube.
    - El volcado pasa de una base a la otra sin dejar archivo.
  - **Trabajos (13.1 y 13.6).**
    - Son los 5 de Markana. Plan y rehacer tienen 2 GB, 2 CPU y 30 minutos. Publicar tiene 5 minutos y no reintenta.
    - Cada trabajo recibe solo los secretos que usa, y solo si existen.
    - `PUBLICAR_REAL=true` solo si ya está el secreto de Instagram; si no, sigue simulado.
    - `sa-scheduler` tiene `run.invoker` sobre cada trabajo que lanza, no sobre todo el proyecto.
  - **Imágenes.** La primera vez las construye Cloud Build con `infra/imagenes.yaml` y la cuenta `sa-cloudbuild`. El código sube a `gs://PROYECTO-cloudbuild`, que se borra a los 7 días: así `sa-cloudbuild` no toca los buckets de las marcas. `.gcloudignore` deja fuera todo lo que no usan los Dockerfiles.
  - **Panel (13.2 y 13.3).** Se despliega con `--no-allow-unauthenticated --iap` y `IAP_AUDIENCE` con el número del proyecto. La cuenta de IAP recibe `run.invoker` sobre el panel. Solo tu correo tiene `iap.httpsResourceAccessor`. `CORREO_DUENO` se pide al correrlo: no va en el repositorio.
  - **Horarios (13.5).** Son los mismos 4 del programador local, y una prueba los compara con `apps/programador/src/horarios.ts`.
  - **`cloudbuild.yaml` (13.4).**
    - El primer paso es `npm audit --omit=dev --audit-level=high` con la misma `node:26-slim` fijada por su huella. El plan decía `npm ci && npm audit`, pero la auditoría solo necesita el `package-lock.json`.
    - Luego construye las dos imágenes desde la raíz, las sube y actualiza el panel y los 5 trabajos (corrección 7).
    - Corre con `sa-cloudbuild`, que tiene `run.admin`, `artifactregistry.writer` y permiso de actuar solo como las cuentas de la agencia.
  - **Referencias (13.7).** `14_referencias.sh` sube `markana_marca/{logos,referencias,patrones}` a `gs://PROYECTO-markana/marca/` y registra `referencias_marca.sql` una sola vez. Con `ENCENDER_VERTEX=1` pasa el interruptor de imagen y video a Vertex.
  - **Lo que sigue en la consola (Chrome):** el activador de Cloud Build, la alerta `trabajo-fallido` (11.9), el presupuesto (11.2), la pantalla de consentimiento de IAP y la comparación de proveedores (13.8 y 13.9).
  - **Pruebas (`test/infra.test.ts`, 15).** Usan un `gcloud` y un `psql` falsos que anotan cada llamada y lo que reciben por stdin. Comprueban:
    - que crean lo del plan y que, al repetirlos, no vuelven a crear nada;
    - que ninguna clave aparece en los argumentos;
    - que los scripts SQL van en orden y por marca;
    - que los trabajos tienen sus secretos y permisos, y el panel su IAP;
    - que los horarios coinciden con el programador;
    - el orden de `cloudbuild.yaml`.
  - **Ensayo con un Postgres 16 real** (puerto 5434, haciendo de Cloud SQL), con `08_db_scripts.sh`:
    - Aplicó los 31 scripts en las dos bases. La segunda vuelta no aplicó ninguno.
    - `worker_markana` no puede conectarse a `consultora`, ni crear roles, ni leer `control`.
    - `panel_markana` no puede borrar piezas (las pruebas del 12.4).
  - Los scripts también pasan `bash -n` y `shellcheck`. Al probarlos apareció un error, ya corregido: en `07_secretos.sh`, `read -s` leía de la lista de secretos en vez del teclado. Ahora la lista va por el descriptor 3.

- **D150. La consultora preparada pero apagada (Paso 14, HU-34).**
  - **Selector y `MARCAS_ACTIVAS`.** El plan (14.1) dice que el selector solo muestra las marcas de `MARCAS_ACTIVAS`. Pero HU-34 y el manual piden que la consultora aparezca con «Apagada» y deje usar Ajustes, para llenarla sin activarla. Si se ocultara, no habría forma de llenarla desde el panel. Por eso:
    - una marca fuera de `MARCAS_ACTIVAS` cuenta como apagada, igual que con `marca.reglas.activa = false`;
    - sale en el selector con «Apagada», solo deja usar Ajustes y el resto de su API responde 423 `MARCA_APAGADA` (HU-34 CA3);
    - sin la variable (en local) no limita nada y manda la base.
    - `11_panel.sh` vuelve a pasar `MARCAS_ACTIVAS` (con comas; la lista de `--set-env-vars` va separada con `^;^`). `config.sh` la acepta con comas o espacios.
  - **Ajustes › Marca (nuevo).** Propuesta, público y tono, hasta 2,000 caracteres cada uno; un texto vacío borra el campo. `PATCH /api/{marca}/marca` rechaza cualquier otro campo (nombre, color o `activa`): 400 `DATOS_INVALIDOS`. Se guarda en la base de la marca aunque esté apagada (CA1).
    - El interruptor «Activar marca» no enciende nada: abre la lista de los 7 pasos del plan («Cuando quieras activar la consultora»). Con la marca encendida queda marcado y bloqueado.
    - Productos y reglas (JSON) siguen sin pantalla: se cargan por SQL (los productos con precio, en I0).
  - **Ajustes › Redes (nuevo, solo lectura).** Las cuentas de `cuentas_sociales`: red, handle, si publica sola o va como paquete y si está activa. Agregar o cambiar cuentas sigue siendo por SQL. Los tokens viven en Secret Manager, nunca en el panel.
  - **Ajustes › Voces con la marca apagada.** Antes respondía 423 aunque Voces es de Ajustes. Ahora `GET /voces` y `PATCH /voces/{clave}` funcionan apagada. La muestra de voz sigue en 423: la genera el worker, y una marca apagada no corre tareas.
  - **El worker no corre nada con la marca apagada.** `ejecutarTarea` lee `marca.reglas.activa` y, si es `false`, falla con `MARCA_APAGADA` antes de tocar nada. Así la prueba 1 del 14.2 (`gcloud run jobs execute consultora-plan`) falla siempre y no crea nada, en ninguna base.
  - **`infra/20_consultora.sh` (14.1).**
    - Secretos `consultora-db-worker`, `consultora-db-panel` y `consultora-opencode-key` con un relleno aleatorio (`relleno-` y 24 hexadecimales), solo si faltan: si 07 u 08 ya guardaron uno real, no lo toca. Cada uno lo lee solo su cuenta (`sa-worker-consultora`, o `sa-panel` para `db-panel`). El relleno viaja por stdin.
    - Trabajos `consultora-plan`, `consultora-metricas` y `consultora-publicar`, como los de Markana, con `sa-worker-consultora`, su base, su bucket, sus 2 secretos y `PUBLICAR_REAL=false`.
    - Sin programaciones y sin permisos para lanzarlos: ni `sa-scheduler` ni `sa-panel`. Al activar la consultora se agregan (y faltarían sus trabajos `tendencias` y `rehacer`, que el Paso 14 no crea).
    - `08_db_scripts.sh` ahora guarda siempre la clave que acaba de poner en la base (aunque el secreto exista con el relleno). `07_secretos.sh` acepta `SOLO=consultora` para cambiar solo esa clave.
  - **`cloudbuild.yaml`.** El bucle actualiza también los 3 trabajos de la consultora. Si un trabajo todavía no existe, lo salta y avisa, en vez de detener el despliegue.
  - **`infra/21_aislamiento.sh` (14.2).** Solo lee, salvo la prueba 1. Revisa:
    - el «Listo cuando» del 14.1: los 3 trabajos existen y Cloud Scheduler no tiene nada de la consultora;
    - prueba 1: ejecuta `consultora-plan --wait` y compara las ejecuciones y piezas de `markana` antes y después;
    - prueba 2: `worker_markana` entra a `markana` (control) y no a `consultora` (permiso denegado). Su clave sale de Secret Manager y viaja en una variable de entorno, nunca como argumento;
    - prueba 3: actuando como `sa-worker-markana`, lee `markana-opencode-key` (control) y no puede leer ningún `consultora-*`. Si tu cuenta no puede actuar como esa cuenta, lo dice y da el comando para el permiso;
    - prueba 4: la política de `gs://PROYECTO-consultora` no nombra a `sa-worker-markana`, y esa cuenta no puede listarlo (y sí el suyo).
    - Sale con 1 si algo falla. Se repite al activar la consultora (paso 7) y en el Paso 15.
  - **Pruebas.**
    - `test/infra.test.ts`: 20 y 21 con el `gcloud` y el `psql` falsos, incluida una fuga por cada prueba; 07 con `SOLO`, y `MARCAS_ACTIVAS` con comas.
    - Panel: `test/db/i1.test.ts` recorre todas las rutas `/api/{marca}/...` con cada método: las de Ajustes funcionan con la consultora apagada y el resto responde 423. También la ficha (CA1), sus validaciones, Redes y `MARCAS_ACTIVAS`; además `test/unidad/marcas-activas.test.ts` y `e2e/i1.spec.ts` a 1440 y 390 px.
    - Worker: `test/db/apagada.test.ts`, con las 8 tareas en la consultora apagada.

- **D151. Rehacer secretos malogrados (`infra/15_rehacer_secretos.sh`).** Pedido del dueño: los secretos de Facebook y FLUX quedaron malogrados.
  - Recibe los nombres como argumentos y solo acepta secretos de `07_secretos.sh`. Las claves de la base no se rehacen aquí: si se borraran, el secreto y el usuario de Postgres quedarían distintos. Esas van con `08_db_scripts.sh` y `REEMPLAZAR=1`.
  - Revisa todos los nombres antes de borrar nada. Pide «sí» por cada uno, borra el secreto con todas sus versiones, pide la clave nueva dos veces sin mostrarla (viaja por stdin) y le da acceso solo al worker de su marca. Si el secreto no existía, solo lo crea.
  - Guarda con `REEMPLAZAR=1`, así la clave nueva queda como `latest` aunque el borrado tarde en notarse.
  - Los trabajos leen `:latest` en cada ejecución: no hace falta volver a desplegarlos. Si el secreto de Instagram o Facebook no existía cuando corriste `10_jobs.sh`, vuelve a correr `10_jobs.sh` para que los trabajos lo reciban.
  - Pruebas en `test/infra.test.ts`: el orden borrar → crear, las claves solo por stdin, el lector único, el «no» que no toca nada y los nombres que no acepta.


- **D152. La nube se monta con Claude for Chrome, desde la consola y su Cloud Shell** (pedido del dueño: no correr los `.sh` en su computadora). El prompt está en `docs/prompt_chrome_nube.md`.
  - Claude for Chrome corre los mismos scripts de `infra/` dentro de Cloud Shell. No los reproduce con clics: los scripts tienen la configuración exacta y se pueden repetir sin romper nada.
  - Solo hace con clics lo que no tiene script: el activador de Cloud Build, la alerta `trabajo-fallido` y la pantalla de consentimiento de IAP.
  - Nunca escribe ni ve claves: se detiene en cada pedido de clave y la escribe el dueño. Tampoco borra nada ni hace nada público.
  - Diferencias con correrlos en la computadora:
    - `09_copiar_config.sh` no se corre, porque necesita la base local. Los distritos, fechas y temas se cargan en Ajustes del panel en la nube.
    - `markana_marca/` se sube a Cloud Shell como zip, porque no está en Git (D01).
    - El repositorio lo clona el dueño con su token de GitHub.
  - Orden: 01 a 08, 99, 10, 20, 11, 12, 13, 14 y 21. `20` va antes de `11`, así el panel ya encuentra `consultora-db-panel`.

- **D153. Arreglos de la primera corrida en la nube (Claude for Chrome en Cloud Shell, 15 de diciembre).** Todos los scripts terminaron sin ✗: «Paso 11 listo», «Paso 13 listo» y «Paso 14 listo». El panel quedó privado con IAP. Hubo tres problemas, que Chrome arregló en Cloud Shell y ahora están en el repositorio:
  - **`nosuperuser` en `08_db_scripts.sh`.** En Cloud SQL, `postgres` no es superusuario y no puede usar ese atributo. Se quitó: un rol nuevo nace sin superusuario y `postgres` tampoco podría dárselo. `nocreatedb` y `nocreaterole` siguen. El ensayo local de D149 no lo detectó porque ahí `postgres` sí es superusuario.
  - **Orden de los scripts SQL.** Con la configuración regional de Cloud Shell, bash ordenaba `005_medios.sql` después de `005_medios_permisos_*.sql`. `config.sh` ahora exporta `LC_ALL=C`, el mismo orden que `db:reset:local`. Hay una prueba que lo comprueba con `es_PE.UTF-8`.
  - **Cloud Scheduler no existe en `southamerica-west1` (Santiago).** Los horarios van en `REGION_PROGRAMADOR`, por defecto `southamerica-east1` (São Paulo), y llaman a los trabajos de Santiago. La hora sigue siendo la de Lima. `13_verificar.sh` y `21_aislamiento.sh` los buscan en esa región.
  - Otros resultados:
    - `PUBLICAR_REAL=false` hasta tener `IG_USER_ID` y `FB_PAGE_ID`; luego, `10_jobs.sh` con esos valores.
    - La pantalla de consentimiento de IAP no hizo falta.
    - El activador `desplegar-main` está creado y no se ejecutó.
    - La comparación de proveedores (13.8 y 13.9) sigue pendiente.

- **D154. Decisiones del dueño después de H1 (15 de diciembre).**
  - **Sin verificación en dos pasos** en la cuenta de Google del panel. El dueño lo decidió y acepta el riesgo: al panel solo protegido por IAP se entra con la contraseña de esa cuenta. Se recomienda una contraseña larga y única, y un correo o teléfono de recuperación al día. El punto sale de los pendientes.
  - **Solo productos de Google para los medios, por ahora:** Vertex Imagen (imagen), Veo (video), Lyria (música) y Text-to-Speech (Gemini-TTS o Chirp 3 HD, voz). FLUX, FAL/Kling y Runway no se usan. Sus adaptadores siguen en el código, apagados, y sus secretos no hacen falta. Lo que quedaba de 13.8 y 13.9 pasa a ser:
    - poner los IDs reales de los modelos de Google en lugar de `MODELO_IMAGEN_VERTEX`, `MODELO_VEO_VERTEX`, `MODELO_LYRIA`, `MODELO_GEMINI_TTS` y `MODELO_CHIRP3`, con su costo por unidad, en un script SQL nuevo;
    - elegir las 3 voces (`VOZ_1` a `VOZ_3`, D127).
    - Mientras tanto, los medios siguen apagados en Ajustes › Medios: con los nombres de relleno, la llamada real fallaría.
  - **Presupuesto en soles:** la cuenta de facturación está en soles, así que el presupuesto es de S/ 136 al mes (unos US$40), con alertas al 50, 90 y 100% y sin pausar nada. Cuenta el gasto ya descontando los créditos de bienvenida, que vencen el 16 de marzo de 2027.
  - **El proyecto se llama «My First Project», no «agencia-agentes».** No cambia nada: los scripts usan el ID que les das.
  - **Instagram:** el token ya está en Secret Manager. Falta correr `10_jobs.sh` con `IG_USER_ID` y `FB_PAGE_ID`. Como ya existe `markana-instagram`, `PUBLICAR_REAL` queda en `true` solo.
  - **I0** (precios) espera, por decisión del dueño.


- **D155. Modelos de Google para los medios (`016_modelos_google.sql`, 15 de diciembre).** Sale de lo que Claude for Chrome leyó en la consola de Vertex AI. Corre en las dos bases. Los interruptores siguen apagados.
  - **Imagen: Gemini 2.5 Flash Image** (`vertex_gemini_imagen`, `gemini-2.5-flash-image`). Imagen 3 y 4 se retiraron el 30 de junio de 2026 y Google manda a migrar a este modelo. Es un proveedor nuevo con su adaptador (`vertexGeminiImagen`):
    - usa `generateContent` en la región `global` (`GEMINI_REGION` la cambia);
    - la referencia del producto va como imagen de entrada; el 4:5 sale directo, sin recortar;
    - el negativo de la marca va al final del texto («Avoid: …»), porque este modelo no tiene `negativePrompt`.
    - Se cobra por tokens: 1290 tokens de salida por imagen, unos US$0,039. Se guarda como costo por imagen. **Por confirmar** con la primera factura: Chrome no vio ese precio.
    - `vertex_imagen` queda inactivo (con su último ID y US$0,04), por si Google lo reabre.
  - **Video: Veo 3.1** (`veo-3.1-generate-001`), sin audio, US$0,20 por segundo. Clips de 4, 6 u 8 s: uno de 8 s cuesta US$1,60. **Por confirmar:**
    - la consola muestra «$0,20 / 1 count» y la ficha dice «Pay-as-you-go: Not supported». Una sola generación de prueba lo aclara.
    - Veo 3.1 Fast (US$0,08 a 0,10 por segundo) y Lite (US$0,03 a 0,05) serían más baratos, pero Chrome no anotó sus IDs.
  - **Música: Lyria 2** (`lyria-002`), US$0,06 por pista de hasta 32,8 s. Solo existe en la región `global`: el adaptador ya no usa `VERTEX_REGION` sino `LYRIA_REGION` (por defecto `global`, con el host `aiplatform.googleapis.com`).
  - **Voz: Chirp 3 HD** (`google_tts_chirp3`), US$0,00003 por carácter; el primer millón de caracteres al mes es gratis. Es el principal y queda sin respaldo.
    - Gemini-TTS no tiene `es-US`: solo `es-ES` es estable, y `es-419` y `es-MX` están en vista previa. Queda inactivo con su ID (`gemini-2.5-flash-tts`) y sin costo. Podría volver con `es-419` (corrección 8 de CLAUDE.md).
    - Voces iniciales, solo si seguían con `VOZ_1` a `VOZ_3`: narradora `es-US-Chirp3-HD-Kore`, barista `es-US-Chirp3-HD-Puck` y cliente `es-US-Chirp3-HD-Leda`. Se cambian y se escuchan en Ajustes › Voces, que ahora sugiere 16 de las 30 voces es-US.
  - **Arreglo:** `costo_unidad_usd` era `numeric(8,4)`, así que los US$0,00003 de Chirp 3 HD se guardaban como 0 y el gasto de voz no sumaba. Pasa a `numeric(12,8)`. El panel muestra «US$0.00003 por carácter» en vez de «US$0.0000».
  - `14_referencias.sh` con `ENCENDER_VERTEX=1` ahora enciende `vertex_gemini_imagen` y `vertex_veo`.
  - Para aplicarlo en la nube: `08_db_scripts.sh` corre solo los scripts SQL nuevos. Después se encienden los medios en Ajustes › Medios.
  - **Aplicado en la nube (15 de diciembre, Claude for Chrome en Cloud Shell):** `08_db_scripts.sh` aplicó el 016 en `markana` y en `consultora` sin ✗. Los builds de `desplegar-main` de 7a56b0c y 41b9f77 salieron en SUCCESS. Ajustes › Medios muestra Gemini 2.5 Flash Image a US$0.0390 por imagen, Veo 3.1 a US$0.2000 por segundo, Chirp 3 HD a US$0.00003 por carácter y Lyria a US$0.0600, todo apagado. Ajustes › Voces muestra Kore, Puck y Leda (es-US). Los arreglos que Chrome hizo a mano en Cloud Shell (D153) quedaron en `git stash` (`arreglos-locales-15dic`): `main` ya los trae.
  - **Publicación real lista (15 de diciembre, lo informó el dueño):** `10_jobs.sh` ya corrió con `IG_USER_ID` y `FB_PAGE_ID`, así que los trabajos de Markana publican de verdad en Instagram (`@markana_cafe`) y Facebook. El pendiente de D153 y D154 queda cerrado. Las piezas siguen saliendo solo cuando el dueño las aprueba.
  - **Prueba de voces en la nube (15 de diciembre, Claude for Chrome):** las 3 muestras de Chirp 3 HD llegaron en 10 a 30 s, de 7 a 7,6 s cada una, por US$0,01 en total. Kore y Leda son voces de mujer y Puck de hombre. Falta que el dueño las escuche. El video no se probó: no hay piezas en ninguna semana porque el plan todavía no corrió en la nube. Con el video apagado, el plan no propone piezas de video (HU-29 CA3); por eso el video queda encendido con un límite de US$4 para el plan del lunes 21 a las 7:00.

- **D156. Las redes de Markana se registran con SQL (`017_cuentas_sociales_markana.sql`, 15 de diciembre).** En la nube, Ajustes › Redes estaba vacío. Ningún script llenaba `cuentas_sociales`: el plan original (7.1, punto 4) lo dejaba como un insert a mano, y en local lo hacían las pruebas. Sin redes, el plan semanal no tiene a qué red mandar las piezas.
  - El 017 corre solo en la base `markana` y agrega Instagram (`@markana_cafe`, secreto `markana-instagram`) y Facebook («Markana Café», secreto `markana-facebook`). Las dos tienen `publica_auto = true`: al aprobar una pieza, se publica sola.
  - Los ids de Meta no van en la tabla: llegan por `IG_USER_ID` y `FB_PAGE_ID` (`10_jobs.sh`).
  - Solo agrega una red si no tiene ninguna cuenta, así que no pisa lo que ya cargaste. LinkedIn queda fuera hasta que se use.
  - Para la nube: `git pull` y `08_db_scripts.sh` en Cloud Shell. Una prueba nueva (`apps/worker/test/db/cuentas.test.ts`) lo comprueba.

- **D157. Los skills de los agentes también se cargan en Cloud SQL (`08_db_scripts.sh`, 15 de diciembre).** «Generar plan» fallaba en la nube. El trabajo `markana-plan` (ejecución `markana-plan-ncjzj`) se detenía al instante con «El agente director no tiene skill: corre npm run skills:cargar». Lo diagnosticó otra sesión de Claude Code.
  - **Causa:** `skill_versiones` no la llena ningún script de `db/sql/`. Solo `npm run skills:cargar`, que escribe en la base de Docker. `08_db_scripts.sh` llevaba a la nube los scripts SQL pero no los skills, y en local nunca se notó.
  - **Arreglo:**
    - `scripts/cargar-skills.mjs --sql` imprime el mismo SQL sin mandarlo a Docker.
    - `08_db_scripts.sh` termina enviándolo a cada base por el proxy, en una transacción. Solo crea versión nueva del agente cuyo `SKILL.md` cambió, así que repetir el 08 es seguro y, de paso, sube los skills editados.
    - Necesita Node, que Cloud Shell ya trae.
  - **Pruebas:**
    - `test/infra.test.ts`: los 10 skills llegan a las dos bases después de los scripts, y el 08 dice qué versiones son nuevas.
    - `apps/worker/test/db/skills-nube.test.ts`: en una base sin skills carga los 10 en v1, y repetido no crea nada.
  - **Para la nube:** `git pull` y `08_db_scripts.sh` en Cloud Shell. Después, otra vez «Generar plan». Si sale otro error, sus registros lo dirán (por ejemplo, la clave de OpenCode).

- **D158. Sesión de OpenCode en cada llamada a la IA (15 de diciembre).** Con los skills ya cargados (D157), el plan avanzó un paso más y falló en el Director. OpenCode respondía 400 `MissingSessionID` («Request is missing x-opencode-session») a `kimi-k3.1-pro` y también al respaldo `glm-5.3` (ejecución `markana-plan-kdz2q`). Lo diagnosticó otra sesión de Claude Code. La documentación del plan Go dice que ese encabezado es obligatorio y pide que el cliente se identifique.
  - **Decisión del dueño:** seguir con el plan Go y no pasar al pago por uso. Riesgo aceptado: Go está pensado para agentes de programación y OpenCode vigila el uso, así que podría limitar la cuenta. Si pasa, la alternativa documentada es el pago por uso, con una clave de un workspace con créditos.
  - **`apps/worker/src/ia.ts`:** cada pedido manda `x-opencode-session` y `User-Agent: markana-agencia/1.0`, en los dos formatos (OpenAI y Anthropic).
  - **La sesión:** `ses_<ejecución>_<agente>`, que arma `llamarAgente` (`especialista.ts`). Así los turnos del Director, los reintentos y el modelo de respaldo cuentan como la misma conversación, y cada especialista tiene la suya. Un pedido sin sesión propia usa una por proceso y agente.
  - **Pendiente sin urgencia:** la ruta sigue siendo `v1/chat/completions`. La documentación muestra `/openai/v1/chat/completions`, pero la ruta actual responde (el error era de sesión, no «no encontrado»). Si un día deja de responder, se cambia `modelos_ia.ruta_api` con SQL, sin tocar el código.
  - **Pruebas:** en `worker.test.ts`, los dos encabezados en los dos formatos; en `plan-semanal.test.ts`, que cada agente usa la sesión de su ejecución.
  - **Despliegue:** sale solo con el activador `desplegar-main` al llegar a `main`. Después, otra vez «Generar plan».
- **D159. Respuestas cortadas por el límite de tokens y tiempos más largos (15 de diciembre).** Con la sesión ya enviada (D158), los modelos respondieron, pero el plan falló dos veces (ejecución `markana-plan-qfxvg`). Una consulta de solo lectura a `pasos_ejecucion` mostró la causa: los modelos que razonan gastaban los 4.000 tokens de salida al pensar. El Estratega de canales devolvía respuestas vacías con `glm-5.3` y con el respaldo `kimi-k3`. El Director llegaba justo a 4.000 tokens y su JSON quedaba cortado («La respuesta no trae un objeto JSON») o mal cerrado, porque copiaba entera la respuesta del Investigador dentro de la tarea. El Investigador, el Copywriter, el Director de arte y el Productor de video también llegaban a 4.000.
  - **Decisión del dueño:** subir a 16.000 el máximo de tokens de salida de los 10 agentes, en Ajustes del panel en la nube (no es un script).
  - **`apps/worker/src/ia.ts`:** una respuesta cortada por el límite (`finish_reason: length` u `stop_reason: max_tokens`) ahora es un error, «se cortó al llegar al límite de N tokens de salida», y no un texto a medias: se reintenta y pasa al respaldo. El tiempo máximo por llamada sale de `IA_TIEMPO_MAX_MS` (5 minutos por defecto; antes, 120 s fijos), y al pasarlo el error dice cuántos segundos esperó.
  - **`especialista.ts`:** si el paso sale bien con el respaldo, guarda en `pasos_ejecucion.error` por qué falló el principal («El principal falló: …»). Antes se perdía. El Registro del panel lo muestra en ese paso.
  - **`orquestador.ts`:** el protocolo pide al Director tareas breves, sin copiar completa la respuesta de otro especialista, y escapar comillas y saltos de línea dentro del JSON.
  - **`10_jobs.sh` y `20_consultora.sh`:** `plan` y `rehacer` pasan de 30 a 60 minutos (el último intento llevaba 16 minutos sin terminar). El despliegue automático solo cambia la imagen, así que en los trabajos que ya existen el tiempo se cambia una vez con `gcloud run jobs update markana-plan --task-timeout=60m` (y lo mismo para `markana-rehacer`).
  - **Pruebas:** en `worker.test.ts`, el corte por tokens en los dos formatos, el tiempo máximo y su variable, y el protocolo; en `plan-semanal.test.ts`, el motivo del respaldo guardado en el paso; en `test/infra.test.ts`, los 60 minutos.
- **D160. El Director puede escribir hasta 32.000 tokens (parche, 15 de diciembre).** Con D159 desplegado, el plan llegó al final (ejecución `markana-plan-h56p5`, 38 minutos), pero el Director no pudo entregar el plan: `kimi-k3.1-pro` se cortó dos veces en 16.000 tokens y el respaldo `glm-5.3` también. El JSON final reescribe 5 a 10 piezas con su texto, `arte`, `guion`, `audio` y `montaje`, más lo que el modelo usa para razonar. Cloud Run reintentó el plan desde cero.
  - **Decisión del dueño:** el parche, no el arreglo de fondo. El arreglo de fondo, pendiente, es que el Director entregue solo el esqueleto de cada pieza y que el worker pida a cada especialista su parte, pieza por pieza.
  - **Panel (`lib/agentes.ts` y Ajustes › Agentes):** los tokens de salida van de 256 a 32.000 (antes, 16.000). El dueño sube solo al Director.
  - **`apps/worker/src/ia.ts`:** el tiempo de cada llamada crece con el límite de tokens del agente: 20 ms por token (50 por segundo; `kimi-k3.1-pro` escribió unos 70), nunca menos de `IA_TIEMPO_MAX_MS` (5 minutos). 16.000 tokens dan 5 minutos y 20 s; 32.000, 10 minutos y 40 s.
  - **`10_jobs.sh` y `20_consultora.sh`:** `plan` y `rehacer` pasan de 60 a 90 minutos. Si el Director agota sus 3 intentos finales de casi 11 minutos, 60 no alcanzan. En los trabajos que ya existen se cambia una vez con `gcloud run jobs update markana-plan --task-timeout=90m` (y `markana-rehacer`).
  - **Riesgo:** no está confirmado que `kimi-k3.1-pro` acepte 32.000 tokens de salida en el plan Go. Si no, responderá 400 y se verá en el Registro.
  - **Pruebas:** en `worker.test.ts`, el tiempo que crece con los tokens; en `c2c.test.ts`, el nuevo tope de 32.000; en `test/infra.test.ts`, los 90 minutos.
  - **Plan caído a los 100 minutos, no a los 45 (ajuste de D160).** El worker (`MINUTOS_EJECUCION_CAIDA` en `plan-semanal.ts`) y el panel (`MINUTOS_CAIDA` en `lib/ejecuciones.ts`) daban por caído un plan con más de 45 minutos en curso, pensado para trabajos de 30. Con trabajos de 60 (D159) y 90 minutos, un plan sano dejaba de verse «generando» en la Semana y otro «Generar plan» (o el del lunes) lo marcaba con error y corrían dos a la vez. Ahora son 100 minutos en los dos.
- **D161. El plan se arma pieza por pieza (J1, el arreglo de fondo de D160).** El Director ya no reescribe el plan entero en un solo JSON. Decide qué se publica y el worker arma cada pieza con los especialistas. Plan en `docs/plan_j1_j2.md`.
  - **Etapa 1, el esqueleto (`orquestador.ts`, `correrDirector`).** El Director conversa solo con el Investigador y el Estratega (`EQUIPO_ESQUELETO`). Entrega por pieza la ficha (fecha, hora, combinación, red, formato, redes extra sin texto, motivo, contexto, objetivo, idea, modo de fuente y referencias) y un `encargo` de una o dos frases.
    - `validarEsqueleto` (en `piezas.ts`) revisa lo mismo que el plan de antes: de 5 a 10 piezas, dentro de los 7 días, al menos 3 combinaciones y las fechas de relevancia 5.
    - **Cambio de comportamiento:** con el video apagado, un esqueleto con video vuelve al Director para que lo corrija. Antes, el worker descartaba esas piezas en silencio.
    - Si el Director manda textos o partes igual, se ignoran.
    - El esqueleto queda en `ejecuciones.esqueleto`.
  - **Etapa 2, cada pieza (nuevo `plan-por-piezas.ts`).** Según la combinación, el worker llama en orden a:
    - el Copywriter, siempre; en `solo_video` escribe un caption de una línea, y también escribe el texto de cada red extra en `redes_extra`, campo nuevo en su skill;
    - el Director de arte, en imagen y carrusel;
    - en video, el Productor de video, el Director de arte, el Productor de audio y el Editor de video.

    Con `foto_tal_cual` solo trabaja el Copywriter. Cada uno recibe la ficha, el encargo y lo que ya entregaron los anteriores para esa pieza. Su JSON se valida con su esquema:
    - Copywriter: texto de 1 a 2200 caracteres.
    - Director de arte: al menos un prompt; un carrusel lleva de 3 a 10.
    - Productor de video: al menos una escena y, si dice la duración, de 10 a 15 segundos.
    - Productor de audio y Editor de video: un objeto.

    Si no valida, se le pide una corrección en la misma conversación. Si tampoco sirve, o el agente no responde ni con el respaldo, la pieza se descarta con el motivo.
  - **Etapa 3, la revisión.** El Director revisa cada pieza armada con su lista (las reglas de marca de siempre). Responde `{"ok": true}` o `{"cambios": [{"agente", "instruccion"}], "alerta"}`.
    - Hay una sola ronda: cada especialista nombrado rehace su parte con la instrucción y su entrega anterior, y el Director revisa otra vez.
    - Si sigue sin aprobar, o la revisión falla, la pieza se guarda con la alerta.
    - El skill del Director cambia: «Cómo trabajas» en 3 etapas, «Revisión de cada pieza», «Respuesta del plan semanal: el esqueleto» y, aparte, «Respuesta del modo rehacer» con la pieza completa, que rehacer y comentar el plan siguen usando.
  - **Antes de los especialistas.** Si a la ficha le falta motivo, contexto o la foto de `foto_tal_cual`, vuelve una vez al Estratega (`corregirFicha`, en lugar de `corregirPieza`). Lo que pide la combinación (prompts, escenas) ya lo revisan los esquemas de la etapa 2.
  - **Guardado pieza por pieza.** Cada pieza pasa por `corregirEstilo` y se guarda en borrador con su `orden_plan`, sin una transacción final. Enseguida genera sus medios (`prepararMedios`, nuevo en `medios/piezas.ts`).
    - Los avisos de medios se juntan al final en uno solo (`avisarMedios`).
    - La alerta de la revisión se suma a la de los medios, sin pisarla.
    - Un error en una pieza la descarta y el plan sigue. Con 0 piezas, la ejecución queda en error.
  - **Reanudar.** Cloud Run pone `CLOUD_RUN_TASK_ATTEMPT` en cada intento (nueva en `VARIABLES_TAREA`). Con 1 o más, el worker retoma el plan en curso.
    - Si la ejecución ya tiene esqueleto, no vuelve a llamar al Analista ni al Director de la etapa 1 y salta las piezas que ya tienen su `orden_plan`. Lo mismo pasa con `EJECUCION_ID` cuando el panel relanza.
    - El índice único `(ejecucion_id, orden_plan)` evita duplicados.
    - Sin reintento, un plan en curso sigue bloqueando otro (HU-04 CA4).
  - **Tokens.** Ninguna llamada de las etapas 2 y 3 pide más de 8.000 tokens (`TOPE_TOKENS_PIEZA`), aunque el agente tenga más en Ajustes › Agentes.
    - **Se aparta del plan:** el esqueleto del Director usa el límite configurado, porque los modelos que razonan gastan tokens de salida pensando. Un esqueleto de 10 piezas pesa unos 3.000; se puede bajar al Director a 12.000.
  - **Tiempo.** Los trabajos `plan` y `rehacer` quedan en 90 minutos, sin volver a 60 como sugería el plan. Ahora hay más llamadas cortas (unas 22 para 6 piezas de imagen y más con video) y los medios se generan dentro del mismo trabajo. Se revisará con el Registro del primer plan real.
  - **Base:** `018_plan_por_piezas.sql` (corre en las dos bases) agrega `ejecuciones.esqueleto jsonb` y `piezas.orden_plan` (de 1 a 10, con su índice único). Los permisos de tabla de 004 cubren las columnas nuevas.
  - **Pruebas:**
    - Unidad, en `plan-por-piezas.test.ts`: `validarEsqueleto`, `fallosDeFicha`, el orden de especialistas por combinación, el esquema de cada especialista, la revisión, `armar` y el tope de tokens.
    - Con base, en `plan-semanal.test.ts`: el esqueleto guardado sin textos, el orden de un video con lo que recibe cada uno, la pieza cuyo especialista no responde, todas fallidas, los cambios aprobados o con alerta, el reintento sin duplicar ni volver a pagar, `EJECUCION_ID` con esqueleto, el tope de 8.000 y el video apagado.
    - En `test/ayuda.ts`, `equipoPlan(plan)` graba al equipo: el Director entrega el esqueleto y aprueba, y cada especialista devuelve la parte de la pieza que le piden («Pieza N de M»).
    - Las pruebas que contaban llamadas o correcciones se ajustaron al nuevo flujo; ninguna se borró. Sigue pendiente J1b (`rehacer` y comentar el plan con el mismo esquema).
  - **En la nube:** el despliegue automático cambia la imagen del worker. Hay que correr `bash infra/08_db_scripts.sh` apenas termine, para aplicar `018` y cargar los skills nuevos del Director y el Copywriter. Sin `018`, el plan falla al guardar el esqueleto.
- **D162. Medios en vivo en la Agencia de Marketing (J2).** Mientras se genera una imagen, un video, una voz o una música, la sala ya no se ve quieta. Plan en `docs/plan_j1_j2.md`.
  - **Base (`019_medios_en_vivo.sql`, corre en las dos bases):**
    - **Columna nueva:** `medios_generados.terminado_en`.
    - **Se aparta del plan:** la pone un trigger `before` de la base cuando el estado pasa a `ok` o `error`, no el worker. Así ningún generador (imagen, clip, voz, música, simulado o real) tiene que acordarse, y el worker no cambia. Los medios que ya habían terminado quedan con su hora de creación.
    - **Aviso:** un trigger `after insert or update of estado` llama a `pg_notify('medios', …)` con `id`, `pieza_id`, `ejecucion_id` (de la pieza), la idea (120 letras), `tipo`, `rol`, el nombre del proveedor, `estado`, `costo_usd`, `error` (200 letras), `creado_en` y `terminado_en`. Así el panel pinta el cambio sin otra consulta.
    - **Permisos:** no hacen falta nuevos, porque los de lectura de `panel_*` ya estaban en 004 y 005.
  - **Canal en vivo:** `lib/en-vivo.ts` escucha también `medios` y reparte el evento `medio`; `lib/en-vivo-cliente.ts` lo recibe. Cada marca sigue con su propia conexión y su propio usuario.
  - **Foto inicial:** `fotoAgencia` (`lib/agencia.ts`) trae los medios de las piezas de la ejecución que se mira (`mediosDeEjecucion`).
  - **Lógica (`lib/vista-agencia.ts`):**
    - estado nuevo `generando`, con el mismo verde y pulso que «Pensando», y la etiqueta en palabras;
    - quién genera cada medio (`AGENTE_DE_MEDIO`): la imagen, el Director de arte; el video, el Productor de video; la voz y la música, el Productor de audio;
    - funciones `aplicarMedio`, `resumenMedios`, `textoEstadoMedio`, `anuncioMedios` y `programaMedios`, esta última para la repetición.
  - **Pantalla:**
    - el agente dice «Generando imagen» (o video, voz, música) en la lista del equipo, en su etiqueta de la sala 3D y en el detalle;
    - **se aparta del plan:** en lugar de un ícono sobre el escritorio, va el texto en la etiqueta, que se lee igual con y sin 3D.
  - **Panel «Medios en curso»** (`components/agencia/medios-en-curso.tsx`), bajo el detalle del agente, solo cuando la ejecución tiene medios:
    - arriba, el total: listos, en curso, con error y gasto;
    - por cada medio, una fila con el tipo, el proveedor, la pieza (enlace) y el estado: «Generando… 12 s», «Lista en 12 s · US$0.0390» o «Error: motivo»;
    - el resumen se anuncia con `aria-live="polite"`.
  - **Repetición:** también reproduce los medios a 10x, con sus horas de inicio y de fin.
  - **Alcance:** se siguen los medios de las piezas de la ejecución que se mira:
    - en el plan semanal;
    - en «Pedir alternativas» (`rehacer`), porque sus piezas nuevas son de esa ejecución.
    - **No se ven:** los de `montaje` (rehace el video de una pieza de otra ejecución) ni los de `muestra_voz` (sin pieza).
  - **Pruebas:**
    - Unidad (`agencia.test.ts`): el agente de cada medio, los estados con medios, `aplicarMedio`, el resumen, los textos, el anuncio y la repetición.
    - Con base (`c3.test.ts`): el aviso al crear y al cambiar de estado, en menos de 2 s; `terminado_en`, que no se mueve si el cambio no toca el estado; el error con su motivo; la foto con los medios de la ejecución, y que los de la consultora no llegan a Markana.
    - Playwright (`c3.spec.ts`, a 1440 y 390 px): «Generando imagen» con su fila que pasa a «Lista» con su costo, el error de un video, la foto inicial, la vista sin WebGL y la repetición.
- **D163. La música de Lyria se pide en inglés (15 de diciembre).** En el primer plan que terminó bien (ejecución `markana-plan-n6b6t`, antes de J1), Lyria respondió 400 las dos veces: «Unsupported language detected. Please use one of the supported languages: en». El Productor de audio escribía el prompt de la música en español.
  - **Skill del Productor de audio:** el prompt de la música va en inglés, con un ejemplo; las voces y sus estilos siguen en español. Hay que cargarlo en la nube con `bash infra/08_db_scripts.sh`.
  - **`apps/worker/src/audio/idioma.ts` (nuevo):** `pareceIngles`, una revisión sin red. No pasa un texto con acentos, ñ, ¿ o ¡, ni uno con más palabras típicas del español que del inglés. Las palabras de los dos idiomas («a», «no», «jazz», «cafe») no cuentan.
  - **`plan-por-piezas.ts` (J1):** si la parte del Productor de audio trae la música en otro idioma, se le pide la corrección en la misma conversación, como a los demás especialistas. Su tarea ya dice que la música va en inglés.
  - **`audio/google.ts`:** como última barrera (por ejemplo, «Otra música» sobre una pieza vieja), Lyria no se llama con un prompt que no está en inglés, y el error lo dice: «Vertex AI Lyria solo acepta el prompt de la música en inglés, y este no lo está: …».
  - **Pruebas:** `idioma.test.ts` (unidad): `pareceIngles`, la corrección del Productor de audio y que Lyria no llama a Vertex con un prompt en español.
- **D164. Lyria con una semilla distinta en cada llamada (16 de diciembre).** Con la música ya en inglés (D163), Lyria compuso bien en el plan de las 19:08, pero en la pieza `a8f3f822` bloqueó su propia música dos veces: «All responses were blocked by recitation checks. Please modify your prompt and try again». Lyria descarta lo que compone si se parece demasiado a una obra existente. El worker reintentaba con el mismo pedido y sin semilla, así que el segundo intento repetía la pista bloqueada.
  - **Prueba real (una pista, unos US$ 0,06):** el mismo prompt bloqueado, con `seed` y sin `sample_count`, respondió 200 en 33 s con una pista. No se pudo leer la documentación de Lyria desde Claude Code (sin permiso para abrir páginas en este modo), así que no se usa `seed` junto con `sample_count`.
  - **`audio/google.ts`:** cada llamada lleva una semilla al azar (de 1 a 2^31 - 1) y `parameters` va vacío. Si Lyria bloquea por «recitation», prueba una vez más con otra semilla antes de dar el error (`INTENTOS_LYRIA_RECITACION`, 2). Los otros errores no se reintentan ahí. Con los 2 intentos por proveedor de `audio/index.ts`, una pista puede llegar a 4 llamadas.
  - **Arreglo de una prueba de D163:** «Lyria: siempre instrumental» (`audio-editor.test.ts`) usaba un prompt en español y la barrera de D163 la rompía. No se vio porque ese archivo necesita `espeak-ng` y no corre en Windows. Ahora usa un prompt en inglés y revisa la semilla. Sigue sin correrse en Windows.
  - **Pendiente:** «Otra música» sobre una pieza anterior a D163 reusa su prompt en español y la barrera la frena. Falta pedirle al Productor de audio que lo reescriba en inglés.
  - **Pruebas:** en `idioma.test.ts`, la semilla distinta y sin `sample_count`, el reintento por «recitation» con otra semilla, el error tras 2 bloqueos, que otro error no se reintenta y el rango de la semilla.
- **D165. «Otra música» pasa a inglés la música de las piezas viejas (16 de diciembre).** Las piezas de antes de D163 guardan el prompt de la música en español, «Otra música» lo reusa y la barrera de D163 lo frena (pieza `92d54f2d`, 19:46).
  - **`montaje.ts`, `musicaEnIngles`:** si el prompt (de `audio.musica` o, si falta, del guion del Productor de video) no está en inglés, el Productor de audio lo reescribe en inglés con el mismo género, instrumentos, bpm, ánimo y duración, sin nombrar canciones, villancicos ni artistas. Si la respuesta no sirve, se le pide una corrección (2 intentos). Queda como un paso de la ejecución del montaje.
  - **La pieza se guarda con el prompt nuevo** (`piezas.guion_video`), así la próxima «Otra música» no vuelve a traducir. El Productor de audio se carga solo cuando hace falta.
  - **Pruebas:** `montaje-musica.test.ts` (unidad, con una base y una IA falsas): sin cambios si ya está en inglés, la traducción que conserva la duración, la corrección, el error tras 2 intentos, la música que solo estaba en el guion y el Productor de audio apagado.
- **D166. Imágenes y videos con calidad profesional (16 de diciembre).** El dueño pidió que se vean profesionales. Se revisaron 3 imágenes del plan de las 19:08 y los prompts de sus medios: dos se veían bien, pero una mostraba un carrito que no es el de la marca con el logo dibujado por la IA y mal escrito («Marhana Cafe»).
  - **Causa:** cada pieza mandaba una sola referencia, la primera de su lista, aunque el prompt pidiera otra. En esa pieza la primera era el logo, y Gemini recibía «el producto debe verse exactamente como la referencia». Además, los prompts nombraban las referencias por su código, el skill pedía «foto de celular bien tomada» y los videos pedían a Veo la tarjeta final con el logo, que el editor ya monta.
  - **`medios/referencias.ts` (nuevo):** `referenciasDePrompt` da a cada prompt las referencias que nombra, en orden (hasta 3 en imagen, 1 en video), nunca un logo ni un patrón. Si no nombra ninguna, va el primer producto o empaque; con `foto_subida`, la foto del dueño va primero. En el texto, cada código pasa a «reference image N» y los que no se mandan se quitan. `pideCierreOLogo` detecta la tarjeta final o el logo pedidos a la IA, sin confundir «no logo».
  - **`medios/piezas.ts`:** cada imagen y cada clip piden sus referencias (`medios_generados.referencias` guarda solo las usadas). Las escenas de cierre o logo se saltan, y el guion que llega al editor queda alineado para que el texto en pantalla siga con su clip.
  - **`medios/vertex.ts`:** Gemini recibe todas las referencias del prompt, en orden. Veo 3 pide `resolution: 1080p` (`VEO_RESOLUCION` lo cambia). Prueba real: `veo-3.1-generate-001` en 9:16, 4 s, devolvió 1080x1920 en 70 s. Falta confirmar en la facturación si 1080p cuesta más que los US$ 0,20 por segundo de `proveedores_medios`.
  - **`plan-por-piezas.ts` (J1):** si el Director de arte pide el logo o la tarjeta de cierre, o el Productor de video pone el cierre como escena, se les pide la corrección.
  - **Skills:** el Director de arte pide fotografía comercial de bebidas (cámara y lente, poco foco al fondo, luz natural suave y difusa, utilería y aire para el texto), nombra las referencias que usa y nunca escribe el cierre. El Productor de video deja el cierre en `cierre`, no como escena. `CLAUDE.md` cambia la regla y el ejemplo de prompt. Hay que cargarlos con `bash infra/08_db_scripts.sh`.
  - **Pruebas:** `referencias.test.ts` (unidad): la referencia que nombra el prompt y no el logo, varias en orden, el máximo, la de respaldo, la foto del dueño, el texto reescrito, `pideCierreOLogo`, las escenas sin cierre, las correcciones de J1, Gemini con 2 referencias y Veo en 1080p. `medios.test.ts` y `adaptadores.test.ts` se ajustaron (`indice` y `resolution`); `adaptadores.test.ts` sigue sin correr en Windows.
- **D167. Un comentario al generar el plan (16 de diciembre).** El dueño quiere escribir qué espera del plan de la semana al pulsar «Generar plan».
  - **Base (`020_comentario_plan.sql`, en las dos bases):** `ejecuciones.comentario`, opcional, de 1 a 1000 caracteres. El plan automático del lunes no lo lleva. Los permisos de 004 alcanzan: el panel inserta la ejecución.
  - **Panel:** en la confirmación de Generar plan, debajo de las redes, el campo «¿Qué esperas de este plan? (opcional)» con su contador; con más de 1000 caracteres lo dice y no deja generar. `lib/comentario-plan.ts` (`leerComentarioPlan`) lo valida para la pantalla y para la API: vacío o solo espacios es null; lo que no es texto o pasa de 1000, error 400 `COMENTARIO_INVALIDO`. `POST /api/{marca}/ejecuciones` acepta `"comentario"`.
  - **Worker (`plan-semanal.ts`, `textoComentarioDueno`):** el pedido del esqueleto al Director cita el comentario y le recuerda que las reglas de la marca mandan (si pide precios, promociones con monto o testimonios inventados, no lo hace). Al reanudar, se lee de la misma ejecución.
  - **Orden en la nube:** correr `bash infra/08_db_scripts.sh` antes o apenas se despliegue: el panel nuevo inserta la columna y el worker la lee.
  - **Pruebas:** unidad (`apps/panel/test/unidad/comentario-plan.test.ts` y `apps/worker/test/unidad/comentario-plan.test.ts`); con base, en `piezas.test.ts` (se guarda limpio, vacío es null, más de 1000 o no texto da 400 sin crear la ejecución) y en `plan-semanal.test.ts` (el Director lo recibe); Playwright en `semana.spec.ts` a 1440 y 390 px (el campo, el límite, sin scroll horizontal y el comentario guardado). Manual del panel al día.
- **D168. Medios: espera ante el 429, sin fotos de estilo ni logos copiados (16 de diciembre).** En el primer plan con D166 (iniciado a las 20:47), 3 de las 4 imágenes de un carrusel salieron con calidad de foto comercial, pero la del brindis copió el logo de los vasos (deformado en uno) y las esquinas redondeadas de la foto de estilo «brindis con tres vasos». Además, la cuarta imagen de otro carrusel (pieza `cf4feead`) falló dos veces con 429 «demasiados pedidos» en el mismo segundo, y la pieza quedó sin medios.
  - **Decisión del dueño:** vasos sin logo impreso; el logo lo pone la plantilla.
  - **429 (`medios/index.ts` y `audio/index.ts`):** un 429 no gasta un intento: se espera 30 s y, si se repite, 60 s (`ESPERAS_SATURADO_MS`), con un intento extra por cada espera. `ErrorMedios` guarda el estado HTTP (`pedirJson` lo pasa) y `esSaturado` lo reconoce. Los demás errores siguen con 2 intentos, sin esperar.
  - **Referencias (`medios/referencias.ts`, `seMandaComoImagen`):** del libro de marca solo van productos y empaques; sus fotos de estilo se describen en el prompt. Las fotos que sube el dueño sí van.
  - **Gemini (`medios/vertex.ts`):** pide copiar la forma, el material, el tamaño y los colores de cada producto, pero dejar en blanco su logo y sus textos impresos (`SIN_LOGO_IMPRESO`). `motivoSinImagen`: «el filtro de seguridad la bloqueó» solo con motivos de seguridad; `NO_IMAGE` y otros dicen su motivo entre paréntesis («no devolvió imagen (NO_IMAGE)»), y `RECITATION`, «por parecerse a una obra existente». `NO_IMAGE` del brindis salió bien al reintentar, 2 s después.
  - **Skill del Director de arte:** las fotos de estilo se describen con palabras, sin citar su ID, y los vasos y empaques salen lisos. Hay que cargarlo con `bash infra/08_db_scripts.sh` (en Cloud Shell, después de `git pull`).
  - **Pruebas:** `saturado.test.ts` (unidad): el 429 por su estado, la espera de 30 s sin gastar intento, las 2 esperas y la rendición, otro error sin espera y los motivos de Gemini. En `referencias.test.ts`, las fotos de estilo fuera y las del dueño dentro, y el texto de los vasos lisos.
- **D169. Fotos del dueño con su diseño impreso y ElevenLabs en la nube (16 de diciembre).** El dueño quiere subir una foto de su vaso impreso «Markana Café» como referencia y usar voces de personas reales.
  - **Fotos del dueño (`medios/vertex.ts`, `textoReferencias`):** D168 pedía a Gemini dejar en blanco lo impreso de todas las referencias, también de las fotos subidas. Ahora las del libro de marca (`marca/...`) siguen lisas y las del dueño (`subidas/...`, `esFotoDelDueno`) conservan su diseño, logo y texto impresos (`CON_DISENO_IMPRESO`). Con varias, cada regla nombra sus referencias. Riesgo aceptado: al recrear el vaso en otra escena, Gemini puede deformar el texto impreso; la foto tal cual no lo deforma.
  - **Skill del Director de arte:** las fotos subidas son productos reales: se citan por su ID, se respeta su diseño y se lee su nota.
  - **ElevenLabs:** el adaptador ya existía (D107), pero no estaba conectado en la nube.
    - `021_elevenlabs.sql` (en las dos bases): modelo `eleven_multilingual_v2` (antes, el marcador `MODELO_ELEVENLABS`, que Ajustes › Voces marcaba como «falta el ID del modelo»).
    - `07_secretos.sh` pide `markana-elevenlabs-key` (opcional; solo la lee `sa-worker-markana`).
    - `10_jobs.sh` la monta como `MARKANA_ELEVENLABS_KEY` en `plan` y `rehacer` (Otra voz, Otra música y la muestra de voz corren en `rehacer`), solo si el secreto existe. En los trabajos que ya existen se agrega con `gcloud run jobs update markana-plan --update-secrets=MARKANA_ELEVENLABS_KEY=markana-elevenlabs-key:latest` (y `markana-rehacer`). No correr `10_jobs.sh` sin `ETIQUETA`: por defecto vuelve a la imagen `worker:v1`.
    - Voz real: solo con permiso por escrito de la persona. Se clona en ElevenLabs y su ID se pone en Ajustes › Voces, con el proveedor ElevenLabs.
  - **Pruebas:** en `referencias.test.ts`, la ruta del dueño, el texto con una referencia de cada tipo y mezcladas, y la variable `MARKANA_ELEVENLABS_KEY`; en `test/infra.test.ts`, la nueva clave opcional de `07`.
- **D170. «Mis voces»: los IDs de voz con nombre (16 de diciembre).** ElevenLabs identifica cada voz con un código (por ejemplo, el de una voz clonada) y Ajustes › Voces mostraba ese ID en cada papel. El dueño pidió guardar los IDs en la base y ver solo un nombre, como «Voz Christian Columbus».
  - **Base (`022_voces_guardadas.sql`, en las dos bases):** `voces_guardadas` (proveedor, ID de 1 a 100 caracteres, nombre de 1 a 80, nota de hasta 200). El mismo ID no se guarda dos veces por proveedor y el nombre no se repite sin importar mayúsculas. Permisos en `022_voces_guardadas_permisos_markana.sql` y `_consultora.sql`: el panel la administra y el worker la lee. Los papeles siguen guardando su voz en `voces.voz_id`.
  - **Panel (`lib/voces-guardadas.ts`):** `POST /api/{marca}/voces/guardadas`, `PATCH` y `DELETE /api/{marca}/voces/guardadas/{id}`. Una voz que usa algún papel no se borra (409 `VOZ_EN_USO`, dice cuál); los repetidos dan 409 `NOMBRE_REPETIDO` o `VOZ_REPETIDA`. `GET /voces` devuelve también `guardadas` y, en cada papel, `nombre_voz`.
  - **Pantalla (Ajustes › Voces):** el bloque «Mis voces» lista las voces por nombre, con su proveedor, su nota y «En uso: …», y permite agregar, renombrar y borrar. En cada papel, la voz se elige en una lista por su nombre (y las sugeridas de Google); «Usa: …» muestra el nombre. El ID no aparece en la pantalla; una voz en uso que no está guardada dice «Voz sin nombre: guárdala en Mis voces».
  - **Voces reales:** solo con el permiso de la persona; la pantalla lo recuerda.
  - **Orden en la nube:** primero `022` con `bash infra/08_db_scripts.sh` (en Cloud Shell, después de `git pull`), después el panel que lee la tabla.
  - **Pruebas:** unidad (`apps/panel/test/unidad/voces-guardadas.test.ts`: la validación y las opciones de cada papel); con base (`e3b.test.ts`: guardar, el nombre en el papel, repetidos, renombrar y no borrar en uso); Playwright (`e3b.spec.ts`, a 1440 y 390 px: guardar en Mis voces, elegir por nombre, «En uso», el ID oculto y sin scroll horizontal). Manual del panel al día.
- **D171. El menú de Markana y su cafetera (16 de diciembre).** Decisión del dueño, que manda sobre el libro de marca: por ahora Markana solo ofrece espresso doble, americano, cappuccino, latte, iced caramel latte e iced moka latte, sin frappés ni bebidas para niños, y la cafetera del carrito es una Rocket Espresso Giotto FAST.
  - **`023_menu_y_cafetera_markana.sql` (solo markana):** `marca.productos` con las 6 bebidas (sin precio: sigue «cotizar por WhatsApp»), la propuesta sin frappés y con la cafetera, y una regla de imagen para el Director de arte: la cafetera es una Rocket Espresso Giotto FAST, nunca otra marca ni modelo. Solo cambia lo que sigue como en 003, para no pisar lo que el dueño edite en Ajustes › Marca; la regla se agrega una vez.
  - **`CLAUDE.md`:** el negocio, el menú y el público sin frappés ni bebidas para niños. Los textos de ejemplo de las pruebas que hablan de frappés se dejaron: son datos de prueba.
  - **Fotos reales (las sube el dueño):** la foto del carrito del libro de marca muestra otra cafetera. Con fotos reales de la Rocket y del carrito en Biblioteca › Subir foto (modo «Generar a partir de la foto», con su nota), D169 las manda como referencia con su diseño. Conviene archivar la del libro cuando esté la real.
- **D172. «Grabar mi voz» (16 de diciembre).** El dueño quiere poder poner su voz en los videos en lugar de la voz con IA: el sistema le da el texto de cada línea, la graba y el editor la monta.
  - **Base (`024_grabar_mi_voz.sql`, en las dos bases):** `marca.voces_propias` («Grabo yo las voces») y `grabaciones_voz` (una por línea del guion: texto, archivo, tipo y bytes). `montajes.origen` admite `mi_voz`. Permisos en `024_grabar_mi_voz_permisos_*`: el panel guarda y borra, el worker lee.
  - **Panel:** en la pieza (medios), «Grabar mi voz» muestra cada línea con su texto para leerla, graba con el micrófono (MediaRecorder: webm en Chrome, mp4 en Safari; se corta a los 30 s) o sube un audio (MP3, M4A, WAV, OGG o WEBM, hasta 10 MB), y se escucha antes de guardar. `PUT` y `DELETE /api/{marca}/piezas/{id}/voz/{linea}` (el audio va al bucket en `grabaciones/<pieza>/`; grabar otra vez reemplaza y borra el anterior). «Montar con mi voz» pide todas las líneas (409 `FALTAN_GRABACIONES` si falta alguna) y lanza la tarea `montaje` con `PARTE=mi_voz`. En Ajustes › Voces, el interruptor «Grabo yo las voces» (`GET` y `PATCH /api/{marca}/voces/propias`).
  - **Worker:** `voz-propia.ts` (`usaVozPropia`, `lineasSinGrabar`, `vocesDeGrabaciones`). Con «Grabo yo las voces», el editor no genera voces con IA: el video sale con música y el aviso «Falta grabar tu voz: abre la pieza y usa «Grabar mi voz»». `montaje.ts` con `mi_voz` toma las grabaciones en el orden del guion (texto y comienzo de cada línea, duración medida con ffmpeg), conserva la música y avisa «listo con tu voz»; si falta una línea, dice cuál.
  - **Pruebas:** unidad (`voz-propia.test.ts` y `apps/panel/test/unidad/grabaciones.test.ts`); con base (`e3b.test.ts`: guardar, reemplazar, validar, borrar, pedir el montaje y el interruptor; `montaje.test.ts`: montar con la voz, la línea que falta y el plan sin voz de IA); Playwright (`e3b.spec.ts`, a 1440 y 390 px: subir la voz de cada línea, montar y el interruptor). Las de base, `montaje.test.ts` y Playwright no se corrieron en Windows. Manual del panel al día.
  - **Orden en la nube:** primero `024` (y `023`) con `bash infra/08_db_scripts.sh`, después el panel y el worker.
- **D173. Video con Kling 4 por su API oficial (16 de diciembre).** El dueño tiene una clave de la API oficial de Kling (kling.ai/dev/api-key, no de FAL) y eligió Kling 4.0 Flash como principal y Kling 4.0 como respaldo. Se compararon Flash (720p, de 3 a 20 s, US$0,094/s), 4.0 (hasta 4K, de 3 a 30 s, US$0,157/s en 720p y US$0,235/s en 1080p) y 3.0 Turbo (generación anterior, no está en FAL y en la API oficial se compra en otro paquete).
  - **API (documentación de kling.ai/document-api):** base `https://api-singapore.klingai.com`. La clave del Developer Console va tal cual como `Authorization: Bearer` (el JWT con Access Key y Secret Key es del diseño anterior). `POST /image-to-video/kling-4.0-flash` o `/image-to-video/kling-4.0` con `contents` (`prompt` y `first_frame`) y `settings` (`resolution` y `duration`). Se consulta con `GET /tasks?task_ids=<id>` hasta `succeeded`; el video está en `outputs[]` (`type: video`) y lo facturado, en `usage.output_duration`.
  - **Adaptador (`medios/kling_oficial.ts`, claves `kling_4_flash` y `kling_4`):** el modelo va en `proveedores_medios.modelo` (`kling-4.0-flash`, `kling-4.0:1080p`; tras «:», la resolución). Kling 4 no tiene `aspect_ratio` (el video sale con la proporción de la foto inicial), así que la foto se recorta al formato (864x1536 para 9:16) y se aplana sobre blanco. Tampoco tiene prompt negativo: `NEGATIVO_MARCA` va al final del prompt («Avoid: …»). Cobra el segundo exacto (`segundosCobrados`: el entero de arriba entre 3 y 20, o 3 y 30), y el costo sale de lo que Kling facturó. Sin foto de la escena no llama y lo dice. 429 con código 1101 o 1102 (sin saldo o paquete vencido) y 1300 o 1301 (política de contenido) se explican y no esperan; 429 · 1303 (demasiadas tareas a la vez) espera como D168. El audio que genera el modelo se descarta al ajustar el clip. La foto va en base64 sin prefijo `data:` (la documentación no lo precisa): se confirma con la primera pieza real.
  - **Base:** `025_kling_oficial.sql` (en las dos bases) agrega los dos proveedores con el secreto `<base>-kling-key`; `025_kling_oficial_markana.sql` pone Flash como principal y 4.0 como respaldo de video, sin tocar el interruptor ni el límite. `kling_video` (FAL) queda como estaba.
  - **Secretos:** `07_secretos.sh` pide `markana-kling-key` (opcional); `10_jobs.sh` la monta como `MARKANA_KLING_KEY` en `plan` y `rehacer` si existe. En local va en `.env.markana`. En los trabajos que ya existen: `gcloud run jobs update markana-plan --update-secrets=MARKANA_KLING_KEY=markana-kling-key:latest` (y `markana-rehacer`).
  - **Local:** `MEDIOS_MODO` pasa a `real` en `docker-compose.yml` y `.env.markana` para probar ElevenLabs y Kling; con `simulado` vuelve a no gastar.
  - **Pruebas:** unidad (`kling-oficial.test.ts` con la grabación `kling_4_flash.json`: la clave, la foto 9:16 sin transparencia, los segundos y la resolución de cada modelo, el costo facturado, sin foto, la tarea fallida, sin saldo, el 1303 y sin clave); `test/infra.test.ts`, la nueva clave opcional de `07`; `medios.test.ts` (con base), los 17 proveedores y Kling 4.0 Flash como principal de video. Las de unidad corrieron en un contenedor Linux con ffmpeg; las de base no se corrieron (reinician la base local).
  - **Orden en la nube:** primero `025` con `bash infra/08_db_scripts.sh`, después el secreto y el worker.
- **D174. Un acento ya no tumba la música (16 de diciembre).** En la nube, Lyria rechazó la música de una pieza con «solo acepta el prompt de la música en inglés», aunque el prompt estaba en inglés («Warm instrumental lo-fi, 86 bpm, acoustic guitar…»). `pareceIngles` (D163) descartaba el texto entero con un solo acento, ñ, ¿ o ¡, y los prompts nombran la marca («Markana Café») o frases como «fin de año».
  - **`audio/idioma.ts`:** cada palabra con acento o ñ cuenta como una de español, y ¿ o ¡ como una más; el prompt pasa si no hay español o si gana el inglés. «Café» y «Markana» no cuentan. Un prompt en español con una palabra en inglés sigue sin pasar. Si Lyria igual rechaza un prompt mezclado, responde 400 y el error lo dice.
  - **Pruebas:** `idioma.test.ts` (unidad): el prompt de la pieza con «Markana Café», uno con «fin de año» y prompts en español que siguen rechazados.
  - **Para las piezas que ya fallaron:** tras el despliegue, «Otra música» en la pieza la genera de nuevo.
- **D175. Higgsfield como respaldo de video de Kling (17 de diciembre).** Kling 4.0 Flash y Kling 4.0 dependen de la misma cuenta y saldo de Kling: si Kling falla o se queda sin saldo, fallan los dos. El dueño eligió Higgsfield (otra empresa, prepago desde US$5, no cobra lo que falla) como respaldo, con Seedance 2.0 (el más barato) y Kling 3.0 Turbo para elegir. Higgsfield no tiene Kling 4, Veo ni audio.
  - **API (docs.higgsfield.ai):** base `https://api.higgsfield.ai`, cabecera `Authorization: Key ID:SECRET`. Solo acepta URLs públicas: la foto se sube con `POST /files/generate-upload-url` y un `PUT` a la URL firmada (sin la clave). `POST /<endpoint>` devuelve `request_id` y `status_url`; se consulta hasta `completed` (`failed`, `nsfw` y `canceled` terminan con su motivo) y el video está en `video.url`. Guarda foto y video 7 días: `DELETE /requests/{id}` los borra al terminar.
  - **Adaptador (`medios/higgsfield.ts`, claves `higgsfield_seedance` y `higgsfield_kling3`):** el modelo es el endpoint (`bytedance/seedance-2.0/image-to-video`, `kling-video/v3.0-turbo/image-to-video`), 720p salvo que diga `:<resolución>`. Sin `aspect_ratio`: la foto se recorta al formato con `cuadroAlFormato` (pasó a `normalizar.ts`; Kling 4 la usa igual). Prohibiciones de marca en el prompt. Seedance va con `generate_audio: false`. Segundos: de 4 a 15 en Seedance y de 3 a 15 en Kling 3.0 Turbo. La clave solo va a `api.higgsfield.ai`, nunca a una `status_url` de otra dirección ni a la subida o la descarga. 403 se explica como «sin saldo o sin permiso»; 423 y 503, como modelo bloqueado; 429 espera (D168). El pedido se borra también si falla.
  - **Base:** `026_higgsfield.sql` (en las dos bases), con US$0,080/s (Seedance 2.0) y US$0,105/s (Kling 3.0 Turbo) de open.higgsfield.ai/pricing; se confirman con `POST /estimate/<endpoint>`. `026_higgsfield_markana.sql`: el respaldo de video pasa a Seedance 2.0. Kling 4.0 y Kling 3.0 Turbo quedan para elegir en Ajustes › Medios.
  - **Secretos:** `07_secretos.sh` pide `markana-higgsfield-key` («ID:SECRET», opcional); `10_jobs.sh` la monta como `MARKANA_HIGGSFIELD_KEY` en `plan` y `rehacer`. En los trabajos que existen: `gcloud run jobs update … --update-secrets=MARKANA_HIGGSFIELD_KEY=markana-higgsfield-key:latest`.
  - **Pruebas:** unidad (`higgsfield.test.ts` con `higgsfield_seedance.json`: subida sin la clave, pedido, consulta, descarga y borrado, Kling 3.0 Turbo, sin foto, nsfw y fallido, 403, 429, `status_url` ajena y clave mal escrita); `infra.test.ts` y `medios.test.ts` (19 proveedores). Las de unidad corrieron en un contenedor `node:26-slim` con ffmpeg (la imagen del worker ya no trae npm, D147); las de base no se corrieron (reinician la base local).
  - **Orden en la nube:** `026` con `08_db_scripts.sh`, la clave con `07_secretos.sh` y montarla en los trabajos.

- **D176 · Video: una espera agotada pasa al respaldo y Kling lee el estado en más formas.** En producción (rehacer del 17 dic, 05:07 UTC), Kling 4.0 (1080p) aceptó cuatro videos y ninguno terminó dentro de los 10 minutos de espera. Cada clip se pidió dos veces y el trabajo llegó a su límite de 90 minutos (Cloud Run lo cortó). No se sabe si Kling estuvo lento o si no se reconocía el estado: la documentación de `/tasks` solo se ve con navegador.
  - **Espera agotada:** `sondear` lanza `ErrorMedios` con el código nuevo `TIEMPO` (antes `FALLO`) y agrega el último estado que dio el proveedor. `generarMedio` no reintenta con el mismo proveedor ante `TIEMPO` (la tarea puede seguir corriendo y cobrándose) y pasa al respaldo (`esTiempoAgotado`).
  - **Espera de video:** de 10 a 15 minutos (90 consultas cada 10 s), para todos los proveedores de video.
  - **Kling oficial:** el id de la tarea en `id` o `task_id`; `data` de `/tasks` como lista, como objeto con `tasks`/`list`/`items` o como la tarea misma; el estado en `status` o `task_status` (`succeeded`, `succeed`, `success`, `completed` → listo; `failed`, `fail`, `error`, `canceled` → falla; lo demás sigue); el video en `outputs[]` o `task_result.videos[]`; los segundos de `usage.output_duration` o la duración del video. Si la respuesta no trae la tarea, el error de espera la muestra (150 caracteres).
  - **Pruebas:** `saturado.test.ts` (espera agotada al respaldo sin reintento, y el mensaje sin respaldo) y `kling-oficial.test.ts` (forma `data.tasks` con `succeed` y `task_result.videos`, `TIEMPO` con último estado, lectura de las variantes).

- **D177 · Las ejecuciones cortadas por tiempo se cierran solas.** El rehacer del 17 dic llegó al límite de 90 minutos y Cloud Run lo cortó; el worker no alcanzó a cerrar su ejecución, y la Agencia (que muestra primero la que está «en curso») la mostraba corriendo sin fin. Antes solo se cerraban así las de `plan_semanal`, al pedir un plan.
  - **`cerrarCaidas` (`apps/panel/lib/ejecuciones.ts`):** pasa a `error` (con `terminada_en`) las ejecuciones de cualquier tipo «en curso» desde hace más de 100 minutos (`MINUTOS_CAIDA`; ningún trabajo pasa de 90). La llama `fotoAgencia` antes de elegir qué mostrar, y `generarPlan` con `plan_semanal`, como antes. El panel solo puede cambiar `estado` y `terminada_en` de `ejecuciones`: los pasos y medios de esa ejecución quedan como estaban.
  - **Prueba:** `c3.test.ts` (una de 17 horas se cierra y no tapa a la última). No se corrió: las pruebas de base reinician la base local.
  - **Incidente del mismo día:** un `gcloud run jobs update --update-secrets=MARKANA_HIGGSFIELD_KEY=…` con el secreto sin crear dejó `markana-plan` y `markana-rehacer` en `Ready: False` (Cloud Run guarda la configuración aunque falle) y el panel no podía lanzarlos (400). Se arregló con `--remove-secrets=MARKANA_HIGGSFIELD_KEY`. El secreto se crea primero con `07_secretos.sh` y solo después se monta.

- **D178 · Ajustes › Medios: se elige Proveedor y Modelo; Wan 3.0 y Kling 3.0 4K en Higgsfield (23 de diciembre).** El dueño quiere elegir el modelo de video dentro de Higgsfield.
  - **Pantalla:** los modelos de Higgsfield se juntan en un solo proveedor con un segundo selector «Modelo» y su costo por segundo (`lib/proveedores.ts`), igual en Respaldo. La base y la API no cambian: cada modelo sigue siendo una fila de `proveedores_medios`.
  - **Lista fija:** la API de Higgsfield no ofrece listar modelos. Agregar otro pide su entrada en `MODELOS` (`higgsfield.ts`), en `adaptadores.ts` y su fila en SQL.
  - **Precios (`027_higgsfield_modelos.sql`):** en 720p, Wan 3.0 US$0,075/s, Seedance 2.0 US$0,1735/s y Kling 3.0 Turbo US$0,0839/s; Kling 3.0 4K US$0,3151/s. Los de 026 eran de otra resolución: Seedance salía a menos de la mitad de lo real.
  - **Kling 3.0 4K:** se entrega a 1080 px de ancho como todos los videos; la pantalla lo avisa.
  - **Pendiente:** ninguna generación real. El costo sale del precio guardado; no se usa `POST /estimate`.

- **D179 · Varias claves de OpenCode (23 de diciembre).** Si la cuenta de la clave llegaba a su límite de consumo, los agentes no podían avanzar.
  - **Configuración:** `OPENCODE_KEY` acepta una o varias claves separadas por coma, en orden de uso. No cambian los nombres de secretos ni los scripts de `infra/`.
  - **Cuándo cambia:** ante 401, 402, 403 o 429 prueba la siguiente, una vez cada una; los errores del servidor y el tiempo agotado no cambian de clave. Cada proceso recuerda la que funcionó y en un trabajo nuevo empieza por la primera.
  - **En la nube:** `REEMPLAZAR=1 SECRETO=markana-opencode-key bash infra/07_secretos.sh` pide solo esa clave. Se cambia después de desplegar este código.
  - **Registro:** el aviso dice la posición de la clave, nunca su valor.
  - **Pendiente:** no se probó contra una cuenta real en su límite; falta confirmar con qué estado responde el plan Go en ese caso.

- **D180 · Higgsfield rechazaba la foto con 403 (23 de diciembre).** En la nube fallaban todos los videos al subir la foto.
  - **Causa:** el worker agregaba `content-type` a las `upload_headers` que ya traen `Content-Type`; `fetch` los unía (`image/png, image/png`) y la firma no coincidía.
  - **Arreglo:** se mandan las cabeceras firmadas tal cual. La grabadora de pruebas ahora une los nombres repetidos como `fetch`.
  - **Pendiente:** confirmarlo con una generación real.
