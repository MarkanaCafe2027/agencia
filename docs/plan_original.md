Agencia de agentes en Google Cloud — plan
paso a paso

Resumen
Vas a desplegar en Google Cloud (GCP) una app privada que corre los 10 agentes de
marketing para tus dos negocios, Markana Café y tu consultora de TI, y los muestra en una
Agencia de Marketing 3D hecha con Three.js. Todo va en contenedores: el panel web
(front) y el worker de agentes (back) corren en Cloud Run, y los datos viven en Cloud SQL
para Postgres. Este plan reemplaza a los anteriores con n8n y con Supabase.

Las piezas


 Pieza                 Servicio de GCP                  Qué hace

 Panel web (front)     Cloud Run, servicio panel        Next.js: selector de marca,
                                                        aprobación, calendario, ajustes,
                                                        registro y vista de la Agencia de
                                                        Marketing 3D

 Worker de agentes     Cloud Run Jobs, trabajo worker   Node.js: corre al Director y a los
 (back)                                                 especialistas, cada uno con su
                                                        modelo

 Publicador            Cloud Run Jobs, trabajo          Publica a su hora lo que
                       publicador                       aprobaste

 Base de datos         Cloud SQL para Po                Una instancia con dos bases
                                                        separadas: markana y
                       tgres 16
                                                         consultora

 Archivos              Cloud Storage                    Un bucket privado por marca

 Claves y tokens       Secret Manager                   Contraseñas, API keys y tokens
                                                        de redes, separados por marca

 Programación          Cloud Scheduler                  Lanza el plan de cada lunes, las
                                                        métricas y el publicador

 Imágenes de           Artifact Registry                Guarda las imágenes panel y
 contenedor                                              worker

 Despliegue            Cloud Build                      Construye y despliega cada vez
                                                        que subes código a GitHub




                                                                                             1 / 65
 Pieza                 Servicio de GCP                     Qué hace

 Voz, música y         Text-to-Speech, Vertex AI (Lyria)   Voces distintas por personaje,
 montaje               y FFmpeg en el worker               música instrumental y el video
                                                           final con subtítulos

 Acceso                Identity-Aware Proxy (IAP)          Solo tu cuenta de Google puede
                                                           abrir el panel

 Modelos de IA         OpenCode Go Plus (fuera de          Un modelo por agente, guardado
                       GCP)                                en la base de datos


Cómo se usa la web, pantalla por pantalla y proceso por proceso: ​Manual de usuario . De
ahí salen las 34 historias con criterios de aceptación que guían el desarrollo:
 ​Historias de usuario .

Por qué Cloud Run Jobs para los agentes: una ejecución con 8 agentes puede tardar
varios minutos. Un trabajo de Cloud Run corre hasta terminar y no cuesta nada mientras
no está corriendo.

Cómo se separan las marcas: cada una tiene su propia base de datos, su usuario de base
de datos, su bucket, sus secretos y su cuenta de servicio. El worker de Markana no tiene
permiso para leer nada de la consultora, y al revés.


Requisitos y costos
Los costos de GCP son aproximados y dependen del uso; confírmalos en la calculadora de
precios de Google Cloud antes de empezar.




                                                                                            2 / 65
 Qué                                          Costo aproximado al mes

 OpenCode Go Plus                             US$40

 Figma Professional, puesto Dev (para el      US$12–15
 MCP)

 Cloud SQL, instancia más pequeña con 10 GB   US$10–15

 Cloud Run (panel y trabajos)                 US$0–5; casi todo entra en la capa gratuita

 Cloud Storage, Secret Manager, Scheduler,    US$0–3
 Artifact Registry

 Apify, plan Free (tendencias de TikTok)      US$0; trae US$5 de uso al mes, suficiente
                                              para una corrida semanal

 Total                                        unos US$62–78




Paso a paso
Cada subpaso termina con un "Listo cuando": no avances hasta cumplirlo. Los nombres de
menús de la consola pueden cambiar un poco.

Orden de implementación

Sigue los pasos en este orden. Cada uno depende de los anteriores; no empieces uno sin
cumplir el "Listo cuando" del anterior.


 Paso    Qué haces                    Dónde   Tiempo aproximado           Necesitas antes

 1       Crear las cuentas (sin       —       2–3 días (Google            Nada
         Google Cloud) e instalar             Business y Meta pueden
         tus herramientas                     tardar en verificar)

 2       Entorno local con Docker y   Local   2 días                      Paso 1
         Node 26

 3       Base de datos: esquema,      Local   1 día                       Paso 2
         datos y permisos

 4       Worker de agentes            Local   5 días                      Paso 3

 5       Panel web                    Local   5 días                      Paso 4

 6       Vista 3D de la Agencia de    Local   4 días                      Paso 5
         Marketing




                                                                                            3 / 65
 Paso    Qué haces                    Dónde    Tiempo aproximado            Necesitas antes

 7       Publicación y métricas       Local    4 días                       Paso 5 y las
         (simulada y una prueba                                             cuentas de
         real)                                                              Meta

 8       Generador de medios con      Local    8 días                       Pasos 4 y 5
         proveedor simulado

 9       Contenido local, formato     Local    5 días                       Paso 8
         por pieza y feedback

 10      Prueba completa en local     Local    3 días                       Pasos 2 a 9

 11      Crear la cuenta y los        GCP      2 días                       Paso 10
         servicios de Google Cloud

 12      Base de datos en Cloud       GCP      1 día                        Paso 11
         SQL

 13      Desplegar en Cloud Run y     GCP      5 días                       Paso 12
         activar los proveedores
         reales de medios

 14      Consultora preparada         GCP      1 día                        Paso 13
         pero apagada

 15      Pruebas en la nube y         GCP      3 días                       Paso 14
         salida en vivo


En total son unos 52 días de trabajo a ritmo tranquilo. Los Pasos 1 a 10 se hacen en tu
computadora y no necesitan Google Cloud. Todo lo de la nube, desde crear la cuenta hasta
el despliegue, va en los Pasos 11 a 15, cuando la agencia ya está programada y probada. Las
historias de usuario de la pestaña Historias de usuario indican en qué paso se construye
cada una.


Paso 1 · Crear las cuentas e instalar tus herramientas
Antes de tocar código, abre todas las cuentas que la agencia necesita. Crea las de redes y
negocio por separado para cada marca; las de infraestructura (GitHub, OpenCode, Apify)
son una sola. La cuenta de Google Cloud no se crea ahora: va en el Paso 11, cuando la
agencia ya funcione en tu computadora. Guarda cada contraseña y cada clave en tu
gestor de contraseñas apenas la generes: no las pegues en notas, chats ni correos.

Estado del Paso 1 (actualizado el 14 de diciembre de 2026)

Lo pendiente se hace recién cuando bloquea el avance, en el subpaso que indica la tercera
columna.



                                                                                           4 / 65
 Subpaso                                  Estado      Se necesita en

 1.1 Gestor de contraseñas                Hecho       —
 (Bitwarden)

 1.2 Cuenta de Google de la agencia       Pendiente   Paso 11.1. En local basta con poner tu
                                                      correo en CORREO_DUENO

 1.3 GitHub (repositorio agencia )        Hecho       —

 1.4 OpenCode Go Plus                     Hecho       —

 1.5 Apify                                Hecho       —

 1.6 Figma (libro de marca)               Pendiente   Paso 8.1, para exportar las referencias
                                                      de marca

 1.7 Meta: Facebook e Instagram           Pendiente   Paso 7.1, para el token de publicación

 1.8 TikTok                               Hecho       —

 1.8 WhatsApp Business y Google           Pendiente   Paso 7.2 (paquetes manuales). La
 Business                                             verificación de Google Business tarda
                                                      varios días: conviene pedirla antes

 1.9 Git                                  Hecho       —

 1.9 Node.js 26.15.0 o superior, Docker   Hecho       —
 Desktop y psql


1.1 — Gestor de contraseñas · Hecho

 1. Instala un gestor de contraseñas (por ejemplo Bitwarden, que tiene plan gratuito) en
    tu computadora y en tu celular.
 2. Crea tres bóvedas o carpetas: Infraestructura , Markana y Consultora .
 3. Activa la verificación en dos pasos del propio gestor.

Listo cuando: puedes abrir el gestor en la computadora y en el celular.

1.2 — Cuenta de Google para la agencia

 1. Crea una cuenta de Google solo para la agencia (por ejemplo
    agencia.markana@gmail.com ) o usa la de tu dominio si tienes Google Workspace.
 2. Activa la verificación en dos pasos en myaccount.google.com › Seguridad.
 3. Esta cuenta será la dueña del proyecto de Google Cloud y la única con acceso al panel
    (IAP).

Listo cuando: entras a la cuenta con verificación en dos pasos.



                                                                                               5 / 65
1.3 — GitHub · Hecho

 1. Crea una cuenta en github.com (o usa la tuya) y activa la verificación en dos pasos en
    Settings › Password and authentication.
 2. Pulsa New repository: nombre agencia , visibilidad Private, marca "Add a README" y
    elige la plantilla .gitignore de Node.
 3. En tu computadora clónalo: git clone
    https://github.com/TU_USUARIO/agencia.git .
 4. Agrega al .gitignore estas líneas: .env , .env.* , *.pem , *-key.json .

Listo cuando: el repositorio existe, es privado y está clonado en tu computadora.

1.4 — OpenCode Go · Hecho

 1. Entra a opencode.ai, inicia sesión con tu cuenta de GitHub o Google y suscríbete al
    plan Go Plus (US$40 al mes).
 2. En la consola de OpenCode crea dos API keys: markana y consultora . Una por
    marca te permite ver el gasto de cada una y revocar una sin afectar la otra.
 3. Guarda cada key en la bóveda de su marca.
 4. Prueba la key de Markana desde tu terminal: curl -H "Authorization: Bearer
    TU_KEY" https://opencode.ai/inference/go/v1/models . Debe devolver la lista de
    modelos; esos IDs los usas en el Paso 3.1.

Listo cuando: el curl devuelve la lista de modelos con cada una de las dos keys.

1.5 — Apify (tendencias de TikTok) · Hecho

 1. Entra a apify.com y pulsa Sign up; regístrate con la cuenta de Google del paso 1.2. El
    plan Free no pide tarjeta y trae US$5 de uso cada mes.
 2. Ve a Settings › API & Integrations y copia tu Personal API token. Guárdalo en la
    bóveda Infraestructura .
 3. Abre Store, busca "TikTok Trends" y abre el actor data_xplorer/tiktok-trends .
 4. Pulsa Try for free y en la entrada pon: tipo de tendencia hashtags , país PE (Perú),
    periodo 7 días y máximo 50 resultados. Pulsa Start.
 5. Cuando termine, revisa la pestaña de resultados: deben salir hashtags del Perú con su
    ranking. Si el actor no ofrece Perú o falla, prueba otro actor de tendencias de TikTok de
    la tienda y anota su nombre para el Paso 9.2.
 6. En Billing revisa cuánto consumió la prueba. Una corrida semanal de 50 hashtags
    debería entrar en los US$5 gratis del mes.

Listo cuando: tienes el token guardado y una corrida de prueba con hashtags del Perú.

1.6 — Figma (libro de marca)




                                                                                             6 / 65
 1. Confirma que tu cuenta de Figma tiene el plan Professional con un puesto Dev.
 2. Abre el archivo Markana Café – Caminos de color y, en Compartir, comprueba que esa
    misma cuenta tiene acceso. Si el archivo está en otro equipo, muévelo a tu equipo o
    invítate.
 3. En Figma activa el servidor MCP (desde el menú de Dev Mode) y conéctalo a tu editor.
    Lo usarás para exportar vasos, logo y colores a la biblioteca.

Listo cuando: desde tu editor, el MCP de Figma lee el archivo del libro de marca sin error
de acceso.

1.7 — Meta: Facebook e Instagram de Markana

 1. Con tu Facebook personal (será el administrador), crea una página de Facebook
    "Markana Café" con categoría Cafetería.
 2. En la app de Instagram de Markana ve a Configuración › Tipo de cuenta y cámbiala a
    cuenta profesional › Empresa.
 3. En el Centro de cuentas de Meta vincula la cuenta de Instagram con la página de
    Facebook.
 4. Entra a business.facebook.com y crea un portafolio comercial "Markana Café"; agrega
    la página y la cuenta de Instagram.
 5. Entra a developers.facebook.com y regístrate como desarrollador (te pide verificar tu
    celular). La app y el token se crean en el Paso 7.1.

Listo cuando: la página y el Instagram profesional aparecen dentro del portafolio
comercial y tu cuenta de desarrollador está activa.

1.8 — TikTok, WhatsApp Business y Google Business

 1. TikTok: crea la cuenta de Markana en la app y cámbiala a cuenta de empresa en
    Configuración › Cuenta. La publicación es manual con paquete.
 2. WhatsApp Business: instala la app con el número del negocio, completa nombre,
    descripción, horario y catálogo. Los estados se publican a mano.
 3. Google Business Profile: entra a business.google.com, agrega "Markana Café" y elige
    que atiendes en un área de servicio (oculta la dirección si no tienes local fijo). Agrega
    tus distritos como zona de servicio. Pide la verificación cuanto antes: puede tardar
    varios días.

Listo cuando: las tres cuentas existen y Google Business está verificado o con la
verificación en curso.

1.9 — Herramientas en tu computadora · Hecho

Instala, en este orden:

 1. Git: git-scm.com.



                                                                                           7 / 65
 2. Node.js 26 LTS, versión 26.15.0 o superior: instálalo con un gestor de versiones (nvm
    en Mac o Linux, fnm o nvm-windows en Windows) para poder actualizarlo con un solo
    comando cuando salga un parche de seguridad. El Paso 2.2 explica la política de
    versiones.
 3. Docker Desktop: docker.com. Dale al menos 4 GB de memoria en Settings ›
    Resources.
 4. Cliente de PostgreSQL 16 ( psql ): postgresql.org/download (solo las herramientas de
    línea de comandos).
 5. Un editor de código, por ejemplo VS Code.

La herramienta de Google Cloud ( gcloud ) y Cloud SQL Auth Proxy no se instalan ahora:
llegan en los subpasos 11.2 y 12.1.

Comprueba que todo quedó bien:

 git --version
 node --version           # v26.15.0 o superior
 docker --version
 psql --version           # 16.x


Listo cuando: los cuatro comandos responden con su versión.

Qué guardaste en el Paso 1 y dónde va después


 Dato                              Bóveda            Dónde se usa

 API key de OpenCode (una          Markana /         En local, .env.markana (Paso 2.4); en
 por marca)                        Consultora        la nube, Secret Manager *-opencode-
                                                     key (Paso 11.5)

 Token de Apify                    Infraestructura   En local, .env.markana ; en la nube,
                                                     Secret Manager markana-apify
                                                     (Paso 11.8)

 Contraseñas de la base de         Markana /         En local, .env ; en la nube, Secret
 datos                             Consultora        Manager *-db-worker y *-db-panel
                                                     (Paso 11.5)

 Token de Meta                     Markana           En local, .env.markana (Paso 7.1); en
                                                     la nube, Secret Manager markana-
                                                     instagram (Paso 13.6)

 Cuenta de Google de la            Infraestructura   Dueña de la cuenta y del proyecto de
 agencia                                             Google Cloud (Paso 11.1) y acceso al
                                                     panel por IAP (Paso 13.3)




                                                                                            8 / 65
Paso 2 · Entorno local con Docker y Node 26
Toda la agencia se construye y se prueba primero en tu computadora con Docker
Compose. Se usan los mismos contenedores que después correrán en Cloud Run: lo único
que cambia entre local y nube son las variables de entorno. La nube se crea recién en el
Paso 11, cuando todo funcione en local.


 Pieza            En local                               En la nube

 Base de datos    Postgres 16 en Docker (servicio db )   Cloud SQL para Postgres 16

 Archivos          fake-gcs-server , un emulador de      Cloud Storage
                  Cloud Storage (servicio gcs )

 Claves y         Archivos .env* fuera de Git            Secret Manager
 tokens

 Acceso al         AUTH_MODO=local : entras directo      IAP con tu cuenta de Google
 panel            como CORREO_DUENO

 Lanzar           El panel llama al worker en            API de Cloud Run Jobs
 trabajos          http://worker-markana:8081            ( LANZADOR=cloudrun )
                  ( LANZADOR=local )

 Horarios         Servicio programador con node-         Cloud Scheduler
                  cron

 Publicación       PUBLICAR_REAL=false (simulada)        PUBLICAR_REAL=true

 Modelos          OpenCode Go, mismas keys               Igual

 Imagen, video    Proveedor simulado                     Vertex AI con la cuenta de servicio
 y voz            ( MEDIOS_MODO=simulado ):              del worker
                  imágenes, videos, voces y música de
                  prueba sin costo (Paso 8.1)

 Avisos           Campana del panel                      Campana del panel y correo de
                                                         Monitoring si falla algo


2.1 — Repositorio y estructura del proyecto




                                                                                           9 / 65
 agencia/
    apps/
      worker/         Node 26 + TypeScript
        src/ Dockerfile package.json
      panel/            Next.js + Three.js
        app/   components/ Dockerfile package.json
    skills/               un SKILL.md por agente
    db/sql/               los scripts de la 001 a 007
    cloudbuild.yaml       construye y despliega todo
    .gitignore            incluye .env


En tu computadora usa un archivo .env solo para pruebas locales. En la nube, ninguna
clave va en el código: todas llegan desde Secret Manager.

Listo cuando: el repositorio está en GitHub, es privado y no contiene ninguna clave.

2.2 — Node.js 26 y control de vulnerabilidades

Node.js 26 es la versión LTS vigente. Usa la 26.15.0 o superior, que corrige las 17
vulnerabilidades publicadas el 9 de diciembre de 2026 (Node.js). Las versiones fuera de
soporte no reciben parches, así que nunca uses una.

 1. En la raíz del repositorio crea .nvmrc con el contenido 26 y ejecuta nvm use (o fnm
    use ).
 2. En cada package.json (raíz, apps/worker , apps/panel , apps/programador ,
    packages/estilo ) agrega:

 "engines": { "node": ">=26.15.0" }


 3. Crea .npmrc en la raíz con engine-strict=true : npm se niega a instalar con una
    versión de Node más vieja.
 4. Todos los Dockerfile usan FROM node:26-slim . Antes de subir a la nube (Paso 10.3)
    fija la imagen por su huella ( node:26-slim@sha256:... ) para que Cloud Build use
    exactamente la que probaste.
 5. Activa Dependabot en GitHub con .github/dependabot.yml :

 version: 2
 updates:
   - package-ecosystem: npm
      directory: "/"
      schedule: { interval: weekly }
    - package-ecosystem: docker
      directories: ["/apps/worker", "/apps/panel", "/apps/programador"]
      schedule: { interval: weekly }




                                                                                        10 / 65
 6. Suscríbete a los avisos de seguridad de Node.js (nodejs.org › Blog › Vulnerabilities).
   Cuando salga un parche alto, actualiza Node en tu computadora, reconstruye las
   imágenes y vuelve a desplegar ese mismo día.
 7. Corre npm audit --omit=dev --audit-level=high antes de cada commit
   importante. En la nube, Cloud Build lo corre en cada despliegue y se detiene si
   encuentra algo alto o crítico (Paso 13.4).

Listo cuando: node --version muestra 26.15.0 o superior y npm audit --omit=dev --
audit-level=high termina sin errores.

2.3 — Docker Compose: los servicios locales

En la raíz del repositorio crea docker-compose.yml :

 services:
   db:
     image: postgres:16
     env_file: .env
      ports: ["5432:5432"]
      volumes:
        - datos-db:/var/lib/postgresql/data
        - ./db/init:/docker-entrypoint-initdb.d:ro
      healthcheck:
        test: ["CMD", "pg_isready", "-U", "postgres"]
        interval: 5s


   gcs:
      image: fsouza/fake-gcs-server
      command: ["-scheme", "http", "-port", "4443", "-public-host",
 "localhost:4443"]
     ports: ["4443:4443"]
     volumes: ["./.local/gcs:/data"]


   worker-markana:
      build: ./apps/worker
      command: ["node", "dist/servidor-local.js"]
      env_file: .env.markana
      environment:
        MARCA: markana
        DB_HOST: db
        ALMACENAMIENTO: emulador
        STORAGE_EMULATOR_HOST: http://gcs:4443
        MEDIOS_MODO: simulado
      depends_on:
        db: { condition: service_healthy }
        gcs: { condition: service_started }




                                                                                             11 / 65
   panel:
     build: ./apps/panel
     env_file: .env.panel
       environment:
         AUTH_MODO: local
          LANZADOR: local
          DB_HOST: db
          ALMACENAMIENTO: emulador
          STORAGE_EMULATOR_HOST: http://gcs:4443
         WORKER_URL_MARKANA: http://worker-markana:8081
       ports: ["3000:8080"]
       depends_on: [db, worker-markana]


   programador:
     build: ./apps/programador
       environment:
          TZ: America/Lima
          WORKER_URL_MARKANA: http://worker-markana:8081
       depends_on: [worker-markana]


 volumes:
   datos-db:


Qué hace cada pieza nueva:

    db/init/000_bases_y_usuarios.sh : Postgres lo corre solo la primera vez que
   arranca. Crea las bases y los usuarios con las contraseñas de .env :

 #!/bin/bash
 set -e
 psql -v ON_ERROR_STOP=1 --username postgres <<-SQL
   CREATE DATABASE markana;
   CREATE DATABASE consultora;
   CREATE ROLE worker_markana         LOGIN PASSWORD '${CLAVE_WORKER_MARKANA}';
   CREATE ROLE panel_markana     LOGIN PASSWORD '${CLAVE_PANEL_MARKANA}';
   CREATE ROLE worker_consultora LOGIN PASSWORD '${CLAVE_WORKER_CONSULTORA}';
   CREATE ROLE panel_consultora       LOGIN PASSWORD '${CLAVE_PANEL_CONSULTORA}';
 SQL


    apps/worker/src/servidor-local.ts : solo existe para local. Escucha en el puerto
   8081 dentro de Docker (no se publica en tu computadora) y recibe POST /lanzar con
    { "tarea": "plan_semanal", "variables": { ... } } ; ejecuta la tarea igual que
   un Cloud Run Job. En la nube el contenedor corre node dist/index.js , hace la tarea
   y termina.




                                                                                    12 / 65
    apps/worker/src/lanzar.ts : atajo para correr una tarea a mano: docker compose
    exec worker-markana node dist/lanzar.js plan_semanal .

    apps/panel/lib/lanzar.ts : si LANZADOR=local , llama a
    WORKER_URL_{MARCA}/lanzar ; si LANZADOR=cloudrun , usa la API de Cloud Run Jobs.

    apps/panel/lib/auth.ts : si AUTH_MODO=local , no pide IAP y te toma como
    CORREO_DUENO . Por seguridad, el panel se niega a arrancar si AUTH_MODO=local y
    existe la variable K_SERVICE (que Cloud Run siempre define).
    apps/programador : un proceso pequeño con node-cron que copia los horarios de
    Cloud Scheduler (lunes 7:00 plan, diario 6:00 métricas, cada 5 minutos publicar,
    domingo 20:00 tendencias) y llama al worker. No se despliega en la nube.
    Archivos en local: el emulador no firma URLs, así que con ALMACENAMIENTO=emulador
    el panel sirve los archivos por su propia ruta /api/{marca}/archivos/... . En la nube
    usa URLs firmadas.

Listo cuando: docker compose config no muestra errores.

2.4 — Variables de entorno

Crea un .env.example (sí va a Git, sin valores) y, a partir de él, tus archivos reales .env ,
.env.markana y .env.panel (no van a Git: ya están en .gitignore ). Usa exactamente
los mismos nombres de variables que tendrán los secretos en la nube.

 # .env (Postgres local)
 POSTGRES_PASSWORD=
 CLAVE_WORKER_MARKANA=
 CLAVE_PANEL_MARKANA=
 CLAVE_WORKER_CONSULTORA=
 CLAVE_PANEL_CONSULTORA=

 # .env.markana (worker de Markana)
 DB_NAME=markana
 DB_USER=worker_markana
 DB_PASS=                     # igual a CLAVE_WORKER_MARKANA
 OPENCODE_BASE_URL=https://opencode.ai/inference/go
 OPENCODE_KEY=
 APIFY_TOKEN=
 IG_TOKEN=
 FB_PAGE_TOKEN=
 BUCKET=markana-local
 MEDIOS_MODO=simulado               # en la nube esta variable no existe
 PUBLICAR_REAL=false




                                                                                           13 / 65
 # .env.panel
 CORREO_DUENO=agencia.markana@gmail.com
 DB_PASS_PANEL_MARKANA=            # igual a CLAVE_PANEL_MARKANA
 DB_PASS_PANEL_CONSULTORA=         # igual a CLAVE_PANEL_CONSULTORA


Listo cuando: los tres archivos existen, están completos y git status no los muestra.

2.5 — Levantar la base y el almacenamiento por primera vez

 docker compose up -d db gcs
 docker compose ps                                           # db en estado healthy
 psql "host=127.0.0.1 port=5432 user=postgres" -c "\l"
 curl http://localhost:4443/storage/v1/b                     # el emulador responde
 curl -X POST http://localhost:4443/storage/v1/b \
   -H "Content-Type: application/json" -d '{"name":"markana-local"}'


El worker y el panel se levantan en los Pasos 4 y 5, cuando existan. Desde ahí, todo sube
con docker compose up --build y el panel queda en http://localhost:3000 .

Listo cuando: db está healthy, existen las bases markana y consultora con sus cuatro
usuarios y el emulador tiene el bucket markana-local .


Paso 3 · Base de datos local: esquema, datos y permisos
Una sola instancia de Postgres con dos bases de datos: markana y consultora . Cada
base tiene sus propios usuarios, así que el usuario de Markana no puede ni conectarse a la
base de la consultora.

En este paso ejecutas los scripts 001 a 004, que crean todo lo necesario para que el worker
y el panel funcionen. Los scripts 005 (medios), 006 (audio) y 007 (contenido local y
feedback) se ejecutan más adelante, en los Pasos 8 y 9, cuando construyes esas
funciones. Guarda todos en db/sql/ y ejecútalos siempre en orden numérico.

3.1 — Conectarte y ejecutar los scripts 001 a 004

 1. Levanta la base local con docker compose up -d db . Las bases markana y
    consultora y los cuatro usuarios ya los creó db/init/000_bases_y_usuarios.sh al
    arrancar (Paso 2.3).
 2. Comprueba que responde y que los usuarios existen:

 psql "host=127.0.0.1 port=5432 user=postgres" -c "\l" -c "\du"


 3. Consigue los IDs exactos de los modelos con curl
    https://opencode.ai/inference/go/v1/models y reemplázalos en
    002_catalogo.sql .
 4. Guarda los scripts de esta sección en tu repositorio, en db/sql/ .



                                                                                        14 / 65
 5. En otra terminal, ejecuta los scripts en la base de Markana (te pide la contraseña de
      postgres ):

 psql "host=127.0.0.1 port=5432 user=postgres dbname=markana" -f
 db/sql/001_esquema.sql
 psql "host=127.0.0.1 port=5432 user=postgres dbname=markana" -f
 db/sql/002_catalogo.sql
 psql "host=127.0.0.1 port=5432 user=postgres dbname=markana" -f
 db/sql/003_marca_markana.sql
 psql "host=127.0.0.1 port=5432 user=postgres dbname=markana" -f
 db/sql/004_permisos_markana.sql


 6. Repite en la base consultora con 003_marca_consultora.sql y
      004_permisos_consultora.sql .

 7. Comprueba en cada base: psql ... -c "select agente, modelo, modelo_respaldo
      from v_config_agentes;" . Deben salir 8 filas.

Listo cuando: las dos bases devuelven 8 filas y el Copywriter tiene un modelo distinto en
cada una.

3.2 — Prueba de aislamiento de la base

 1. Conéctate como worker_markana a la base consultora : psql "host=127.0.0.1
      user=worker_markana dbname=consultora" . Debe rechazarte con permission denied
      for database.
 2. Conéctate como panel_markana a markana e intenta borrar la tabla piezas : debe
      rechazarte.

Listo cuando: las dos pruebas fallan como se espera.

Script 001_esquema.sql (igual en las dos bases)

 create extension if not exists pgcrypto;

 create table marca (
      id int primary key default 1 check (id = 1),      -- una sola fila
      slug text not null, nombre text not null, color_hex text not null,
      zona_horaria text not null default 'America/Lima',
      figma_file_key text, figma_node_id text,
      propuesta text, publico text, tono text,
      colores jsonb, tipografias jsonb, productos jsonb, reglas jsonb,
      actualizada_en timestamptz not null default now()
 );


 create table modelos_ia (
   id uuid primary key default gen_random_uuid(),




                                                                                        15 / 65
     model_id text not null unique,          -- ID exacto de OpenCode Go
     nombre text not null,
     acepta_imagenes boolean not null default false,
     entrena_con_datos boolean not null default false,
     precio_in_usd_mtok numeric(8,3), precio_out_usd_mtok numeric(8,3),
     activo boolean not null default true,
     check (not (activo and entrena_con_datos))
);

create table agentes (
     id uuid primary key default gen_random_uuid(),
     clave text not null unique, nombre text not null,
     rol text not null check (rol in ('orquestador','especialista'))
);

create table skill_versiones (
     id uuid primary key default gen_random_uuid(),
     agente_id uuid not null references agentes(id),
     version int not null, contenido text not null,
     activa boolean not null default true,
     creada_en timestamptz not null default now(),
     unique (agente_id, version)
);


create table agente_config (
  id uuid primary key default gen_random_uuid(),
     agente_id uuid not null unique references agentes(id),
     modelo_id uuid not null references modelos_ia(id),
     modelo_respaldo_id uuid references modelos_ia(id),
     temperatura numeric(3,2) not null default 0.5 check (temperatura between 0
and 2),
     max_tokens_salida int not null default 4000,
     skill_version_id uuid references skill_versiones(id),
     instrucciones_extra text,
     activo boolean not null default true,
     actualizado_en timestamptz not null default now(),
     check (modelo_respaldo_id is null or modelo_respaldo_id <> modelo_id)
);

create table cuentas_sociales (
     id uuid primary key default gen_random_uuid(),
     red text not null check (red in
('instagram','facebook','tiktok','whatsapp',
       'google_business','web')),
     handle text not null,
     secreto text,                     -- nombre del secreto en Secret Manager




                                                                                 16 / 65
     publica_auto boolean not null default false,
     activa boolean not null default true
);

create table ejecuciones (
     id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in
('plan_semanal','metricas','respuestas')),
     estado text not null default 'en_curso' check (estado in
('en_curso','ok','error')),
     iniciada_en timestamptz not null default now(), terminada_en timestamptz
);


create table pasos_ejecucion (
  id uuid primary key default gen_random_uuid(),
     ejecucion_id uuid not null references ejecuciones(id),
     agente_id uuid not null references agentes(id),
     modelo_id uuid not null references modelos_ia(id),
     uso_respaldo boolean not null default false,
     estado text not null default 'pensando' check (estado in
('pensando','ok','error')),
  entrada text, salida text,
     tokens_entrada int, tokens_salida int, costo_usd numeric(10,5), duracion_ms
int,
     error text,
     creado_en timestamptz not null default now(),
     actualizado_en timestamptz not null default now()
);

create table piezas (
     id uuid primary key default gen_random_uuid(),
     ejecucion_id uuid references ejecuciones(id),
     cuenta_social_id uuid not null references cuentas_sociales(id),
     formato text not null, idea text, texto text, prompt_imagen text,
guion_video text,
  archivo text,                       -- ruta en el bucket de la marca
     estado text not null default 'borrador'
       check (estado in
('borrador','aprobada','publicada','descartada','error')),
  programada_para timestamptz, publicada_en timestamptz, id_externo text,
     creada_en timestamptz not null default now()
);

create table aprobaciones (
     id uuid primary key default gen_random_uuid(),
     pieza_id uuid not null references piezas(id),




                                                                                17 / 65
     accion text not null check (accion in
('aprobar','editar','rechazar','pedir_version')),
     comentario text, creada_en timestamptz not null default now()
);


create table metricas (
  id uuid primary key default gen_random_uuid(),
     pieza_id uuid not null references piezas(id),
     fecha date not null,
     alcance int, reproducciones int, guardados int, compartidos int,
     comentarios int, clics int, mensajes int,
     unique (pieza_id, fecha)
);

-- Avisos que muestra la campana del panel (reemplaza a cualquier bot de
mensajería)
create table avisos (
  id uuid primary key default gen_random_uuid(),
     tipo text not null check (tipo in
('plan_listo','alternativas_listas','paquete_hora',
                                     'error','limite_gasto')),
     mensaje text not null,
     enlace text,                        -- ruta del panel que abre el aviso
     leido boolean not null default false,
     creado_en timestamptz not null default now()
);

create view v_config_agentes as
select a.id as agente_id, a.clave as agente, a.rol,
          mp.id as modelo_uuid, mp.model_id as modelo,
          mr.id as respaldo_uuid, mr.model_id as modelo_respaldo,
          c.temperatura, c.max_tokens_salida, c.instrucciones_extra,
          coalesce(sv.contenido, (select s.contenido from skill_versiones s
         where s.agente_id = a.id and s.activa order by s.version desc limit
1)) as skill
from agente_config c
join agentes a on a.id = c.agente_id
join modelos_ia mp on mp.id = c.modelo_id and mp.activo
left join modelos_ia mr on mr.id = c.modelo_respaldo_id and mr.activo
left join skill_versiones sv on sv.id = c.skill_version_id
where c.activo;

-- Aviso en vivo para la Agencia de Marketing 3D: cada cambio de un paso se
publica en el canal 'pasos'
create or replace function avisar_paso() returns trigger language plpgsql as
$$




                                                                               18 / 65
 begin
   perform pg_notify('pasos', json_build_object('id', new.id, 'agente_id',
 new.agente_id,
      'estado', new.estado, 'ejecucion_id', new.ejecucion_id)::text);
   return new;
 end $$;
 create trigger t_avisar_paso after insert or update on pasos_ejecucion
   for each row execute function avisar_paso();


Modelo de IA de cada agente en cada marca

El modelo de cada agente vive en la tabla agente_config de cada base. Cambiarlo es
editar una fila desde el panel; el worker lo lee al empezar cada ejecución.


Agente             Markana:           Markana:           Consultora:        Consultora:        Temp.
                   principal          respaldo           principal          respaldo

Director           Kimi K3.1 Pro      GLM-5.3            Kimi K3.1 Pro      GLM-5.3            0.2

Investigador       DeepSeek V4.1      MiniMax M3         DeepSeek V4 Pro    DeepSeek V4.1      0.3
                   Flash                                                    Flash

Estratega          GLM-5.3            Kimi K3            GLM-5.3            Kimi K3            0.3

Copywriter         Claude Haiku 5.5   Qwen4 Max          Kimi K3.1 Pro      Claude Haiku 5.5   0.8

Director de arte   Gemini 4 Argon     GLM-5.3            Gemini 4 Argon     GLM-5.3            0.7

Productor de       MiniMax M3         GLM-5.3            MiniMax M3         GLM-5.3            0.7
video

Productor de       Claude Haiku 5.5   GPT-6 Luna         Claude Haiku 5.5   GPT-6 Luna         0.6
audio

Editor de video    GLM-5.3            Kimi K3            GLM-5.3            Kimi K3            0.2

Community          GPT-6 Luna         Claude Haiku 5.5   Claude Haiku 5.5   GPT-6 Luna         0.5
manager

Analista           GLM-5.3            DeepSeek V4.1      GLM-5.3            DeepSeek V4.1      0.1
                                      Flash                                 Flash


Conexión con tu licencia OpenCode Go

    Dirección oficial del plan Go: https://opencode.ai/inference/go (OpenCode). La
    lista de modelos disponibles para tu licencia está en
    https://opencode.ai/inference/go/v1/models .
    Usa la API key de tu consola de OpenCode con el plan Go Plus activo. No uses las
    direcciones de Zen: Zen es otro producto, de pago por uso.
    Cada modelo tiene su ruta y su tipo de API (compatible con OpenAI o con Anthropic).
    Por eso modelos_ia guarda también esos datos y el worker elige la forma de llamar
    según el modelo.



                                                                                                     19 / 65
    Prueba de conexión antes de seguir: curl -H "Authorization: Bearer
    TU_API_KEY_GO" https://opencode.ai/inference/go/v1/models debe devolver la
    lista de modelos.

Agrega estas dos columnas al script 001_esquema.sql , dentro de modelos_ia :

   ruta_api text,                           -- ruta del modelo dentro de
 /inference/go, según el catálogo
   tipo_api text not null default 'openai' check (tipo_api in
 ('openai','anthropic')),


Cambiar el modelo de un agente desde la base de datos

Cada agente tiene su propio modelo, y lo cambias con una sola línea. Ejemplo: el Director
con GLM-5.3 y el Analista con MiniMax M3, en Markana:

 select asignar_modelo('director', 'glm-5.3',            'kimi-k3.1-pro',       0.2);
 select asignar_modelo('analista', 'minimax-m3', 'deepseek-v4.1-flash', 0.1);


 -- Comprobar
 select agente, modelo, modelo_respaldo from v_config_agentes;


La siguiente ejecución ya usa esos modelos, sin volver a desplegar nada. El panel hace lo
mismo desde la pantalla de Ajustes, y cada paso queda registrado con el modelo que
realmente respondió.

Skills (prompts) de los agentes: los 10 SKILL.md completos, con sus reglas y el formato
JSON de respuesta, están en la pestaña ​Skills de los agentes .

Script 002_catalogo.sql (igual en las dos bases)

 insert into modelos_ia (model_id, nombre, acepta_imagenes) values
  ('kimi-k3.1-pro','Kimi K3.1 Pro',false), ('kimi-k3','Kimi K3',false),
  ('glm-5.3','GLM-5.3',false), ('deepseek-v4.1-flash','DeepSeek V4.1
 Flash',false),
  ('deepseek-v4-pro','DeepSeek V4 Pro',false), ('minimax-m3','MiniMax
 M3',false),
  ('claude-haiku-5.5','Claude Haiku 5.5',true), ('qwen4-max','Qwen4
 Max',false),
  ('gemini-4-argon','Gemini 4 Argon',true), ('gpt-6-luna','GPT-6 Luna',true);

 insert into agentes (clave, nombre, rol) values
  ('director','Director','orquestador'),
 ('investigador','Investigador','especialista'),
  ('estratega','Estratega de canales','especialista'),
 ('copywriter','Copywriter','especialista'),
  ('director_arte','Director de arte','especialista'),



                                                                                        20 / 65
 ('productor_video','Productor de video','especialista'),
  ('productor_audio','Productor de audio','especialista'),
 ('editor_video','Editor de video','especialista'),
  ('community','Community manager','especialista'),
 ('analista','Analista','especialista');


 create or replace function asignar_modelo(p_agente text, p_modelo text,
 p_respaldo text, p_temp numeric)
 returns void language sql as $$
   insert into agente_config (agente_id, modelo_id, modelo_respaldo_id,
 temperatura)
   select a.id, mp.id, mr.id, p_temp
   from agentes a, modelos_ia mp, modelos_ia mr
   where a.clave = p_agente and mp.model_id = p_modelo and mr.model_id =
 p_respaldo
   on conflict (agente_id) do update
       set modelo_id = excluded.modelo_id, modelo_respaldo_id =
 excluded.modelo_respaldo_id,
         temperatura = excluded.temperatura, actualizado_en = now();
 $$;


Script 003_marca_markana.sql (solo en la base markana )

 insert into marca (slug, nombre, color_hex) values ('markana','Markana
 Café','#8B5A2B');
 select asignar_modelo('director','kimi-k3.1-pro','glm-5.3',0.2);
 select asignar_modelo('investigador','deepseek-v4.1-flash','minimax-m3',0.3);
 select asignar_modelo('estratega','glm-5.3','kimi-k3',0.3);
 select asignar_modelo('copywriter','claude-haiku-5.5','qwen4-max',0.8);
 select asignar_modelo('director_arte','gemini-4-argon','glm-5.3',0.7);
 select asignar_modelo('productor_video','minimax-m3','glm-5.3',0.7);
 select asignar_modelo('productor_audio','claude-haiku-5.5','gpt-6-luna',0.6);
 select asignar_modelo('editor_video','glm-5.3','kimi-k3',0.2);
 select asignar_modelo('community','gpt-6-luna','claude-haiku-5.5',0.5);
 select asignar_modelo('analista','glm-5.3','deepseek-v4.1-flash',0.1);


Script 003_marca_consultora.sql (solo en la base consultora )




                                                                            21 / 65
 insert into marca (slug, nombre, color_hex) values ('consultora','Consultora
 de TI','#1F4E79');
 select asignar_modelo('director','kimi-k3.1-pro','glm-5.3',0.2);
 select asignar_modelo('investigador','deepseek-v4-pro','deepseek-v4.1-
 flash',0.3);
 select asignar_modelo('estratega','glm-5.3','kimi-k3',0.3);
 select asignar_modelo('copywriter','kimi-k3.1-pro','claude-haiku-5.5',0.8);
 select asignar_modelo('director_arte','gemini-4-argon','glm-5.3',0.7);
 select asignar_modelo('productor_video','minimax-m3','glm-5.3',0.7);
 select asignar_modelo('productor_audio','claude-haiku-5.5','gpt-6-luna',0.6);
 select asignar_modelo('editor_video','glm-5.3','kimi-k3',0.2);
 select asignar_modelo('community','claude-haiku-5.5','gpt-6-luna',0.5);
 select asignar_modelo('analista','glm-5.3','deepseek-v4.1-flash',0.1);


Script 004_permisos_markana.sql (en markana ; la versión de la consultora es igual
cambiando los nombres)

 -- Nadie de la otra marca puede conectarse a esta base
 revoke connect on database markana from public;
 grant connect on database markana to worker_markana, panel_markana;


 revoke all on schema public from public;
 grant usage on schema public to worker_markana, panel_markana;

 -- Worker: lee configuración y escribe ejecuciones, pasos y piezas
 grant select on all tables in schema public to worker_markana;
 grant insert, update on ejecuciones, pasos_ejecucion, piezas, metricas,
 skill_versiones
    to worker_markana;

 -- Panel: lee todo y edita solo lo que tú cambias desde la pantalla
 grant select on all tables in schema public to panel_markana;
 grant update on marca, agente_config, piezas, cuentas_sociales to
 panel_markana;
 grant insert on aprobaciones, agente_config to panel_markana;
 grant execute on function asignar_modelo(text, text, text, numeric) to
 panel_markana;

 -- Avisos: el worker y el panel los crean; el panel los marca como leídos
 grant insert on avisos to worker_markana, panel_markana;
 grant update (leido) on avisos to panel_markana;


En 004_permisos_consultora.sql reemplaza markana por consultora en todas las
líneas.




                                                                                     22 / 65
Paso 4 · Worker de agentes (en local)
4.1 — El worker

El mismo contenedor sirve para las dos marcas. La variable MARCA dice cuál le toca, y la
cuenta de servicio con la que corre limita lo que puede leer.


 Archivo                  Qué hace

  src/index.ts            Lee MARCA y TAREA ( plan_semanal , metricas o
                          publicar ) y llama a la función correspondiente

  src/db.ts               En local se conecta a DB_HOST (el Postgres de
                          Docker); en la nube, a Cloud SQL con el conector
                          de Node de Cloud SQL. Siempre con el usuario
                           worker_<marca>

  src/config.ts           Lee v_config_agentes y la ficha de marca , y
                          reemplaza los marcadores de cada Skill

  src/orquestador.ts      Corre al Director con los especialistas como
                          herramientas

  src/especialista.ts     Inserta el paso en pensando , llama al modelo,
                          reintenta con el respaldo y cierra el paso

  src/piezas.ts           Valida la salida del Director con zod y guarda las
                          piezas en borrador

  src/publicador.ts       Publica las piezas aprobadas cuya hora ya llegó

  src/avisos.ts           Guarda los avisos en la tabla avisos ; el panel los
                          muestra en su campana


Núcleo de especialista.ts :

 export async function correrEspecialista(db: Pool, ia: OpenAI, ejecucionId:
 string,
                                          a: ConfigAgente, tarea: string) {
   const { rows: [paso] } = await db.query(
     `insert into pasos_ejecucion (ejecucion_id, agente_id, modelo_id, estado,
 entrada)
      values ($1,$2,$3,'pensando',$4) returning id`,
     [ejecucionId, a.agente_id, a.modelo_uuid, tarea]);               // la Agencia de
 Marketing 3D lo enciende
   const inicio = Date.now();
   const pedir = (modelo: string) => ia.chat.completions.create({
     model: modelo, temperature: a.temperatura, max_tokens:




                                                                                           23 / 65
 a.max_tokens_salida,
     messages: [{ role: 'system', content: a.skill }, { role: 'user', content:
 tarea }] });
   let r, respaldo = false;
   try { r = await conReintentos(() => pedir(a.modelo), 2); }
   catch { respaldo = true; r = await pedir(a.modelo_respaldo); }
   await db.query(
     `update pasos_ejecucion set estado='ok', modelo_id=$2, uso_respaldo=$3,
 salida=$4,
        tokens_entrada=$5, tokens_salida=$6, duracion_ms=$7,
 actualizado_en=now()
       where id=$1`,
      [paso.id, respaldo ? a.respaldo_uuid : a.modelo_uuid, respaldo,
      r.choices[0].message.content, r.usage?.prompt_tokens,
 r.usage?.completion_tokens,
      Date.now() - inicio]);                               // la Agencia de
 Marketing 3D lo pone en verde
   return r.choices[0].message.content;
 }


El cliente de IA se crea con new OpenAI({ baseURL: process.env.OPENCODE_BASE_URL,
apiKey: process.env.OPENCODE_KEY }) . La URL base es la del plan Go,
https://opencode.ai/inference/go, con la API key de tu licencia Go. Cada modelo indica en
el catálogo su ruta y su tipo de API; el worker usa la que guarda la tabla modelos_ia.

apps/worker/Dockerfile :

 FROM node:26-slim AS build
 WORKDIR /app
 COPY package*.json ./
 RUN npm ci
 COPY . .
 RUN npm run build


 FROM node:26-slim
 WORKDIR /app
 ENV NODE_ENV=production
 COPY --from=build /app/package*.json ./
 RUN npm ci --omit=dev
 COPY --from=build /app/dist ./dist
 USER node
 CMD ["node", "dist/index.js"]


Listo cuando: docker build funciona en tu computadora y, con el Auth Proxy abierto,
MARCA=markana TAREA=plan_semanal node dist/index.js crea piezas en borrador en la
base de Markana.



                                                                                         24 / 65
Paso 5 · Panel web (en local)
5.1 — El panel (front)

 1. En apps/ ejecuta npx create-next-app@latest panel (TypeScript, Tailwind, App
    Router) y agrega output: 'standalone' en next.config.js .
 2. El panel tiene dos conexiones a la base, una por marca, con los usuarios
    panel_markana y panel_consultora . Todas las consultas se hacen en el servidor de
    Next.js; el navegador nunca recibe una contraseña.
 3. Pantallas, en este orden:
        Selector de marca: arriba a la izquierda; toda la pantalla toma el color de la marca
        elegida y solo se usa la conexión de esa marca.
        Semana: piezas por aprobar, programadas y publicadas, y el resumen del Analista.
        Aprobación: cada pieza con su cuenta de destino bien visible (por ejemplo
        @markana.cafe), texto editable, prompt o imagen y guion; botones Aprobar, Editar,
        Pedir otra versión y Descartar.
        Calendario semanal y mensual.
        Biblioteca: subir fotos y videos al bucket de la marca con URLs firmadas.
        Ajustes: ficha de la marca y la tabla de los 8 agentes, con modelo principal,
        respaldo y temperatura; guardar llama a asignar_modelo .
        Registro: ejecuciones y pasos en texto, con modelo, estado, duración y error.
 4. apps/panel/Dockerfile :

 FROM node:26-slim AS build
 WORKDIR /app
 COPY package*.json ./
 RUN npm ci
 COPY . .
 RUN npm run build


 FROM node:26-slim
 WORKDIR /app
 ENV NODE_ENV=production PORT=8080
 COPY --from=build /app/.next/standalone ./
 COPY --from=build /app/.next/static ./.next/static
 COPY --from=build /app/public ./public
 USER node
 EXPOSE 8080
 CMD ["node", "server.js"]


Listo cuando: el panel corre en tu computadora con docker run -p 8080:8080 y
apruebas una pieza de Markana.



                                                                                          25 / 65
Paso 6 · Vista 3D de la Agencia de Marketing (en local)
6.1 — Avisos en vivo del back al front

Cada cambio en pasos_ejecucion dispara pg_notify('pasos', ...) (está en
001_esquema.sql ). El panel lo escucha y lo reenvía al navegador con Server-Sent Events.

Ruta app/api/en-vivo/route.ts del panel:

 export async function GET(req: Request) {
   const marca = new URL(req.url).searchParams.get('marca');                 // 'markana' o
 'consultora'
   const cliente = await conexionDe(marca).connect();
     await cliente.query('LISTEN pasos');
     const stream = new ReadableStream({
       start(control) {
       cliente.on('notification', (n) => control.enqueue(`data:
 ${n.payload}\n\n`));
       req.signal.addEventListener('abort', () => { cliente.release();
 control.close(); });
     },
   });
   return new Response(stream, { headers: { 'Content-Type': 'text/event-
 stream',
                                                      'Cache-Control': 'no-cache' } });
 }


El servicio panel ya tiene un timeout de 60 minutos, suficiente para mantener la
conexión abierta mientras miras una ejecución. Si se corta, el navegador se reconecta
solo.

Listo cuando: lanzas markana-plan y ves llegar los eventos en la consola del navegador.

6.2 — La escena

 1. En el panel instala: npm i three @react-three/fiber @react-three/drei .
 2. Crea components/agencia/AgenciaMarketing.tsx como componente de cliente y
     cárgalo con dynamic(..., { ssr: false }) .
 3. Dentro de <Canvas> : luz ambiental y direccional, un piso, OrbitControls con zoom
     limitado, el Director al centro y 7 escritorios en un círculo de radio 4.

Listo cuando: la sala gira con el dedo en el celular sin trabarse.

6.3 — Los agentes y sus estados

     Cada agente es una figura sencilla (cápsula y esfera) con su nombre y su modelo
     encima, usando <Text> de Drei.




                                                                                          26 / 65
    Colores: gris inactivo; color de la marca con brillo pulsante (animado con useFrame ) al
    pensar; verde al terminar; rojo si falló.
    Con cada evento de /api/en-vivo cambia el estado del agente y dibuja una línea
    animada del Director al especialista.

Listo cuando: lanzas un plan y ves a los agentes encenderse uno por uno.

6.4 — Detalle y repetición

    Al tocar un agente: panel lateral con modelo, temperatura, entrada, salida, tokens,
    costo y duración.
    Modo repetición: eliges una ejecución pasada y se reproducen sus pasos 10 veces
    más rápido.

Listo cuando: repites la ejecución del lunes pasado completa.

6.5 — Rendimiento

    Usa dpr={[1, 1.5]} y frameloop="demand" cuando no hay ninguna ejecución en
    curso.
    Si el navegador no soporta WebGL, muestra el Registro en su lugar.

Listo cuando: la escena va fluida en tu celular.


Paso 7 · Publicación y métricas de Markana (en local)
7.1 — App de Meta y token

 1. En developers.facebook.com, con la cuenta de Markana, crea una app para administrar
    contenido de Instagram y conéctala al portafolio de Markana. Como solo sirve a tu
    negocio, alcanza el Acceso Estándar.
 2. Genera un token de larga duración y guárdalo en .env.markana como IG_TOKEN (y el
    de la página de Facebook como FB_PAGE_TOKEN ). En el Paso 13.6 los pasas a Secret
    Manager.
 3. En local, el publicador corre con PUBLICAR_REAL=false : hace todo menos la llamada
    final a Meta y marca la pieza como publicada en modo simulado. Para una prueba de
    verdad, cámbialo a true y aprueba una pieza que puedas borrar después.
 4. Registra la cuenta en la base: insert into cuentas_sociales (red, handle,
    secreto, publica_auto) values ('instagram','@markana.cafe','markana-
    instagram', true); .
 5. Pon un recordatorio para renovar el token antes de que venza.

Listo cuando: el trabajo markana-publicar corre sin errores con el token cargado.

7.2 — Publicador




                                                                                          27 / 65
    Cada 5 minutos markana-publicar busca piezas aprobada cuya hora ya llegó y cuya
    cuenta tiene publica_auto ; crea una URL firmada de la imagen del bucket; publica en
    Instagram (crear el contenedor y luego publicarlo); guarda id_externo y marca
    publicada .
    Si falla: estado error , un aviso en la campana del panel y la pieza en rojo.
    Facebook igual, con el token de la página. TikTok y WhatsApp siguen manuales: el
    panel te muestra el texto listo para copiar.

Listo cuando: un post aprobado para dentro de 10 minutos sale solo.

7.3 — Métricas y semana completa

    markana-metricas trae cada mañana alcance, guardados, compartidos y comentarios
    a la tabla metricas .
    El lunes, el Analista lee la semana anterior antes que el Director.
    Deja correr una semana entera sin tocar nada.

Listo cuando: el plan del lunes menciona qué funcionó la semana anterior.


Paso 8 · Generador de medios: imagen, video, voces y música (en local)
Un agente nuevo, el Generador de medios, toma los prompts del Director de arte y los
guiones del Productor de video y crea las imágenes y los clips. Qué herramienta usa para
cada tipo de contenido se decide con un interruptor (feature flag) en la base de datos:
cambias una fila y la siguiente pieza ya sale con otra herramienta, sin desplegar nada.

Herramientas disponibles


 Herramienta                Tipo      Precio aproximado            Cuándo conviene

 Vertex AI: Imagen y        Imagen    Por imagen; cubierto por     Los primeros 90 días, con
 Gemini Image                         los créditos de prueba       los US$300 de prueba de
 (Google)                                                          Google Cloud (Usage.ai)

 Vertex AI: Veo             Video     De US$0.05 a US$0.75 por     Los primeros 90 días, con
 (Google)                             segundo según el modelo      los créditos
                                      (Veo3Gen)

 FLUX (Black Forest         Imagen    Desde US$0.014 por           Imágenes en volumen al
 Labs)                                imagen en su modelo          menor costo
                                      pequeño (Simplismart)

 Kling Image 4.0            Imagen    US$0.063 por imagen 2K       Imágenes de producto
                                      (Editorialge)                con referencias




                                                                                            28 / 65
 Herramienta              Tipo       Precio aproximado            Cuándo conviene

 Kling v3 Pro (vía FAL)   Video      US$0.112 por segundo sin     Animar fotos reales del
                                     audio, US$0.168 con audio    producto
                                     (TeamDay)

 Runway                   Video      Créditos de US$0.01,         Alternativa de video
                                     según los segundos
                                     (Runway)

 Google Gemini-TTS        Voz        Por tokens de audio (25      Voz principal: varias
 (Text-to-Speech)                    por segundo); un reel de     voces, diálogos entre dos
                                     30 s cuesta centavos         voces y estilo dirigido con
                                     (Google)                     instrucciones

 Google Chirp 3 HD        Voz        1 millón de caracteres       Respaldo de voz, sin costo
                                     gratis al mes; luego US$30   para este volumen
                                     por millón (Google)

 Vertex AI: Lyria         Música     US$0.06 por cada 30 s de     Música de fondo propia,
 (Google)                            música instrumental          sin problemas de
                                     (Google)                     derechos de autor

 ElevenLabs               Voz        US$0.10 por 1,000            Si quieres voces aún más
                                     caracteres; el plan gratis   naturales después de la
                                     no permite uso comercial     prueba
                                     (ModelsLab)

 FFmpeg                   Montaje    Gratis (software libre,      Unir clips, voces, música y
                                     dentro del contenedor del    subtítulos en el video final
                                     worker)


Decisión: en local se construye con el proveedor simulado; al pasar a la nube (subpaso
13.7) se empieza con Vertex AI durante los 90 días de créditos de prueba, y no se
fotografía a personas reales. Las imágenes y los videos se generan a partir de las
imágenes del libro de marca (vasos, logo, empaques, colores) usadas como referencia,
para que la IA respete cómo se ven tus productos. Antes de aprobar, revisa que el
producto generado se parezca al real.

De dónde sale cada imagen o video: tú eliges por pieza




                                                                                            29 / 65
 Modo             Qué usa el Generador                     Cuándo

 Solo libro de    Las referencias de                       Por defecto, sin fotos tuyas
 marca            referencias_marca con origen
                  libro_marca (vasos, logo,
                  empaques)

 A partir de tu   Una foto o imagen que subes desde la     Cuando tienes una foto del local,
 foto             Biblioteca del panel (origen subida ),   un producto nuevo o una
                  más las referencias de marca para        promoción
                  colores y logo

 Usar tu foto     Tu foto sin generar nada; solo se le     Cuando la foto ya está lista
 tal cual         agrega texto o marco con la plantilla
                  de la marca


En la tarjeta de cada pieza eliges el modo antes de pedir la generación; el panel guarda la
elección en la columna piezas.modo_medio . Agrégala al esquema:

 alter table piezas add column modo_medio text not null default 'libro_marca'
   check (modo_medio in ('libro_marca','desde_foto','foto_tal_cual'));
 alter table piezas add column foto_base uuid references
 referencias_marca(id);


Flujo de cada pieza, siempre con tu aprobación

 1. El Estratega decide red, formato (imagen, carrusel o video), día y hora.
 2. El Copywriter escribe el texto, los hashtags y la llamada a la acción.
 3. El Director de arte arma el prompt y elige las referencias; el Generador crea la imagen
    o el video.
 4. Tú revisas en el panel: apruebas, editas, pides otra versión o descartas. Nada sale sin
    tu aprobación.
 5. Al aprobar, el panel te dice cómo se va a publicar:
        Automático y sin costo adicional: Instagram y Facebook (API de Meta con Acceso
        Estándar). Sale solo a la hora indicada.
        Manual: TikTok (su API publica en privado si la app no está auditada), WhatsApp
        Business y Google Business. El panel arma un paquete para publicar: botón para
        descargar la imagen o el video en el formato de esa red, el texto listo para copiar
        con hashtags, la red, el día y la hora sugerida. La campana de avisos del panel te
        avisa cuando llega la hora.
 6. Al publicar a mano, marcas la pieza como publicada en el panel para que entre en las
    métricas.



                                                                                           30 / 65
Cada cuenta tiene la columna publica_auto en cuentas_sociales : en verdadero
publica sola, en falso genera el paquete.

Estilo natural: que no se note que lo hizo una IA

Todo el contenido debe verse como hecho por un equipo de marketing humano. Estas
reglas van en la Skill de cada agente y además las revisa un control automático antes de
que la pieza llegue a tu panel.

Textos (Copywriter y Community manager)

    Máximo 3 emojis por publicación, idealmente 2, y algunas sin ninguno. Nunca filas de
    emojis ni un emoji por línea.
    Máximo 3 a 5 hashtags, al final y en minúscula; nada de bloques largos de hashtags.
    Frases cortas y de largo variado, como habla la gente. Expresiones peruanas con
    moderación, si van con la marca.
    Prohibidas las muletillas típicas de IA: "descubre", "sumérgete", "en el mundo de",
    "eleva tu experiencia", "no es solo un café, es...", "¿sabías que...?" al inicio, listas con
    viñetas en un caption, y los guiones largos (—) en cada frase.
    Nada de signos de exclamación en cada oración: como mucho uno.
    Detalles concretos y reales (el nombre de la bebida, la hora, el lugar) en lugar de
    adjetivos genéricos como "increíble" o "único".
    Cada semana, variar el arranque de los textos; nunca dos publicaciones seguidas que
    empiecen igual.

Imágenes y videos (Director de arte y Generador de medios)

    Estilo de foto de celular bien tomada: luz natural, algo de grano, fondos reales; nada de
    acabado "plástico" ni brillos exagerados.
    Sin personas generadas en primer plano: manos como mucho, y revisando que no
    tengan errores.
    El texto dentro de la imagen se agrega con la plantilla de la marca, nunca generado por
    la IA (suele salir con letras raras).
    El logo y los colores salen siempre de las referencias del libro de marca.
    Videos cortos con movimientos simples (vapor, acercamiento lento, giro del vaso);
    nada de transformaciones raras.

Voces y audio

    Nada de voz de locutor de radio ni de entusiasmo exagerado; pausas naturales y
    entonación variada.
    Alternar voces entre videos de la misma semana; en diálogos, dos voces claramente
    distintas.




                                                                                                   31 / 65
      Música siempre instrumental y baja bajo la voz; algunos videos solo con música y texto
      en pantalla.

Etiqueta de IA: obligatoria en contenido realista

La regla de "que no se note" aplica al estilo, no a esconder el origen. Instagram exige
marcar como IA las fotos, videos y audios realistas, y deja de recomendar a nuevas
audiencias el contenido que no lo marca; marcarlo no le quita alcance (TechCrunch). La
música de Lyria lleva además una marca de agua invisible (SynthID) que las plataformas
pueden detectar.

      El worker activa piezas.etiqueta_ia cuando la pieza lleva imagen, video o voz
      generados con aspecto realista. Tu foto tal cual con texto encima, los gráficos y las
      animaciones estilizadas no la necesitan.
      Antes de automatizar, revisa si la API de publicación de Instagram permite marcar la
      etiqueta. Si no lo permite, esas piezas pasan al paquete manual con el aviso "activa
      Información de IA al publicar".

Control automático antes de tu aprobación

Agrega al script 005_medios.sql las reglas editables:

 create table reglas_estilo (
   id uuid primary key default gen_random_uuid(),
   tipo text not null check (tipo in
 ('frase_prohibida','max_emojis','max_hashtags','max_exclamaciones')),
      valor text not null,
      activa boolean not null default true
 );

 insert into reglas_estilo (tipo, valor) values
  ('max_emojis','3'), ('max_hashtags','5'), ('max_exclamaciones','1'),
  ('frase_prohibida','descubre'), ('frase_prohibida','sumérgete'),
  ('frase_prohibida','en el mundo de'), ('frase_prohibida','eleva tu
 experiencia'),
  ('frase_prohibida','no es solo un');


 grant select on reglas_estilo to worker_markana, panel_markana;
 grant insert, update on reglas_estilo to panel_markana;


En el worker, src/estilo.ts revisa cada texto contra esas reglas (cuenta emojis,
hashtags y signos de exclamación, y busca las frases prohibidas). Si una pieza no pasa, se
la devuelve al Copywriter con el motivo, hasta 2 veces; si sigue fallando, llega a tu panel
marcada en amarillo con lo que falló. Desde Ajustes › Estilo agregas o quitas reglas cuando
veas una muletilla que se repite.




                                                                                              32 / 65
Script 005_medios.sql (en las dos bases)

 create table proveedores_medios (
   id uuid primary key default gen_random_uuid(),
   clave text not null unique,       -- 'vertex_imagen', 'vertex_veo', 'flux',
 'kling_imagen', 'kling_video', 'runway'
   nombre text not null,
      tipo text not null check (tipo in ('imagen','video')),
      modelo text not null,             -- ID del modelo en ese proveedor
      secreto text,                     -- nombre del secreto en Secret Manager
 (null = Vertex usa la cuenta de servicio)
   costo_unidad_usd numeric(8,4),    -- por imagen o por segundo
   activo boolean not null default true
 );

 -- El interruptor: una fila por tipo de contenido
 create table medios_config (
   tipo text primary key check (tipo in ('imagen','video')),
   proveedor_id uuid not null references proveedores_medios(id),
      respaldo_id uuid references proveedores_medios(id),
      habilitado boolean not null default false,       -- apagado = solo se
 entregan prompts
   limite_mensual_usd numeric(8,2) not null default 10,
   check (respaldo_id is null or respaldo_id <> proveedor_id)
 );

 create table medios_generados (
      id uuid primary key default gen_random_uuid(),
      pieza_id uuid not null references piezas(id),
      proveedor_id uuid not null references proveedores_medios(id),
      tipo text not null, prompt text not null,
      archivo text,                     -- ruta en el bucket de la marca
      segundos int, costo_usd numeric(8,4),
   estado text not null default 'generando' check (estado in
 ('generando','ok','error')),
      error text, creado_en timestamptz not null default now()
 );


 insert into proveedores_medios (clave, nombre, tipo, modelo, secreto,
 costo_unidad_usd) values
  ('vertex_imagen','Vertex AI Imagen','imagen','MODELO_IMAGEN_VERTEX', null,
 null),
  ('vertex_veo','Vertex AI Veo','video','MODELO_VEO_VERTEX', null, null),
  ('flux','FLUX (Black Forest Labs)','imagen','MODELO_FLUX','markana-flux-
 key', 0.014),
  ('kling_imagen','Kling Image','imagen','MODELO_KLING_IMAGEN','markana-fal-




                                                                                  33 / 65
 key', 0.063),
  ('kling_video','Kling video (FAL)','video','MODELO_KLING_VIDEO','markana-
 fal-key', 0.112),
  ('runway','Runway','video','MODELO_RUNWAY','markana-runway-key', null);

 -- Arranque: Vertex para todo, apagado hasta probarlo
 insert into medios_config (tipo, proveedor_id, habilitado)
 select 'imagen', id, false from proveedores_medios where clave =
 'vertex_imagen';
 insert into medios_config (tipo, proveedor_id, habilitado)
 select 'video', id, false from proveedores_medios where clave = 'vertex_veo';


 -- Mover el interruptor: una línea
 create or replace function usar_proveedor(p_tipo text, p_clave text,
 p_habilitado boolean default true)
 returns void language sql as $$
   update medios_config set proveedor_id = (select id from proveedores_medios
 where clave = p_clave),
          habilitado = p_habilitado where tipo = p_tipo;
 $$;


 grant select on proveedores_medios, medios_config to worker_markana,
 panel_markana;
 grant select, insert, update on medios_generados to worker_markana;
 grant select on medios_generados to panel_markana;
 grant update on medios_config to panel_markana;
 grant execute on function usar_proveedor(text, text, boolean) to
 panel_markana;


Reemplaza los MODELO_* por los IDs vigentes de cada proveedor el día que lo configures.
En la base consultora , cambia el prefijo de los secretos a consultora- .

Mover el interruptor

 select usar_proveedor('imagen', 'flux');                  -- imágenes con FLUX
 select usar_proveedor('video', 'kling_video');    -- video con Kling
 select usar_proveedor('video', 'vertex_veo');     -- volver a Vertex
 select usar_proveedor('imagen', 'vertex_imagen', false); -- apagar: solo
 prompts


El panel muestra lo mismo en Ajustes › Medios: un selector por tipo, el límite mensual y lo
gastado en el mes.

Biblioteca de referencias de marca

Agrega esta tabla al script 005_medios.sql . El Director de arte elige qué referencias usar
en cada pieza, y el Generador las envía junto al prompt.



                                                                                        34 / 65
 create table referencias_marca (
   id uuid primary key default gen_random_uuid(),
   nombre text not null,             -- 'vaso 8 oz', 'logo principal',
 'empaque'
   categoria text not null check (categoria in
 ('producto','logo','empaque','patron','ambiente','foto')),
   origen text not null default 'libro_marca' check (origen in
 ('libro_marca','subida')), -- del libro de marca o subida por ti
   archivo text not null,                    -- ruta en el bucket:
 marca/referencias/...
   figma_node_id text,                       -- de qué parte del libro de marca salió
    activa boolean not null default true
 );
 alter table medios_generados add column referencias uuid[];
 grant select on referencias_marca to worker_markana, panel_markana;


8.1 — Medios simulados para construir sin la nube

Mientras construyes en tu computadora no usas Vertex AI ni ningún proveedor de pago.
El worker tiene un proveedor simulado que se activa con MEDIOS_MODO=simulado (ya
está en .env.markana y en docker-compose.yml ) y responde con la misma interfaz que
los reales, así que todo el flujo se programa y se prueba igual:


 Tipo      Qué genera el simulado

 Imagen    Con sharp , una imagen de 1080 x 1350 o 1080 x
           1920 con los colores de la marca, la referencia del
           libro de marca (si la hay), el prompt escrito encima
           y la marca de agua SIMULADO

 Video     Con FFmpeg, un clip de la duración pedida a partir
           de esa imagen, con un acercamiento lento

 Voz       Con espeak-ng (gratis, dentro del contenedor),
           cada línea del guion con una voz distinta por clave

 Música    Con FFmpeg, un fondo suave de la duración del
           video


Cada resultado se guarda en medios_generados con proveedor = 'simulado' y
costo_usd = 0 .

 1. En apps/worker/Dockerfile , después de FROM , instala las herramientas: RUN apt-
    get update && apt-get install -y ffmpeg espeak-ng && rm -rf
    /var/lib/apt/lists/* .




                                                                                    35 / 65
  2. Crea src/medios/simulado.ts (imagen y video) y src/audio/simulado.ts (voz y
    música).
  3. En src/medios/index.ts : si MEDIOS_MODO=simulado , usa siempre el simulado; si no,
    lee medios_config . Por seguridad, si existe K_SERVICE (Cloud Run) y
     MEDIOS_MODO=simulado , el worker se detiene con error.
  4. Exporta del libro de marca de Figma las imágenes de producto (vasos, logo,
    empaques) y súbelas al emulador:

 curl -X POST --data-binary @vaso.png \
   "http://localhost:4443/upload/storage/v1/b/markana-local/o?
 uploadType=media&name=marca/referencias/vaso.png"


  5. Registra cada referencia en referencias_marca con origen libro_marca .

Los adaptadores reales ( vertex.ts , flux.ts , kling.ts , runway.ts , Gemini-TTS y Lyria
en los subpasos 8.3 y 8.4) se programan aquí igual, con su interfaz y sus pruebas unitarias
con respuestas grabadas, pero se conectan de verdad recién en la nube, en los subpasos
13.7 a 13.9.

Listo cuando: en local, un plan crea piezas con imagen, video, voces y música simulados,
todas con la marca SIMULADO y costo cero.

8.2 — Generador de medios en el worker


 Archivo                                     Qué hace

  src/medios/index.ts                        Lee medios_config ; si habilitado es falso,
                                             no genera nada

  src/medios/presupuesto.ts                  Suma medios_generados.costo_usd del mes;
                                             si pasa el límite, no genera y deja un aviso en el
                                             panel

  src/medios/vertex.ts                       Llama a Imagen o Veo con el SDK de Google,
                                             autenticado con la cuenta de servicio

  src/medios/simulado.ts                     Proveedor de prueba para local
                                             (MEDIOS_MODO=simulado): imágenes y
                                             videos sin costo, con la marca SIMULADO

  src/medios/flux.ts , kling.ts ,            Un adaptador por proveedor; todos devuelven
  runway.ts                                  el mismo formato

  src/medios/guardar.ts                      Descarga el resultado, lo sube al bucket de la
                                             marca y llena piezas.archivo




                                                                                              36 / 65
Todos los adaptadores cumplen la misma interfaz, así el interruptor solo cambia cuál se
usa:

 export interface GeneradorMedios {
   generar(p: { prompt: string; tipo: 'imagen' | 'video'; referencia?: string;
                formato: '1:1' | '4:5' | '9:16'; segundos?: number }):
 Promise<{ bytes: Buffer;
                    mime: string; costoUsd: number }>;
 }


Si el proveedor principal falla dos veces, usa el respaldo de medios_config . Los videos
tardan: el adaptador consulta el estado cada 10 segundos hasta que termina.

Listo cuando: en local, con MEDIOS_MODO=simulado, un plan crea sus piezas con imagen
y video adjuntos, y las pruebas unitarias de cada adaptador real pasan con respuestas
grabadas.

Video completo con voces y música (8.3 a 8.6)

Hasta aquí el Generador entrega clips sueltos. Con estos cuatro días, cada video sale
terminado: clips, una o varias voces, música de fondo, subtítulos y cierre con el logo. Tres
agentes se reparten el trabajo:


 Agente              Qué hace                               Qué entrega

 Productor de        Escribe el guion: escenas, texto en    Guion en JSON
 video               pantalla, líneas habladas asignadas
                     a cada voz y estilo de música

 Productor de        Elige las voces del catálogo, dirige   Plan de audio en JSON; el worker
 audio               cómo dice cada línea y escribe el      genera las pistas
                     prompt de la música

 Editor de video     Arma la lista de edición: orden y      Lista de edición en JSON; el
                     recorte de clips, dónde entra cada     worker la ejecuta con FFmpeg
                     voz, volumen de la música,
                     subtítulos y cierre


Las voces y la música usan el mismo interruptor que las imágenes y los videos: dos filas
nuevas en medios_config ( voz y musica ), cada una con su proveedor, respaldo y límite
de gasto. Las voces de cada marca viven en la tabla voces , así que cambiar o agregar una
voz es editar una fila.

Script 006_audio.sql (en markana ; en consultora cambia el prefijo de los secretos y
los permisos)




                                                                                               37 / 65
-- 1. Nuevos tipos para el interruptor
alter table proveedores_medios drop constraint proveedores_medios_tipo_check;
alter table proveedores_medios add constraint proveedores_medios_tipo_check
  check (tipo in ('imagen','video','voz','musica'));
alter table medios_config drop constraint medios_config_tipo_check;
alter table medios_config add constraint medios_config_tipo_check
  check (tipo in ('imagen','video','voz','musica'));


insert into proveedores_medios (clave, nombre, tipo, modelo, secreto,
costo_unidad_usd) values
 ('google_tts_gemini','Google Gemini-TTS','voz','gemini-2.5-flash-tts', null,
null),
 ('google_tts_chirp3','Google Chirp 3 HD','voz','chirp3-hd', null, 0.00003),
-- por carácter
 ('elevenlabs','ElevenLabs','voz','eleven_multilingual_v2','markana-
elevenlabs-key', 0.0001),
 ('vertex_lyria','Vertex AI Lyria','musica','lyria-002', null, 0.06);
-- por 30 s


insert into medios_config (tipo, proveedor_id, respaldo_id, habilitado,
limite_mensual_usd)
select 'voz', p.id, r.id, false, 5 from proveedores_medios p,
proveedores_medios r
 where p.clave = 'google_tts_gemini' and r.clave = 'google_tts_chirp3';
insert into medios_config (tipo, proveedor_id, habilitado,
limite_mensual_usd)
select 'musica', id, false, 5 from proveedores_medios where clave =
'vertex_lyria';

-- 2. Catálogo de voces de la marca
create table voces (
  id           uuid primary key default gen_random_uuid(),
  clave        text not null unique,      -- 'narradora', 'barista',
'cliente'
  descripcion text not null,              -- quién es y cuándo usarla
  proveedor_id uuid not null references proveedores_medios(id),
     voz_id       text not null,             -- nombre de la voz en el proveedor
     idioma       text not null default 'es-MX',
     estilo       text,                      -- tono, ritmo y acento por defecto
     activa       boolean not null default true
);


insert into voces (clave, descripcion, proveedor_id, voz_id, estilo)
select v.clave, v.descripcion, p.id, v.voz_id, v.estilo
from proveedores_medios p, (values
 ('narradora','Voz principal de la marca en los reels','VOZ_1',



                                                                              38 / 65
   'cálida y cercana, ritmo tranquilo, español latinoamericano neutro, sin
 tono de locutor'),
  ('barista','Quien prepara el café; habla poco y con confianza','VOZ_2',
   'relajado y amable, frases cortas, una sonrisa en la voz'),
  ('cliente','Cliente frecuente en diálogos breves','VOZ_3',
   'natural y espontánea, como hablando con un amigo')
 ) as v(clave, descripcion, voz_id, estilo)
 where p.clave = 'google_tts_gemini';


 create or replace function usar_voz(p_clave text, p_proveedor text, p_voz_id
 text)
 returns void language sql as $$
   update voces set proveedor_id = (select id from proveedores_medios where
 clave = p_proveedor),
                       voz_id = p_voz_id
       where clave = p_clave;
 $$;


 -- 3. Pistas y montaje de cada video
 alter table medios_generados add column rol text;             -- 'clip', 'voz',
 'musica', 'final'
 alter table piezas add column etiqueta_ia boolean not null default false;


 create table montajes (
   id            uuid primary key default gen_random_uuid(),
   pieza_id      uuid not null references piezas(id),
   edl                jsonb not null,               -- lista de edición del Editor de
 video
      archivo_final text,
      duracion_s    numeric(5,2),
      estado        text not null default 'pendiente'
                      check (estado in ('pendiente','renderizando','ok','error')),
      error           text,
      creado_en       timestamptz not null default now()
 );

 grant select on voces, montajes to worker_markana, panel_markana;
 grant insert, update on montajes to worker_markana;
 grant insert, update on voces to panel_markana;
 grant execute on function usar_voz(text, text, text) to panel_markana;


8.3 — Voces

 1. Activa la API: gcloud services enable texttospeech.googleapis.com . La cuenta
      de servicio del worker ya tiene acceso a Vertex; dale también el rol de usuario de Text-
      to-Speech si la consola lo pide.



                                                                                          39 / 65
 2. Ejecuta 006_audio.sql en markana con psql , igual que los scripts del Paso 3.
 3. Abre Vertex AI Studio › Media Studio › voz. Escribe una línea real de Markana (por
    ejemplo, "El latte de hoy sale con canela, te esperamos hasta las 11") y prueba varias
    voces y estilos.
 4. Elige tres voces que suenen distintas entre sí y guárdalas: select
    usar_voz('narradora','google_tts_gemini','<nombre de la voz>'); , y lo mismo
    para barista y cliente .
 5. Crea src/audio/tts.ts en el worker: un adaptador por proveedor (Gemini-TTS,
    Chirp 3 HD, ElevenLabs) que recibe las líneas del Productor de audio, genera cada una
    con su voz y su estilo, y sube los archivos al bucket de la marca con rol = 'voz' . Para
    diálogos usa el modo de varios hablantes de Gemini-TTS.
 6. Enciende el interruptor: select usar_proveedor('voz','google_tts_gemini'); .

Listo cuando: una línea de prueba genera un MP3 en el bucket de Markana y suena natural
al escucharla en el celular.

8.4 — Música

 1. Crea src/audio/musica.ts : recibe el prompt de música del Productor de audio, llama
    a Lyria en Vertex AI y guarda el resultado con rol = 'musica' . Lyria genera
    fragmentos instrumentales de unos 30 segundos, suficientes para un reel.
 2. Prueba tres estilos que encajen con la marca (por ejemplo, lo-fi cálido, acústico suave,
    bossa tranquila) y escucha cuál va mejor con Markana.
 3. Enciende el interruptor: select usar_proveedor('musica','vertex_lyria'); .

Listo cuando: tienes tres pistas instrumentales guardadas y elegiste un estilo por defecto
en la ficha de la marca.

8.5 — Montaje con FFmpeg

 1. Agrega FFmpeg al contenedor del worker: en apps/worker/Dockerfile , después de
    FROM , añade RUN apt-get update && apt-get install -y ffmpeg && rm -rf
    /var/lib/apt/lists/* .
 2. Dale a Docker Desktop al menos 4 GB de memoria (Settings › Resources): el montaje
    con FFmpeg la necesita. En la nube, el trabajo sube a 2 GB y 2 CPU en el Paso 13.6.
 3. Crea src/editor/render.ts : lee la lista de edición del Editor de video, une los clips
    en 1080 x 1920, mezcla voces y música, quema los subtítulos con la tipografía de la
    marca y agrega el cierre con el logo. El paso central es este:




                                                                                          40 / 65
 ffmpeg -i clips.mp4 -i voces.wav -i musica.wav -filter_complex \
  "[0:v]subtitles=subs.ass[v]; \
    [1:a]asplit=2[vz1][vz2]; \
    [2:a]volume=0.35[m]; \
   [m][vz1]sidechaincompress=threshold=0.03:ratio=8[mb]; \
   [vz2][mb]amix=inputs=2:duration=longest,loudnorm=I=-14:TP=-1.5[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -preset veryfast -crf 20 -r 30 \
  -c:a aac -b:a 160k final.mp4


La música baja sola cuando hay voz ( sidechaincompress ) y el volumen final queda en -14
LUFS, el nivel habitual de las redes.

 4. Guarda el resultado en el bucket, actualiza montajes a ok y pon la ruta en
    piezas.archivo .

Listo cuando: un reel de 20 segundos con dos voces, música y subtítulos se arma solo en
menos de 5 minutos.

8.6 — Aprobar el video en el panel

 1. En la tarjeta de cada video del panel, agrega un reproductor, el guion con quién dice
    cada línea, las voces usadas y el costo de generarlo.
 2. Botones: Aprobar, Otra voz, Otra música, Volver a montar y Descartar. Cada uno
    vuelve a correr solo la parte necesaria.
 3. En Ajustes › Voces, una tabla para escuchar, cambiar y agregar voces sin tocar SQL.

Listo cuando: apruebas un video desde el celular y, si pides otra voz, el video nuevo llega
en unos minutos sin rehacer los clips.


Paso 9 · Contenido local, formato por pieza y alternativas con tu feedback (en
local)
Con esta fase la agencia piensa como un equipo de Lima: conoce los distritos donde
vendes, las fechas que importan en el Perú y lo que está de moda esa semana. Para cada
pieza decide si va texto e imagen, texto y video o solo video, y en qué red publicarla. Si no
te gusta una propuesta, escribes qué cambiar y recibes alternativas nuevas.

Cómo elige la agencia el contenido de cada semana

 1. Fechas: el Director lee las fechas clave de los próximos 14 días (feriados, fechas
    comerciales, fechas de tus distritos).
 2. Tendencias: el domingo en la noche, el Investigador guarda lo que está de moda en el
    Perú: búsquedas de Google, hashtags de TikTok, noticias y el clima de tus distritos.
    Descarta todo lo que toque temas vetados.




                                                                                           41 / 65
 3. Ideas: cada idea debe conectar con una fecha, una tendencia o algo concreto de tus
    distritos, y dice cuál es esa conexión.
 4. Formato y red: el Estratega elige la combinación y la red de cada pieza con la matriz de
    abajo y deja escrito el motivo.
 5. Tus preferencias: todos los agentes leen las reglas aprendidas de tus comentarios
    anteriores.

Matriz de combinación y red


 Combinación        Cuándo la elige                        Redes donde funciona mejor

 Texto e            Producto del día, horario, aviso con   Instagram (publicación o historia),
 imagen             una sola idea                          Facebook, Google Business, estado
                                                           de WhatsApp

 Texto y            Menú, combos, paso a paso,             Instagram, Facebook
 carrusel           comparar opciones

 Texto y video      Reel que cuenta algo y termina         Instagram Reels, Facebook, TikTok
                    invitando a venir

 Solo video         Ambiente, momento o tendencia          TikTok, historias de Instagram,
                    de audio que se entiende sin leer      estado de WhatsApp

 Solo texto         Aviso urgente: cambio de               Estado de WhatsApp, Google
                    ubicación, cerrado por feriado         Business, Facebook


Una pieza tiene una red principal y puede tener redes extra con su texto adaptado (por
ejemplo, el mismo video en Reels y en TikTok con distinto caption).

Fechas clave de 2027 que vienen cargadas

Los 16 feriados nacionales de 2027 (Trámites Perú) más fechas comerciales. El Día del Café
Peruano es el cuarto viernes de agosto (Andina) y para Markana tiene la máxima
relevancia. El Gobierno evaluaba pasar a lunes algunos feriados de 2027 sin norma
publicada a diciembre de 2026 (KOM); si sale, corriges las fechas desde el panel.

Script 007_contexto_y_feedback.sql (en markana ; en consultora cambia los
permisos)

 -- 1. Dónde vendes
 create table distritos_objetivo (
   id       uuid primary key default gen_random_uuid(),
   nombre        text not null unique,              -- 'Miraflores', 'Surquillo'
   peso          int not null default 3 check (peso between 1 and 5),   --
 prioridad




                                                                                             42 / 65
     latitud   numeric(9,6), longitud numeric(9,6), -- para el clima
     notas     text,                              -- aniversario, ferias, dónde
se para el carrito
  activo   boolean not null default true
);

-- 2. Calendario editable
create table fechas_clave (
  id          uuid primary key default gen_random_uuid(),
  fecha       date not null,
  nombre      text not null,
  tipo        text not null check (tipo in
('feriado','comercial','local','marca')),
  distrito_id uuid references distritos_objetivo(id),  -- null = todo el
Perú
  relevancia int not null default 3 check (relevancia between 1 and 5),
  idea_base      text,                                     -- cómo conecta con
la marca
     unique (fecha, nombre)
);


insert into fechas_clave (fecha, nombre, tipo, relevancia) values
 ('2027-01-01','Año Nuevo','feriado',3), ('2027-03-25','Jueves
Santo','feriado',2),
 ('2027-03-26','Viernes Santo','feriado',2), ('2027-05-01','Día del
Trabajo','feriado',2),
 ('2027-06-07','Batalla de Arica y Día de la Bandera','feriado',2),
 ('2027-06-29','San Pedro y San Pablo','feriado',2),
 ('2027-07-23','Día de la Fuerza Aérea del Perú','feriado',1),
 ('2027-07-28','Fiestas Patrias','feriado',5), ('2027-07-29','Fiestas
Patrias','feriado',4),
 ('2027-08-06','Batalla de Junín','feriado',1), ('2027-08-30','Santa Rosa de
Lima','feriado',3),
 ('2027-10-08','Combate de Angamos','feriado',1), ('2027-11-01','Todos los
Santos','feriado',2),
 ('2027-12-08','Inmaculada Concepción','feriado',2), ('2027-12-09','Batalla
de Ayacucho','feriado',1),
 ('2027-12-25','Navidad','feriado',5),
 ('2027-02-14','San Valentín','comercial',4), ('2027-05-09','Día de la
Madre','comercial',5),
 ('2027-06-20','Día del Padre','comercial',4), ('2027-07-15','Pago de
gratificaciones','comercial',3),
 ('2027-08-27','Día del Café Peruano','comercial',5),
 ('2027-10-31','Día de la Canción Criolla','comercial',4),
 ('2027-12-15','Pago de gratificaciones','comercial',3);




                                                                                  43 / 65
-- 3. Lo que está de moda esa semana
create table tendencias (
  id         uuid primary key default gen_random_uuid(),
  semana     date not null,
  fuente     text not null check (fuente in
('google_trends','tiktok','noticias','clima','manual')),
     tema       text not null, detalle text, enlace text,
     relevancia int check (relevancia between 1 and 5),
     usar       boolean not null default false,
     motivo      text,                        -- por qué sí o por qué no
     creada_en   timestamptz not null default now()
);


-- 4. Temas que nunca se tocan
create table temas_vetados (
     id uuid primary key default gen_random_uuid(),
     tema text not null unique,
  palabras text[] not null default '{}',      -- palabras clave que revisa
src/estilo.ts
  activo boolean not null default true
);
insert into temas_vetados (tema) values
 ('política y elecciones'), ('tragedias, accidentes y fallecimientos'),
 ('religión, salvo saludos en feriados religiosos'),
 ('rivalidades entre clubes de fútbol'), ('competidores mencionados por
nombre');


-- 5. Formato, red y versiones de cada pieza
alter table piezas
     add column combinacion text check (combinacion in


('texto_imagen','texto_carrusel','texto_video','solo_video','solo_texto')),
  add column red text check (red in
('instagram','facebook','tiktok','whatsapp','google_business')),
  add column redes_extra jsonb not null default '[]',        -- [{"red": "tiktok",
"texto": "..."}]
  add column motivo text,                                    -- por qué ese
formato y esa red
  add column contexto jsonb,                                 -- fecha, tendencia o
distrito que la motiva
     add column version int not null default 1,
     add column pieza_padre_id uuid references piezas(id);


alter table piezas drop constraint piezas_estado_check;
alter table piezas add constraint piezas_estado_check
     check (estado in




                                                                                44 / 65
 ('borrador','rehaciendo','aprobada','publicada','descartada','error'));


 -- 6. Tu feedback y lo que la agencia aprende de él
 create table feedback (
   id           uuid primary key default gen_random_uuid(),
   pieza_id     uuid references piezas(id),             -- null = comentario
 sobre todo el plan
   ejecucion_id uuid references ejecuciones(id),
   texto        text not null check (length(texto) >= 10),
   cambiar      text[] not null default '{todo}',    -- texto, imagen, video,
 audio, formato, red, horario, todo
      alternativas int not null default 2 check (alternativas between 1 and 3),
      ronda        int not null default 1 check (ronda between 1 and 3),
      estado      text not null default 'pendiente'
                  check (estado in ('pendiente','procesando','listo','error')),
      creado_en   timestamptz not null default now()
 );

 create table preferencias_marca (
   id               uuid primary key default gen_random_uuid(),
   regla            text not null,     -- 'Prefiere videos solo con música, sin
 voz'
   origen         text not null default 'feedback' check (origen in
 ('feedback','manual')),
   veces          int not null default 1,
      activa        boolean not null default false,    -- la activas tú desde el
 panel
    actualizada_en timestamptz not null default now()
 );

 alter table ejecuciones drop constraint ejecuciones_tipo_check;
 alter table ejecuciones add constraint ejecuciones_tipo_check
   check (tipo in
 ('plan_semanal','metricas','respuestas','rehacer','tendencias'));

 grant select on distritos_objetivo, fechas_clave, tendencias, temas_vetados,
   feedback, preferencias_marca to worker_markana, panel_markana;
 grant insert, update on tendencias, feedback, preferencias_marca to
 worker_markana;
 grant insert, update, delete on distritos_objetivo, fechas_clave,
 temas_vetados,
   preferencias_marca to panel_markana;
 grant insert on feedback to panel_markana;
 grant update (usar) on tendencias to panel_markana;


9.1 — Distritos y fechas



                                                                                  45 / 65
 1. Ejecuta 007_contexto_y_feedback.sql en markana con psql .
 2. En el panel, Ajustes › Público: agrega tus distritos con su prioridad. Para las
    coordenadas, en Google Maps haz clic derecho sobre el punto donde vendes y copia
    los dos números.
 3. En Ajustes › Calendario revisa las fechas cargadas, ajusta la relevancia para tu negocio
    y agrega las locales: aniversario de cada distrito, ferias, eventos del parque donde te
    paras.
 4. En Ajustes › Temas vetados revisa la lista y agrega lo que no quieras tocar nunca.

Listo cuando: el panel muestra tus distritos y las fechas de los próximos 30 días.

9.2 — Tendencias de Perú

 1. En el worker crea src/tendencias/ con un lector por fuente:
        google.ts : las búsquedas en tendencia del Perú desde el feed RSS público de
        Google Trends ( geo=PE ). Google tiene una API oficial de Trends en fase alfa, con
        acceso por solicitud (Google); si te la aprueban, la cambias aquí.
        tiktok.ts : hashtags en tendencia del Perú del Creative Center de TikTok, por
        Apify. TikTok no ofrece una API pública para esas tendencias (Apify), así que el
        worker llama al actor data_xplorer/tiktok-trends con el cliente oficial apify-
        client y la variable APIFY_TOKEN (en local viene de .env.markana ; en la nube,
        del secreto markana-apify del Paso 11.8). Entrada: { "trendType": "hashtags",
        "countryCode": "PE", "hashtagPeriod": "7", "maxItems": 50 } . Guarda
        cada resultado en tendencias con fuente = 'tiktok' . Si una corrida falla o
        devuelve 0 filas, reintenta una vez; si vuelve a fallar, sigue con las otras fuentes y
        deja un aviso en el panel.
        noticias.ts : titulares de RPP, Andina y El Comercio por RSS.

        clima.ts : pronóstico de la semana para cada distrito con una API de clima (revisa
        que su licencia permita uso comercial).
 2. Prueba la recolección en local con docker compose exec worker-markana node
    dist/lanzar.js tendencias , o deja que el programador local la corra el domingo a las
    8 p.m. El trabajo markana-tendencias y su horario en la nube se crean en el Paso 13.6.
 3. El Investigador puntúa cada tendencia de 1 a 5 según tu público y tus distritos, marca
    usar en las que valen y explica el motivo; las que tocan temas vetados quedan
    descartadas.
 4. En el panel, Semana › Tendencias te muestra la lista para que actives o apagues alguna
    antes del lunes.

Listo cuando: el lunes el plan cita al menos una fecha o tendencia real de esa semana en el
campo contexto de sus piezas.




                                                                                            46 / 65
9.3 — Formato y red por pieza

 1. Actualiza los Skills del Director y del Estratega con la versión de la pestaña Skills y
    reinicia el worker local ( docker compose restart worker-markana ).
 2. En src/piezas.ts , valida cada pieza antes de guardarla: que la combinación tenga
    los archivos que necesita (un video si es solo video), que la red esté activa y que el
    motivo no esté vacío.
 3. En la tarjeta del panel muestra la combinación, la red principal, las redes extra y el
    motivo, con la opción de cambiar la red a mano.

Listo cuando: el plan de la semana mezcla al menos tres combinaciones distintas y cada
pieza explica por qué va en esa red.

9.4 — Pedir alternativas con tu feedback

 1. En local, el panel lanza el rehacer llamando al worker ( LANZADOR=local , Paso 2.3). El
    trabajo markana-rehacer de la nube y su permiso se crean en el Paso 13.6.
 2. En la tarjeta de cada pieza, el botón Pedir alternativas abre un formulario: qué no te
    gustó (texto obligatorio), qué cambiar (texto, imagen, video, audio, formato, red u
    horario) y cuántas alternativas quieres (1 a 3). También hay un botón para comentar el
    plan completo.
 3. Al enviar, el panel guarda la fila en feedback y lanza markana-rehacer con
    FEEDBACK_ID .
 4. El worker le pasa al Director la pieza original, tu comentario, los comentarios
    anteriores de esa pieza y tus preferencias. Solo vuelve a correr los agentes de lo que
    marcaste (si pediste otro texto, no regenera el video).
 5. Las alternativas se guardan como piezas nuevas con version + 1 y pieza_padre_id ;
    llegan al panel lado a lado con la original y aparece un aviso en la campana del panel.
 6. Eliges una (las demás quedan descartadas) o vuelves a pedir. Después de 3 rondas, el
    panel te sugiere editarla a mano.

Listo cuando: rechazas una pieza con "muy formal, más cercano y sin voz" y en menos de
10 minutos llegan dos alternativas que lo cumplen.

9.5 — Que la agencia aprenda de tu feedback

 1. El Analista revisa cada lunes los comentarios de las últimas 4 semanas y propone
    reglas en preferencias_marca cuando un pedido se repite (por ejemplo, "menos
    emojis en historias" dicho 3 veces).
 2. En Ajustes › Preferencias apruebas, editas o borras cada regla; solo las activas se
    agregan a todos los Skills como {{preferencias}} .

Listo cuando: una preferencia que aprobaste se nota en el plan del lunes siguiente.




                                                                                              47 / 65
Paso 10 · Prueba completa en local
Antes de crear nada en la nube, la agencia tiene que funcionar entera en tu computadora.
Si algo falla aquí, se arregla aquí: es más rápido y no cuesta.

10.1 — Una semana simulada de punta a punta

 1. Levanta todo: docker compose up --build .
 2. Corre las tendencias: docker compose exec worker-markana node dist/lanzar.js
    tendencias . Revisa Semana › Tendencias en http://localhost:3000 .
 3. Corre el plan: docker compose exec worker-markana node dist/lanzar.js
    plan_semanal . Mira a los agentes en la vista 3D.
 4. Revisa el plan, edita una pieza, pide alternativas a otra con un comentario, elige una
    alternativa y aprueba el resto.
 5. Deja que el programador local corra el publicador en modo simulado
    ( PUBLICAR_REAL=false ) y comprueba que las piezas pasan a publicadas y que los
    paquetes manuales aparecen en Publicar.
 6. Haz una sola prueba real: PUBLICAR_REAL=true , una pieza de imagen en Instagram
    que puedas borrar después.
 7. Corre las métricas: docker compose exec worker-markana node dist/lanzar.js
    metricas .

10.2 — Pruebas automáticas

 npm test                         # Vitest: lógica del worker y rutas de API
 npx playwright test              # pantallas del panel en 1440 y 390 px


Marca en la pestaña Historias de usuario los criterios de aceptación de prioridad Alta que
ya pasan.

10.3 — Revisión de seguridad antes de subir

 node --version                                     # 26.15.0 o superior
 npm audit --omit=dev --audit-level=high            # sin vulnerabilidades altas ni
 críticas
 npx gitleaks detect                         # ninguna clave en el repositorio
 docker pull node:26-slim && docker compose build --no-cache
 docker scout cves agencia-worker            # o: trivy image agencia-worker


Si npm audit o el escaneo de la imagen muestran algo alto o crítico, actualiza la
dependencia o la imagen base antes de seguir.

10.4 — Congelar la versión que vas a subir

 1. Haz commit de todo y crea la etiqueta: git tag v1.0.0 && git push --tags .



                                                                                             48 / 65
 2. Anota en el README qué variables de .env usa cada servicio: son las mismas que
    crearás como secretos en la nube.

Listo cuando: corriste una semana simulada sin errores, pasan las pruebas automáticas, no
hay vulnerabilidades altas ni críticas y tienes la etiqueta v1.0.0 .


Paso 11 · Cuenta y servicios de Google Cloud
Con la agencia programada y probada en tu computadora (Paso 10), recién ahora entras a
Google Cloud: creas la cuenta y el proyecto, y luego los servicios que no dependen de tu
código. Los que sí dependen de él (los trabajos y el panel en Cloud Run, Cloud Scheduler,
IAP y Cloud Build) se crean en el Paso 13; la tabla te dice dónde.


 Servicio             Nombre en el proyecto         Para qué sirve       Se crea en

 Cuenta, proyecto,     agencia-agentes              Contenedor de        11.1 y 11.2
 facturación y                                      todo y control de
 presupuesto                                        gasto

 APIs                 —                             Activar cada         11.3
                                                    servicio

 IAM: cuentas de       sa-panel , sa-worker-        Que cada pieza       11.3
 servicio             markana , sa-worker-          solo vea lo suyo
                      consultora , sa-
                      scheduler

 Artifact Registry     agencia                      Guardar las          11.3
                                                    imágenes de los
                                                    contenedores

 Cloud SQL para        agencia-db , con las         Datos de cada        11.4 (los scripts, en
 Postgres 16          bases markana y               marca                el Paso 12)
                       consultora

 Secret Manager        markana-* y                  Claves y tokens,     11.5 y 11.8 (Meta en
                       consultora-*                 separados por        13.6, otros
                                                    marca                proveedores en
                                                                         13.8)

 Cloud Storage         TU_ID_DE_PROYECTO-           Imágenes, videos y   11.6
                      markana ,                     audios de cada
                       TU_ID_DE_PROYECTO-           marca
                      consultora




                                                                                            49 / 65
 Servicio            Nombre en el proyecto        Para qué sirve         Se crea en

 Vertex AI y Text-   —                            Imagen, video,         11.7 (pruebas en
 to-Speech                                        música y voz           13.7)
                                                  reales

 Cloud Monitoring    Alerta "trabajo fallido"     Correo si algo falla   11.9
 y Logging                                        en la nube

 Cloud Run Jobs       markana-plan , markana-     Ejecutar los           13.1 y 13.6
                     metricas , markana-          agentes y el
                     publicar , markana-          publicador
                     tendencias , markana-
                     rehacer

 Cloud Run            panel                       La web                 13.2
 (servicio)

 Identity-Aware      Sobre el servicio panel      Que solo tu cuenta     13.3
 Proxy (IAP)                                      abra el panel

 Cloud Build         Disparador desde GitHub      Construir y            13.4
                                                  desplegar al hacer
                                                  push

 Cloud Scheduler      markana-plan-lunes ,        Horarios               13.5 y 13.6
                      markana-metricas-           automáticos
                     diarias , markana-
                     publicar , markana-
                     tendencias-domingo


11.1 — Crear la cuenta de Google Cloud

 1. Entra a cloud.google.com con la cuenta del paso 1.2 y pulsa Comenzar gratis.
 2. Elige Perú como país, acepta los términos y registra tu tarjeta. Google no te cobra
    hasta que pases a una cuenta pagada; mientras tanto usas los créditos de prueba.
 3. Anota en tu gestor la fecha en que vencen los créditos (90 días desde hoy).
 4. El proyecto, la facturación y el presupuesto se configuran en el subpaso 11.2.

Listo cuando: console.cloud.google.com abre sin pedirte nada más y muestra tus créditos
en Facturación.

11.2 — Proyecto, facturación, presupuesto y gcloud

 1. Entra a console.cloud.google.com con tu cuenta de Google y acepta los términos. Si es
   tu primera vez, Google ofrece créditos de prueba.




                                                                                            50 / 65
 2. Arriba, en el selector de proyectos, elige Nuevo proyecto. Nombre: agencia-
   agentes . Anota el ID del proyecto que te asigna.
 3. Ve a Facturación y vincula una cuenta de facturación con tu tarjeta.
 4. En Facturación › Presupuestos y alertas crea un presupuesto de US$40 al mes con
    alertas al 50%, 90% y 100%, enviadas a tu correo.
 5. Instala la herramienta de línea de comandos gcloud en tu computadora y ejecuta:

 gcloud auth login
 gcloud config set project TU_ID_DE_PROYECTO
 gcloud config set run/region southamerica-west1


La región southamerica-west1 (Santiago) es la más cercana a Lima.

Listo cuando: gcloud config list muestra tu proyecto y la región.

11.3 — Activar servicios y crear cuentas de servicio

 1. Activa las APIs que vas a usar:

 gcloud services enable run.googleapis.com sqladmin.googleapis.com \
   secretmanager.googleapis.com artifactregistry.googleapis.com \
   cloudbuild.googleapis.com cloudscheduler.googleapis.com \
   storage.googleapis.com iap.googleapis.com iam.googleapis.com \
   iamcredentials.googleapis.com aiplatform.googleapis.com \
   texttospeech.googleapis.com logging.googleapis.com \
   monitoring.googleapis.com cloudresourcemanager.googleapis.com


 2. Crea una cuenta de servicio por cada pieza y por cada marca. Cada una solo tendrá los
    permisos de lo suyo:

 gcloud iam service-accounts create sa-panel --display-name="Panel web"
 gcloud iam service-accounts create sa-worker-markana --display-name="Worker
 Markana"
 gcloud iam service-accounts create sa-worker-consultora --display-
 name="Worker Consultora"
 gcloud iam service-accounts create sa-scheduler --display-name="Programador"


 3. Crea el repositorio de imágenes:

 gcloud artifacts repositories create agencia \
   --repository-format=docker --location=southamerica-west1


Listo cuando: gcloud iam service-accounts list muestra las 4 cuentas y el repositorio
agencia aparece en Artifact Registry.

11.4 — Cloud SQL: instancia, bases y usuarios



                                                                                      51 / 65
 1. En la consola ve a SQL › Crear instancia › PostgreSQL.
 2. Completa:
        ID de instancia: agencia-db
        Contraseña del usuario postgres : genera una larga y guárdala en tu gestor.
        Versión: PostgreSQL 16.
        Edición: Enterprise, configuración Desarrollo (la más pequeña: 1 vCPU
        compartida).
        Región: southamerica-west1 , zona única.
        Almacenamiento: SSD de 10 GB, con aumento automático activado.
        Copias de seguridad automáticas: activadas, a las 4:00 hora de Lima.
 3. Pulsa Crear instancia y espera unos 10 minutos.
 4. Crea las dos bases:

 gcloud sql databases create markana --instance=agencia-db
 gcloud sql databases create consultora --instance=agencia-db


 5. Crea los usuarios. Genera cada contraseña con tu gestor y guárdala en la bóveda de
    su marca:

 gcloud sql users create worker_markana          --instance=agencia-db --
 password='CLAVE_1'
 gcloud sql users create panel_markana     --instance=agencia-db --
 password='CLAVE_2'
 gcloud sql users create worker_consultora --instance=agencia-db --
 password='CLAVE_3'
 gcloud sql users create panel_consultora --instance=agencia-db --
 password='CLAVE_4'


Listo cuando: la instancia aparece en verde con las dos bases y los cuatro usuarios.

11.5 — Secret Manager: secretos por marca

Cada secreto lleva el prefijo de su marca, y solo la cuenta de servicio de esa marca puede
leerlo.




                                                                                        52 / 65
 # Markana (repite con consultora-*). Usa los mismos valores de tus archivos
 .env locales
 printf 'CLAVE_WORKER_MARKANA' | gcloud secrets create markana-db-worker --
 data-file=-
 printf 'TU_API_KEY_OPENCODE_MARKANA' | gcloud secrets create markana-
 opencode-key --data-file=-

 # Solo el worker de Markana puede leer los secretos de Markana
 for s in markana-db-worker markana-opencode-key; do
   gcloud secrets add-iam-policy-binding $s \
      --member="serviceAccount:sa-worker-
 markana@TU_ID_DE_PROYECTO.iam.gserviceaccount.com" \
      --role="roles/secretmanager.secretAccessor"
 done


Para el panel crea también markana-db-panel y consultora-db-panel , y dale acceso
solo a sa-panel .

Listo cuando: gcloud secrets list muestra los secretos de ambas marcas y cada uno
tiene una sola cuenta de servicio con acceso.

11.6 — Cloud Storage y permiso para conectarse a Cloud SQL

 gcloud storage buckets create gs://TU_ID_DE_PROYECTO-markana \
   --location=southamerica-west1 --uniform-bucket-level-access --public-
 access-prevention
 gcloud storage buckets create gs://TU_ID_DE_PROYECTO-consultora \
   --location=southamerica-west1 --uniform-bucket-level-access --public-
 access-prevention


 # Cada worker solo escribe en su bucket; el panel sube archivos a los dos
 gcloud storage buckets add-iam-policy-binding gs://TU_ID_DE_PROYECTO-markana
 \
   --member="serviceAccount:sa-worker-
 markana@TU_ID_DE_PROYECTO.iam.gserviceaccount.com" \
   --role="roles/storage.objectAdmin"

 # Permiso para conectarse a Cloud SQL (para las tres cuentas que lo usan)
 for sa in sa-panel sa-worker-markana sa-worker-consultora; do
   gcloud projects add-iam-policy-binding TU_ID_DE_PROYECTO \
        --member="serviceAccount:$sa@TU_ID_DE_PROYECTO.iam.gserviceaccount.com" \
        --role="roles/cloudsql.client"
 done


Repite el permiso del bucket para la consultora y para sa-panel en ambos buckets.




                                                                                    53 / 65
Listo cuando: ninguno de los dos buckets es público y cada worker tiene permiso solo
sobre el suyo.

11.7 — Vertex AI y Text-to-Speech

 1. En la consola abre Vertex AI y pulsa Habilitar todas las APIs recomendadas si te lo
    pide.
 2. Da a cada worker permiso para usar Vertex AI. La voz de Chirp 3 HD usa la API de Text-
    to-Speech que activaste en 2.2.

 for sa in sa-worker-markana sa-worker-consultora; do
   gcloud projects add-iam-policy-binding TU_ID_DE_PROYECTO \
     --member="serviceAccount:$sa@TU_ID_DE_PROYECTO.iam.gserviceaccount.com" \
     --role="roles/aiplatform.user"
 done


 3. En Vertex AI › Model Garden comprueba qué modelos de imagen, video y música
    están disponibles y en qué región. Si alguno no existe en southamerica-west1 , el
    worker lo llamará en us-central1 ; anótalo para el Paso 8.1.

Listo cuando: las dos cuentas de servicio tienen el rol aiplatform.user y tienes la lista
de modelos con su región.

11.8 — Secretos de servicios externos

 printf 'TOKEN_APIFY' | gcloud secrets create markana-apify --data-file=-


 gcloud secrets add-iam-policy-binding markana-apify \
   --member="serviceAccount:sa-worker-
 markana@TU_ID_DE_PROYECTO.iam.gserviceaccount.com" \
   --role="roles/secretmanager.secretAccessor"


La consultora no lleva secreto de Apify hasta que la actives.

Listo cuando: gcloud secrets list muestra markana-apify y solo sa-worker-markana
puede leerlo.

11.9 — Alerta de errores por correo

 1. En Monitoring › Alertas › Crear política elige la métrica de ejecuciones completadas
    de los trabajos de Cloud Run y filtra por resultado fallido.
 2. Condición: más de 0 en 5 minutos.
 3. Canal de notificación: el correo de la cuenta del paso 1.2.
 4. Nombre: trabajo-fallido .

Listo cuando: la política aparece activa con tu correo como canal.




                                                                                          54 / 65
Listo cuando del Paso 11 completo

    El proyecto tiene facturación y un presupuesto con alertas.
    Las 4 cuentas de servicio existen y el repositorio agencia está en Artifact Registry.
    Cloud SQL está en verde con las bases markana y consultora y sus usuarios.
    Todos los secretos existen y cada uno lo lee una sola cuenta de servicio.
    Los dos buckets son privados.
    Los workers tienen permiso de Vertex AI.
    La alerta de errores está activa.


Paso 12 · Base de datos en Cloud SQL
La base de la nube se arma con los mismos scripts que ya probaste en local, en el mismo
orden.

12.1 — Conectarte con Cloud SQL Auth Proxy

 1. Instala Cloud SQL Auth Proxy (desde la documentación de Cloud SQL). Te conecta de
    forma segura sin abrir la base a internet.
 2. Déjalo corriendo en una terminal. Usa el puerto 5433 para no chocar con tu Postgres
    local, que usa el 5432:

 cloud-sql-proxy TU_ID_DE_PROYECTO:southamerica-west1:agencia-db --port 5433


12.2 — Ejecutar los scripts 001 a 007

 for f in 001_esquema 002_catalogo 003_marca_markana 004_permisos_markana \
          005_medios 006_audio 007_contexto_y_feedback; do
   psql "host=127.0.0.1 port=5433 user=postgres dbname=markana" \
        -v ON_ERROR_STOP=1 -f db/sql/$f.sql
 done


Repite en la base consultora con sus versiones ( 003_marca_consultora ,
004_permisos_consultora y los 005 a 007 con los permisos de la consultora).

12.3 — Copiar lo que configuraste a mano en local

No subas las piezas de prueba. Copia solo la configuración que ajustaste en el panel local:




                                                                                        55 / 65
 pg_dump "host=127.0.0.1 port=5432 user=postgres dbname=markana" \
   --data-only --inserts --on-conflict-do-nothing \
   -t distritos_objetivo -t fechas_clave -t temas_vetados -t
 preferencias_marca \
   -t voces -t reglas_estilo -t agente_config -t marca > config_markana.sql

 psql "host=127.0.0.1 port=5433 user=postgres dbname=markana" -f
 config_markana.sql


Borra config_markana.sql cuando termines.

12.4 — Prueba de aislamiento en la nube

Repite las dos pruebas de 3.2 contra el puerto 5433: worker_markana no puede
conectarse a consultora y panel_markana no puede borrar piezas .

Listo cuando: las dos bases de Cloud SQL tienen las mismas tablas que en local, tu
configuración está copiada y las pruebas de aislamiento fallan como se espera.


Paso 13 · Desplegar en Cloud Run
Subes los mismos contenedores que probaste en local. Solo cambian las variables: los
secretos llegan desde Secret Manager con --set-secrets , y se usan AUTH_MODO=iap ,
LANZADOR=cloudrun , ALMACENAMIENTO=gcs y PUBLICAR_REAL=true . El servidor local del
worker y el programador no se despliegan.

13.1 — Desplegar el worker como Cloud Run Jobs

 1. Construye y sube la imagen:

 gcloud builds submit apps/worker \
   --tag southamerica-west1-docker.pkg.dev/TU_ID_DE_PROYECTO/agencia/worker:v1


 2. Crea un trabajo por marca y por tarea. Ejemplo del plan semanal de Markana:

 gcloud run jobs create markana-plan \
   --image southamerica-west1-
 docker.pkg.dev/TU_ID_DE_PROYECTO/agencia/worker:v1 \
   --service-account sa-worker-
 markana@TU_ID_DE_PROYECTO.iam.gserviceaccount.com \
   --set-cloudsql-instances TU_ID_DE_PROYECTO:southamerica-west1:agencia-db \
   --set-env-vars
 MARCA=markana,TAREA=plan_semanal,DB_NAME=markana,DB_USER=worker_markana,OPENC
 ODE_BASE_URL=https://opencode.ai/inference/go \
   --set-secrets DB_PASS=markana-db-worker:latest,OPENCODE_KEY=markana-
 opencode-key:latest,APIFY_TOKEN=markana-apify:latest \
   --task-timeout 30m --max-retries 1 --memory 1Gi




                                                                                     56 / 65
 3. Crea igual markana-metricas ( TAREA=metricas ) y markana-publicar
    ( TAREA=publicar , timeout de 5 minutos). Los de la consultora se crean en el Paso 14.
 4. Pruébalo: gcloud run jobs execute markana-plan --wait .

Listo cuando: la ejecución termina en verde en Cloud Run › Trabajos y hay piezas nuevas
en la base de Markana.

13.2 — Desplegar el panel en Cloud Run

 gcloud builds submit apps/panel \
   --tag southamerica-west1-docker.pkg.dev/TU_ID_DE_PROYECTO/agencia/panel:v1

 gcloud run deploy panel \
   --image southamerica-west1-
 docker.pkg.dev/TU_ID_DE_PROYECTO/agencia/panel:v1 \
   --service-account sa-panel@TU_ID_DE_PROYECTO.iam.gserviceaccount.com \
   --add-cloudsql-instances TU_ID_DE_PROYECTO:southamerica-west1:agencia-db \
   --set-secrets DB_PASS_MARKANA=markana-db-
 panel:latest,DB_PASS_CONSULTORA=consultora-db-panel:latest \
   --min-instances 0 --max-instances 2 --timeout 3600 \
   --no-allow-unauthenticated


--min-instances 0 hace que el panel no cueste nada cuando no lo usas; la primera carga
después de un rato tarda unos segundos.

Listo cuando: el servicio panel aparece en verde y su URL responde "prohibido" si la
abres sin permiso.

13.3 — Acceso solo para ti con IAP

 1. En Seguridad › Identity-Aware Proxy configura la pantalla de consentimiento si te la
    pide (tipo interno o externo, solo tu correo como usuario de prueba).
 2. Activa IAP en el servicio de Cloud Run panel (desde la consola o con gcloud run
    services update panel --iap ).
 3. Da acceso solo a tu cuenta:

 gcloud iap web add-iam-policy-binding --resource-type=cloud-run --
 service=panel \
   --region=southamerica-west1 \
   --member="user:TU_CORREO@gmail.com" --
 role="roles/iap.httpsResourceAccessor"


 4. Activa la verificación en dos pasos en tu cuenta de Google.

Listo cuando: abres el panel con tu cuenta de Google desde el celular, y con otra cuenta te
sale acceso denegado.



                                                                                       57 / 65
13.4 — Despliegue automático con Cloud Build

 1. En Cloud Build › Activadores conecta tu repositorio de GitHub y crea un activador
    que corra con cada push a la rama main .
 2. Archivo cloudbuild.yaml en la raíz:

 steps:
   - name: gcr.io/cloud-builders/docker
     args: ['build', '-t', '${_REPO}/worker:$SHORT_SHA', 'apps/worker']
   - name: gcr.io/cloud-builders/docker
     args: ['build', '-t', '${_REPO}/panel:$SHORT_SHA', 'apps/panel']
   - name: gcr.io/cloud-builders/docker
     args: ['push', '--all-tags', '${_REPO}/worker']
   - name: gcr.io/cloud-builders/docker
     args: ['push', '--all-tags', '${_REPO}/panel']
   - name: gcr.io/google.com/cloudsdktool/cloud-sdk
     entrypoint: bash
     args:
       - -c
       - |
         gcloud run deploy panel --image ${_REPO}/panel:$SHORT_SHA --region
 southamerica-west1
         for j in markana-plan markana-metricas markana-publicar; do
           gcloud run jobs update $$j --image ${_REPO}/worker:$SHORT_SHA --
 region southamerica-west1
         done
 substitutions:
   _REPO: southamerica-west1-docker.pkg.dev/TU_ID_DE_PROYECTO/agencia


Agrega como primer paso de cloudbuild.yaml el control de vulnerabilidades: imagen
node:26-slim , comando npm ci && npm audit --omit=dev --audit-level=high . Si
encuentra algo alto o crítico, Cloud Build se detiene y no despliega nada.

 3. Dale a la cuenta de Cloud Build los roles Cloud Run Admin y Service Account User.

Listo cuando: subes un cambio pequeño al panel y en unos minutos aparece desplegado
sin correr ningún comando.

13.5 — Cloud Scheduler

 1. Dale a sa-scheduler permiso para lanzar trabajos:

 gcloud projects add-iam-policy-binding TU_ID_DE_PROYECTO \
   --member="serviceAccount:sa-
 scheduler@TU_ID_DE_PROYECTO.iam.gserviceaccount.com" \
   --role="roles/run.invoker"




                                                                                        58 / 65
 2. Crea las tres programaciones de Markana. Cloud Scheduler acepta la zona horaria de
    Lima, así que no hace falta convertir a UTC:

 URL=https://run.googleapis.com/v2/projects/TU_ID_DE_PROYECTO/locations/southa
 merica-west1/jobs
 SA=sa-scheduler@TU_ID_DE_PROYECTO.iam.gserviceaccount.com


 gcloud scheduler jobs create http markana-plan-lunes --location=southamerica-
 west1 \
   --schedule="0 7 * * 1" --time-zone="America/Lima" \
   --uri="$URL/markana-plan:run" --http-method=POST --oauth-service-account-
 email=$SA


 gcloud scheduler jobs create http markana-metricas-diarias --
 location=southamerica-west1 \
   --schedule="0 6 * * *" --time-zone="America/Lima" \
   --uri="$URL/markana-metricas:run" --http-method=POST --oauth-service-
 account-email=$SA


 gcloud scheduler jobs create http markana-publicar --location=southamerica-
 west1 \
   --schedule="*/5 * * * *" --time-zone="America/Lima" \
   --uri="$URL/markana-publicar:run" --http-method=POST --oauth-service-
 account-email=$SA


 3. Pruébalo: Cloud Scheduler › markana-plan-lunes › Forzar ejecución.

Listo cuando: forzar la ejecución lanza el trabajo markana-plan y termina en verde.

13.6 — Trabajos, secretos y horarios de los Pasos 7 a 9

 1. Token de Meta: crea el secreto y pásaselo al publicador y a las métricas.

 printf 'TOKEN_META' | gcloud secrets create markana-instagram --data-file=-
 gcloud secrets add-iam-policy-binding markana-instagram \
   --member="serviceAccount:sa-worker-
 markana@TU_ID_DE_PROYECTO.iam.gserviceaccount.com" \
   --role="roles/secretmanager.secretAccessor"
 for j in markana-publicar markana-metricas; do
   gcloud run jobs update $j --region=southamerica-west1 \
        --update-secrets IG_TOKEN=markana-instagram:latest \
        --update-env-vars PUBLICAR_REAL=true
 done


 2. Memoria para el montaje de video con FFmpeg:




                                                                                      59 / 65
 for j in markana-plan markana-rehacer; do
   gcloud run jobs update $j --region=southamerica-west1 --memory 2Gi --cpu 2
 --task-timeout 30m
 done


 3. Trabajo y horario de tendencias (copia de markana-plan con TAREA=tendencias ):

 gcloud run jobs create markana-tendencias --region=southamerica-west1 \
   --image southamerica-west1-
 docker.pkg.dev/TU_ID_DE_PROYECTO/agencia/worker:v1 \
   --service-account sa-worker-
 markana@TU_ID_DE_PROYECTO.iam.gserviceaccount.com \
   --set-cloudsql-instances TU_ID_DE_PROYECTO:southamerica-west1:agencia-db \
   --set-env-vars
 MARCA=markana,TAREA=tendencias,DB_NAME=markana,DB_USER=worker_markana \
   --set-secrets DB_PASS=markana-db-worker:latest,OPENCODE_KEY=markana-
 opencode-key:latest,APIFY_TOKEN=markana-apify:latest

 gcloud scheduler jobs create http markana-tendencias-domingo --
 location=southamerica-west1 \
   --schedule="0 20 * * 0" --time-zone="America/Lima" \
   --uri="$URL/markana-tendencias:run" --http-method=POST --oauth-service-
 account-email=$SA


 4. Trabajo de alternativas: créalo igual con TAREA=rehacer y el nombre markana-
   rehacer . Después dale al panel permiso para lanzarlo con variables propias, solo
   sobre ese trabajo:

 gcloud run jobs add-iam-policy-binding markana-rehacer --region=southamerica-
 west1 \
   --member="serviceAccount:sa-
 panel@TU_ID_DE_PROYECTO.iam.gserviceaccount.com" \
   --role="roles/run.jobsExecutorWithOverrides"


 5. En el servicio panel , confirma las variables: gcloud run services update panel --
   region=southamerica-west1 --update-env-vars
   AUTH_MODO=iap,LANZADOR=cloudrun,ALMACENAMIENTO=gcs .

Listo cuando: gcloud run jobs list muestra los cinco trabajos de Markana, gcloud
scheduler jobs list muestra los cuatro horarios y, desde el panel en la nube, pedir
alternativas lanza markana-rehacer .

Hasta aquí los medios eran simulados. En la nube la variable MEDIOS_MODO no existe, así
que el worker lee el interruptor de medios_config y llama a los proveedores reales. Los
subpasos 13.7 a 13.10 los activan y los prueban.



                                                                                       60 / 65
13.7 — Vertex AI: activar y probar con los créditos de prueba

 1. Activa la API: gcloud services enable aiplatform.googleapis.com .
 2. Da permiso al worker: rol Vertex AI User ( roles/aiplatform.user ) a sa-worker-
    markana . Vertex no usa API key: se autentica con la cuenta de servicio.
 3. En Vertex AI › Model Garden revisa qué modelos de Imagen y Veo están disponibles
    en tu región y copia sus IDs a proveedores_medios . Si no están en southamerica-
    west1 , usa us-central1 solo para estas llamadas.
 4. Revisa en Facturación que los créditos de prueba estén activos y cuándo vencen.
 5. Exporta del libro de marca de Figma (con el MCP o a mano) las imágenes de producto:
    vasos, logo, empaques y patrones, en PNG con fondo transparente cuando se pueda.
    Súbelas a gs://TU_ID_DE_PROYECTO-markana/marca/referencias/ y registra cada
    una en referencias_marca .
 6. Enciende el interruptor con Vertex para los dos tipos:

 select usar_proveedor('imagen', 'vertex_imagen');
 select usar_proveedor('video', 'vertex_veo');


 7. Prueba de referencia: genera una imagen con el prompt "vaso de Markana sobre una
    barra de madera, luz de mañana" y la referencia del vaso. Compárala con el libro de
    marca: logo, colores y forma deben coincidir.
 8. Prueba de video: anima esa imagen 5 segundos (vapor saliendo, cámara que se
    acerca) con Veo.

Listo cuando: una imagen de prueba generada desde Cloud Shell aparece en el bucket de
Markana.

13.8 — Proveedores alternativos (opcional)

 1. Crea cuenta en Black Forest Labs (FLUX), FAL (Kling) y Runway; carga un saldo
    pequeño en cada una, por ejemplo US$5.
 2. Guarda cada API key en Secret Manager ( markana-flux-key , markana-fal-key ,
    markana-runway-key ) con acceso solo para sa-worker-markana .
 3. Agrega esos secretos al trabajo markana-plan con --update-secrets .

Listo cuando: los tres secretos existen y solo el worker de Markana puede leerlos.

13.9 — Comparar proveedores reales

 1. Genera las mismas 5 piezas con vertex_imagen , flux y kling_imagen , cambiando
    solo el interruptor.
 2. Compara en el panel la calidad, el parecido con tu marca y el costo de
    medios_generados .




                                                                                      61 / 65
 3. Haz lo mismo con video: vertex_veo contra kling_video , animando una foto real.

Listo cuando: elegiste un proveedor principal y uno de respaldo para cada tipo.

13.10 — Antes de que venzan los créditos

    Pon un recordatorio unos días antes de los 90 días de prueba.
    Decide si sigues pagando Vertex o mueves el interruptor a FLUX y Kling.
    Ajusta limite_mensual_usd de cada tipo según lo que quieras gastar.

Listo cuando: el interruptor y los límites reflejan tu decisión, sin cambiar código.


Paso 14 · Consultora: preparada pero apagada
La consultora queda lista para llenar y activar cuando quieras: base de datos, secretos,
bucket y trabajos creados, pero sin programación y sin aparecer en el panel.

14.1 — Dejar todo listo

    La base consultora , sus usuarios y sus scripts ya existen desde el Paso 3. Deja la
    ficha vacía: solo nombre y color en la tabla marca .
    Crea los secretos consultora-db-worker , consultora-db-panel y consultora-
    opencode-key con valores de relleno, cada uno con acceso solo para su cuenta de
    servicio.
    Crea los trabajos consultora-plan , consultora-metricas y consultora-publicar
    igual que los de Markana, con sa-worker-consultora y sus propios secretos. No
    crees sus programaciones en Cloud Scheduler.
    Agrega los tres trabajos al bucle del cloudbuild.yaml , para que se actualicen con
    cada despliegue.
    En el panel agrega la variable MARCAS_ACTIVAS=markana . El selector solo muestra las
    marcas de esa lista.

Listo cuando: el panel solo muestra Markana y gcloud scheduler jobs list no tiene
nada de la consultora.

14.2 — Prueba de aislamiento

    Ejecuta a mano gcloud run jobs execute consultora-plan --wait : debe fallar o
    no crear nada en la base markana .
    worker_markana no puede conectarse a la base consultora .

    sa-worker-markana no puede leer ningún secreto consultora-* : gcloud secrets
    versions access latest --secret=consultora-opencode-key --impersonate-
    service-account=sa-worker-markana@... debe dar permiso denegado.
    El bucket de la consultora no tiene permisos para el worker de Markana.




                                                                                           62 / 65
Listo cuando: los cuatro puntos se cumplen.

Cuando quieras activar la consultora (lista para llenar)

 1. Completa la ficha de la consultora (tono, público, servicios, reglas) y lee su libro de
    marca con el MCP de Figma.
 2. Reemplaza los valores de relleno de sus secretos con las claves reales.
 3. Ajusta instrucciones_extra de sus agentes: tono experto.
 4. Crea sus tres programaciones en Cloud Scheduler, igual que las de Markana.
 5. Cambia MARCAS_ACTIVAS=markana,consultora en el panel.
 6. Configura las redes de la consultora que vayas a usar (sin LinkedIn), con sus tokens en
    Secret Manager, por ejemplo consultora-instagram .
 7. Repite la prueba de aislamiento del subpaso 14.2.


Paso 15 · Pruebas en la nube y salida en vivo
15.1 — Pruebas de seguridad y aislamiento

 1. Repite en la nube las pruebas de 3.2, 12.4 y 14.2: ningún usuario ni cuenta de servicio
    de una marca puede leer nada de la otra.
 2. Abre el panel desde una ventana privada con otra cuenta de Google: IAP debe negarte
    el acceso.
 3. Revisa el repositorio en busca de claves con npx gitleaks detect (debe salir sin
    hallazgos).
 4. En el navegador abre las herramientas de desarrollo del panel y busca "key", "token" y
    "secret" en el código descargado: no debe aparecer ninguna clave.

15.2 — Una semana completa en modo prueba

 1. Deja publica_auto = false en todas las cuentas de cuentas_sociales .
 2. Deja correr el ciclo completo: tendencias del domingo, plan del lunes, revisión,
    alternativas con feedback, aprobación y paquetes.
 3. Pide alternativas al menos tres veces con comentarios distintos y comprueba que se
    cumplen.
 4. Revisa cada historia de usuario de prioridad Alta y marca sus criterios de aceptación
    como cumplidos o anota lo que falta.

15.3 — Costos y respaldos

 1. En Facturación revisa el gasto de la semana de prueba y proyecta el mes. Compáralo
    con la tabla de costos.
 2. En el panel revisa Registro: costo por ejecución de modelos y de medios.




                                                                                              63 / 65
 3. Restaura la copia de seguridad más reciente de Cloud SQL en una instancia temporal,
    comprueba que tiene tus datos y bórrala.

15.4 — Salida en vivo

 1. Cambia publica_auto = true en Instagram y Facebook de Markana.
 2. Aprueba una pieza programada para dentro de 15 minutos y comprueba que se publica
    sola.
 3. Desde ahí sigue la rutina de abajo.

Listo cuando: pasaste una semana completa sin errores sin resolver, el gasto proyectado
está dentro de lo previsto y la primera publicación automática salió bien.


Tu rutina cuando todo esté funcionando

 Cuándo       Qué haces

 Lunes        10 min: aprobar el plan de Markana

 Martes       20 min: revisar que las imágenes y videos
              generados respeten la marca

 Diario       10 min: responder comentarios

 Fin de mes   Revisar costos en Facturación, rendimiento por
              modelo en el Registro y renovar tokens si toca




Riesgos

 Riesgo                            Qué puede pasar        Cómo lo manejas

 Gasto inesperado en GCP           Un error deja algo     Alertas de presupuesto; panel con
                                   corriendo              0 instancias mínimas; trabajos con
                                                          timeout

 Fuga de una clave                 Alguien accede a       Claves solo en Secret Manager,
                                   una marca              nunca en el código; rotarlas desde
                                                          ahí

 Un modelo falla o desaparece      Un agente no           Respaldo de otro proveedor en
                                   responde               agente_config

 Token de redes vencido            Se corta la            Recordatorio mensual, aviso en el
                                   publicación            panel y correo de la alerta de
                                                          Monitoring al primer error




                                                                                          64 / 65
Riesgo                      Qué puede pasar     Cómo lo manejas

La vista de la Agencia de   No ves la escena    El Registro en texto muestra lo
Marketing 3D falla en un                        mismo
dispositivo

Cruce de marcas             Algo de una marca   Bases, usuarios, secretos,
                            en la otra          buckets y cuentas de servicio
                                                separados; prueba de aislamiento
                                                antes de activar la consultora




                                                                                  65 / 65
