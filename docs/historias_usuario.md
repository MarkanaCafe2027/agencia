Historias de usuario
Estas historias son el insumo del desarrollo. Cada una dice qué se construye, en qué
pantalla, qué datos toca, qué endpoint o proceso la resuelve, cómo se valida y cómo se
prueba. Se toman en el orden de la columna Paso del plan y no se dan por terminadas
hasta cumplir todos sus criterios de aceptación y la definición de terminado.



Convenciones
   Rol: siempre dueño (tú). No hay otros usuarios.
   Prioridad: Alta (sin esto no funciona), Media (lo usas cada semana), Baja (mejora).
   Estimación: puntos de historia (1, 2, 3, 5, 8, 13). Como referencia, 1 punto ≈ medio día de
   trabajo.
   Criterios de aceptación: formato Dado / Cuando / Entonces, numerados (CA1, CA2…)
   para que cada uno sea una prueba automática.
   Marca activa: todas las rutas de API llevan la marca en la ruta, /api/{marca}/... , con
    {marca} en markana o consultora . El servidor elige el pool de conexión de esa
   marca y nunca mezcla datos.
   Tiempos: todas las fechas se guardan en timestamptz y se muestran en hora de Lima
   ( America/Lima ).


Definición de listo (antes de empezar una historia)
   Tiene criterios de aceptación claros y las tablas que toca existen en un script SQL.
   Las historias de las que depende están terminadas.
   Si cambia la base de datos, el cambio está escrito como script numerado en db/sql/ .


Definición de terminado (para cerrar una historia)
   Todos los criterios de aceptación pasan como pruebas automáticas (Vitest para lógica
   y API, Playwright para pantallas).
   Funciona en la computadora (1440 px) y en el celular (390 px).
   Los errores se muestran con un mensaje entendible y quedan en Cloud Logging con el
   id de la ejecución o de la pieza.
   Ninguna clave aparece en el código, en el navegador ni en los logs.
   Funciona en local con docker compose up . Desde el Paso 13 también está desplegada
   en Cloud Run por Cloud Build desde la rama main , y sus criterios se repiten en la
   nube en el Paso 15.



                                                                                          1 / 30
    La prueba de aislamiento entre marcas sigue pasando.


Reglas técnicas comunes
Autenticación. IAP protege todo el panel. Cada ruta de API valida el encabezado x-goog-
iap-jwt-assertion (firma de Google y audiencia del servicio panel ) y compara el correo
con la variable CORREO_DUENO . Si no coincide, responde 403 .

Formato de error. Toda respuesta de error es { "error": { "codigo": "TEXTO_CORTO",
"mensaje": "Texto para mostrar" } } . Códigos HTTP: 400 validación, 403 sin acceso,
404 no existe, 409 estado no permite la acción, 423 marca apagada, 500 error interno.

Lanzar trabajos. El panel lanza los trabajos de Cloud Run con la API de Cloud Run
( jobs.run ), pasando variables propias por ejecución ( FEEDBACK_ID , MODO , etc.). sa-
panel tiene roles/run.jobsExecutorWithOverrides solo sobre los trabajos que
necesita.

Local primero. Todo se construye y se prueba en local antes de subir a la nube. El mismo
código cambia de comportamiento solo por variables de entorno: AUTH_MODO ( local
entra como CORREO_DUENO sin IAP; iap valida el JWT), LANZADOR ( local llama a
http://worker-{marca}:8081/lanzar ; cloudrun usa la API de Cloud Run Jobs),
ALMACENAMIENTO ( emulador usa fake-gcs-server y sirve los archivos por
/api/{marca}/archivos/... ; gcs usa URLs firmadas) y PUBLICAR_REAL ( false simula
la llamada a Meta). El panel no arranca si AUTH_MODO=local y existe K_SERVICE , para que
el modo local nunca llegue a la nube. Los criterios de aceptación que hablan de IAP, Cloud
Run o Cloud Scheduler se prueban en la nube; el resto, primero en local.

Archivos. El navegador nunca ve rutas públicas del bucket. Para ver un archivo, el panel
genera una URL firmada de lectura de 15 minutos; para subir, una URL firmada de escritura
de 10 minutos.

Estados de una pieza. Agrega rehaciendo al check de piezas.estado en
007_contexto_y_feedback.sql . Transiciones permitidas (cualquier otra responde 409 ):


 Desde              Hacia         Quién             Disparador

 borrador           aprobada      Panel             Aprobar (HU-08, HU-09)

 borrador           rehaciendo    Panel             Pedir alternativas (HU-12)

 rehaciendo         borrador      Worker            Alternativas listas (HU-12)

 rehaciendo         error         Worker            Falló el rehacer




                                                                                           2 / 30
 Desde                  Hacia             Quién          Disparador

 borrador,              descartada        Panel          Descartar (HU-11) o elegir otra
 aprobada                                                alternativa (HU-13)

 descartada             borrador          Panel          Recuperar (HU-11)

 aprobada               borrador          Panel          Volver a borrador antes de su hora (HU-
                                                         08)

 aprobada               publicada         Publicador o   Publicación automática (HU-24) o "Ya
                                          Panel          lo publiqué" (HU-25)

 aprobada               error             Publicador     Falló la publicación (HU-24)

 error                  aprobada          Panel          Reintentar (HU-24)


Cada transición hecha desde el panel guarda una fila en aprobaciones con la acción y, si
hay, el comentario.


Resumen

ID       Historia                                        Prioridad Puntos Paso        Depende de

HU-01    Entrar solo con mi cuenta de Google             Alta       3        5 y 13   —

HU-02    Cambiar de marca sin mezclar datos              Alta       5        5        HU-01

HU-03    Ver el resumen en Inicio                        Media      3        5        HU-02

HU-04 Recibir el plan semanal automático                 Alta       8        4y5      —

HU-05    Generar el plan cuando quiera                   Media      2        5        HU-04

HU-06    Ver el plan como calendario                     Alta       5        5        HU-04

HU-07    Ver combinación, red y motivo de cada pieza     Alta       5        9        HU-06

HU-08    Aprobar una pieza                               Alta       2        5        HU-06

HU-09    Aprobar todo lo que no tenga alertas            Media      2        5        HU-08

HU-10    Editar una pieza a mano                         Alta       3        5        HU-06

HU-11    Descartar y recuperar una pieza                 Media      2        5        HU-06

HU-12    Pedir alternativas con un comentario            Alta       13       9        HU-06, HU-23

HU-13    Elegir entre alternativas                       Alta       5        9        HU-12

HU-14    Comentar el plan completo                       Media      5        9        HU-12

HU-15    Aprobar preferencias aprendidas                 Media      5        9        HU-12

HU-16    Configurar mis distritos                        Alta       3        9        HU-02

HU-17    Editar el calendario de fechas                  Alta       3        9        HU-02




                                                                                                     3 / 30
ID       Historia                                           Prioridad Puntos Paso   Depende de

HU-18    Revisar las tendencias de la semana                Media    8       9      HU-16

HU-19    Mantener una lista de temas vetados                Media    2       9      HU-02

HU-20    Subir una foto para generar contenido              Alta     5       8      HU-02

HU-21    Publicar una foto tal cual                         Media    2       8      HU-20

HU-22    Ver la biblioteca                                  Media    3       8      HU-20

HU-23    Ver y escuchar los medios antes de aprobar         Alta     3       8      HU-06

HU-24    Publicación automática en Instagram y Facebook     Alta     8       7      HU-08

HU-25    Paquete para publicar a mano                       Alta     5       7      HU-08

HU-26    Avisos en el panel                                 Media    2       4      —

HU-27    Ver métricas y reporte del Analista                Media    8       7      HU-24

HU-28    Cambiar el modelo de un agente                     Alta     3       5      HU-02

HU-29    Cambiar el proveedor de medios con límite de gasto Alta     5       8      HU-02

HU-30    Ajustar las reglas de estilo                       Media    3       8      HU-02

HU-31    Elegir y escuchar las voces                        Baja     3       8      HU-29

HU-32    Ver la Agencia de Marketing en 3D en vivo          Media    8       6      HU-04

HU-33    Ver el registro y los costos                       Media    3       5      HU-04

HU-34    Llenar la consultora sin activarla                 Baja     2       14     HU-02




Épica 1 · Acceso y marcas

HU-01 · Entrar solo con mi cuenta de Google
Prioridad Alta · Puntos 3 · Paso 5.1 (local) y 13.3 (IAP) · Depende de —

Como dueño, quiero que solo mi cuenta de Google pueda abrir el panel, para que nadie
más vea ni apruebe contenido.

Reglas

     IAP está activado sobre el servicio panel ; el acceso directo a la URL *.run.app sin
     IAP está bloqueado ( --no-allow-unauthenticated ).
     Defensa en profundidad: aunque IAP deje pasar, cada ruta de API valida el JWT de IAP
     y el correo.
     No hay pantalla de inicio de sesión propia ni botón de cerrar sesión más allá del de
     Google ( /_gcp_iap/clear_login_cookie ).

Implementación




                                                                                                 4 / 30
    lib/auth.ts : función verificarIap(req) que descarga las claves públicas de IAP
    ( https://www.gstatic.com/iap/verify/public_key-jwk , con caché de 1 hora),
    valida firma, aud = /projects/NUMERO/locations/southamerica-
    west1/services/panel y exp , y compara email con CORREO_DUENO .

    middleware.ts aplica verificarIap a todas las rutas excepto /api/salud .

    GET /api/sesion → { "correo": "...", "marcas": [{ "slug": "markana",
    "nombre": "Markana Café", "color": "#...", "activa": true }, ...] } .

    GET /api/salud → 200 { "ok": true } sin datos, para comprobar que el servicio
    está vivo.

Criterios de aceptación

 1. Dado que entro con la cuenta autorizada, cuando abro la URL del panel, entonces veo
    la pantalla Inicio de la última marca usada.
 2. Dado que entro con otra cuenta de Google, cuando abro la URL, entonces IAP muestra
    acceso denegado y no se ejecuta ningún código del panel.
 3. Dada una petición a /api/markana/inicio sin el encabezado de IAP o con un JWT
    inválido, entonces responde 403 con código SIN_ACCESO .
 4. Dado un JWT válido de otro correo, entonces responde 403 .
 5. Dado el código que descarga el navegador, cuando busco "key", "secret" o "token",
    entonces no aparece ninguna clave.

Fuera de alcance: varios usuarios, roles y permisos por pantalla.


HU-02 · Cambiar de marca sin mezclar datos
Prioridad Alta · Puntos 5 · Paso 5.1 · Depende de HU-01

Como dueño, quiero cambiar entre Markana y la consultora desde un selector, para
trabajar cada marca por separado.

Pantalla

    Selector arriba a la izquierda con el nombre y un punto del color de cada marca. La
    marca apagada muestra la etiqueta "Apagada".
    Al cambiar, la URL pasa a /{marca}/... en la misma pantalla y se guarda la elección
    en una cookie marca (365 días).
    El color de acento del panel (botones, enlaces) toma marca.color_hex .

Implementación

    lib/db.ts : dos pools de pg , uno por marca, creados con el conector de Cloud SQL,
    usuario panel_{marca} y contraseña desde Secret Manager ( {marca}-db-panel ).
    Función db(marca) que lanza error si marca no está en la lista.



                                                                                          5 / 30
    Ninguna consulta recibe la marca como parámetro SQL: la marca solo elige el pool.
    Si la marca está apagada ( marca.reglas->>'activa' = 'false' ), cualquier ruta que
    no sea de Ajustes responde 423 con código MARCA_APAGADA .

Criterios de aceptación

 1. Dado que estoy en Markana, cuando elijo la consultora en el selector, entonces todas
    las pantallas muestran solo datos de la consultora y la URL empieza por /consultora .
 2. Dado el usuario panel_markana , cuando intenta conectarse a la base consultora ,
    entonces Postgres responde permiso denegado (prueba automática).
 3. Dada una petición a /api/otra/semana , entonces responde 404 con código
    MARCA_DESCONOCIDA .
 4. Dada la consultora apagada, cuando abro /consultora/semana , entonces veo un
    aviso "Esta marca está apagada" con enlace a Ajustes, y la API responde 423 .
 5. Dado que cierro el navegador en la consultora, cuando vuelvo a entrar, entonces abre
    en la consultora.


HU-03 · Ver el resumen en Inicio
Prioridad Media · Puntos 3 · Paso 5.1 · Depende de HU-02

Como dueño, quiero ver de un vistazo qué tengo pendiente, para no revisar pantalla por
pantalla.

Pantalla. Cinco tarjetas y una lista de avisos:


 Tarjeta                Dato                                            Al hacer clic

 Por revisar            Piezas en borrador de la semana actual y la     Semana filtrada por
                        siguiente                                       borrador

 Próximas               Las 5 piezas aprobada más cercanas, con         La pieza
 publicaciones          red y hora

 Paquetes               Piezas aprobadas con publicación manual         Publicar
 pendientes             cuya hora ya llegó

 Gasto del mes          Suma de pasos_ejecucion.costo_usd               Registro
                        (modelos) y medios_generados.costo_usd
                        (medios) del mes, por separado, con el límite
                        de medios

 Alternativas en        Piezas en rehaciendo                            Semana filtrada
 curso




                                                                                              6 / 30
Avisos: ejecuciones con error de los últimos 7 días, piezas en error y fechas clave de los
próximos 7 días.

Implementación. GET /api/{marca}/inicio devuelve todo en una sola respuesta.
Estado vacío: "Todavía no hay plan. Se genera el lunes a las 7 a.m. o con Generar plan
ahora".

Criterios de aceptación

 1. Dadas 3 piezas en borrador y 2 aprobadas, cuando abro Inicio, entonces "Por revisar"
    muestra 3 y "Próximas publicaciones" lista las 2 ordenadas por hora.
 2. Dado un gasto de US$1.20 en modelos y US$0.80 en medios este mes, entonces la
    tarjeta muestra ambos montos por separado y el límite de medios.
 3. Dado que hago clic en "Por revisar", entonces llego a Semana con el filtro de borrador
    aplicado.
 4. La respuesta de /api/{marca}/inicio tarda menos de 800 ms con 500 piezas en la
    base.


Épica 2 · Plan semanal

HU-04 · Recibir el plan semanal automático
Prioridad Alta · Puntos 8 · Paso 4.1 (local), 13.1 y 13.5 (nube) · Depende de —

Como dueño, quiero que el plan de la semana esté listo el lunes temprano, para revisarlo
con el café.

Flujo del trabajo markana-plan ( TAREA=plan_semanal )

 1. Crea una fila en ejecuciones ( tipo = 'plan_semanal' , estado = 'en_curso' ). Si
    ya hay una plan_semanal en curso, termina sin hacer nada y lo registra.
 2. Carga la configuración de cada agente desde v_config_agentes y el contexto: ficha
    de marca , reglas_estilo , referencias_marca , reporte del Analista de la semana
    anterior y, desde el Paso 9, distritos, fechas, tendencias, temas vetados y
    preferencias.
 3. Corre al Analista (si hay métricas de la semana anterior), luego al Director, que llama a
    Investigador, Estratega, Copywriter, Director de arte, Productor de video, Productor
    de audio y Editor de video según cada pieza.
 4. Cada llamada a un modelo es un paso en pasos_ejecucion ( pensando → ok o
    error ), con modelo usado, tokens, costo y duración. Si el modelo principal falla dos
    veces, usa el de respaldo y marca uso_respaldo = true .




                                                                                            7 / 30
 5. Valida el JSON del Director contra un esquema (Zod). Si no cumple, se lo devuelve al
   Director una vez con el error; si vuelve a fallar, la ejecución termina en error .
 6. Guarda cada pieza en piezas con estado = 'borrador' y programada_para en
   hora de Lima.
 7. Marca la ejecución ok y envía el aviso en el panel (HU-26).

Horario. Cloud Scheduler markana-plan-lunes : 0 7 * * 1 , zona America/Lima . Tiempo
máximo del trabajo: 30 minutos.

Criterios de aceptación

 1. Dado el lunes a las 7:00 en Lima, cuando Cloud Scheduler lanza el trabajo, entonces se
   crea una ejecución plan_semanal y, al terminar, hay entre 5 y 10 piezas en borrador
   para los 7 días siguientes.
 2. Dado que el modelo principal del Copywriter falla dos veces, entonces el paso usa el
    modelo de respaldo, queda con uso_respaldo = true y la ejecución termina ok .
 3. Dado que el Director devuelve un JSON inválido dos veces, entonces la ejecución
   queda en error , no se guarda ninguna pieza y llega un aviso en el panel con el motivo.
 4. Dado que ya hay una ejecución plan_semanal en curso, cuando se lanza otra,
   entonces la segunda termina sin crear piezas.
 5. Cada pieza guardada tiene texto que cumple reglas_estilo (lo revisa
    src/estilo.ts ).
 6. La suma de costo_usd de los pasos queda registrada y visible en Registro (HU-33).


HU-05 · Generar el plan cuando quiera
Prioridad Media · Puntos 2 · Paso 5.1 · Depende de HU-04

Como dueño, quiero lanzar un plan con un botón, para probar cambios sin esperar al lunes.

Pantalla. Botón Generar plan ahora en Semana. Al pulsarlo pide confirmación: "Se
generará un plan nuevo para los próximos 7 días. Las piezas en borrador que ya existan se
mantienen". Mientras corre, el botón muestra "Generando…" y un enlace a la vista 3D.

API. POST /api/{marca}/ejecuciones con { "tipo": "plan_semanal" } → 202 {
"ejecucion_id": "..." } . Lanza markana-plan con la API de Cloud Run.

Criterios de aceptación

 1. Dado que no hay ejecución en curso, cuando pulso el botón y confirmo, entonces
   responde 202 y en menos de 30 segundos la vista 3D muestra al Director pensando.
 2. Dado que hay una ejecución en curso, entonces el botón está deshabilitado y la API
   responde 409 con código EJECUCION_EN_CURSO .
 3. Las piezas en borrador anteriores no se borran.



                                                                                         8 / 30
HU-06 · Ver el plan como calendario
Prioridad Alta · Puntos 5 · Paso 5.1 · Depende de HU-04

Como dueño, quiero ver las piezas en un calendario de 7 días, para entender el ritmo de la
semana.

Pantalla Semana

    Siete columnas (lunes a domingo) con la fecha. Flechas para semana anterior y
    siguiente; botón "Hoy".
    Cada pieza es una tarjeta pequeña con: hora, ícono de la red principal, ícono de la
    combinación, miniatura (si tiene medio), primera línea del texto (40 caracteres) y un
    punto de color por estado (gris borrador, azul aprobada, verde publicada, ámbar
    rehaciendo, rojo error, tachada descartada).
    Filtros: red, estado y combinación. Se guardan en la URL ( ?
    red=instagram&estado=borrador ).
    Fechas clave del período aparecen como etiqueta arriba de su día.
    En el celular (menos de 768 px) se ve como lista agrupada por día.
    Clic en una tarjeta abre el detalle de la pieza en un panel lateral (en el celular, pantalla
    completa).

API. GET /api/{marca}/semana?desde=AAAA-MM-DD → { "dias": [{ "fecha": "...",
"fechas_clave": [...], "piezas": [{ "id", "hora", "red", "combinacion",
"estado", "resumen", "miniatura_url", "alerta" }] }] } . Las miniaturas son URLs
firmadas de 15 minutos.

Criterios de aceptación

 1. Dadas 8 piezas en la semana, cuando abro Semana, entonces cada una aparece en su
    día ordenada por hora.
 2. Dado el filtro estado=borrador , entonces solo veo borradores y el filtro se mantiene
    al recargar.
 3. Dada una pieza programada a las 23:30 hora de Lima, entonces aparece en ese día y no
    en el siguiente.
 4. Dado el ancho de 390 px, entonces la vista es una lista por día sin scroll horizontal.
 5. Dada una semana sin piezas, entonces veo el estado vacío con el botón Generar plan
    ahora.


HU-07 · Ver combinación, red y motivo de cada pieza
Prioridad Alta · Puntos 5 · Paso 9.3 · Depende de HU-06




                                                                                              9 / 30
Como dueño, quiero saber por qué la agencia eligió ese formato y esa red, para confiar en
la propuesta o corregirla.

Datos. piezas.combinacion , red , redes_extra (JSON con red, formato y texto
adaptado), motivo y contexto (tipo fecha , tendencia o distrito , referencia y
distritos).

Detalle de la pieza

    Vista previa con el marco de la red (9:16 para Reels, TikTok, historias y estados; 4:5 o 1:1
    para publicaciones; carrusel deslizable).
    Combinación y red principal como etiquetas; redes extra como pestañas con su texto.
    Bloque Por qué con el motivo y una etiqueta del contexto ("Fecha: Día del Café
    Peruano", "Tendencia: #...", "Distrito: Miraflores").
    Selector para cambiar la red principal a mano (solo entre redes activas). Cambiar la
    red no regenera el medio; si el formato no encaja (por ejemplo, una imagen 4:5 a
    TikTok), muestra un aviso y sugiere pedir alternativas.

Validación en el worker ( src/piezas.ts ). Antes de guardar, comprueba: la combinación
tiene sus archivos (imagen para texto e imagen; 3 a 10 imágenes para carrusel; video para
texto y video o solo video; nada para solo texto), la red está activa en cuentas_sociales ,
motivo tiene al menos 20 caracteres y contexto.tipo es válido. Si falla, devuelve la
pieza al Estratega una vez.

Criterios de aceptación

 1. Dada una pieza nueva, entonces combinacion , red , motivo y contexto no están
    vacíos.
 2. Dado un plan semanal, entonces tiene al menos tres combinaciones distintas.
 3. Dada una pieza con redes extra, cuando abro el detalle, entonces veo una pestaña por
    red con su texto adaptado.
 4. Dada una pieza solo_video sin archivo de video, entonces el worker no la guarda y la
    devuelve al Estratega.
 5. Dado que cambio la red de una imagen 4:5 a TikTok, entonces veo el aviso de formato y
    la pieza guarda la nueva red.


Épica 3 · Revisión y aprobación

HU-08 · Aprobar una pieza
Prioridad Alta · Puntos 2 · Paso 5.1 · Depende de HU-06




                                                                                            10 / 30
Como dueño, quiero aprobar una pieza con un clic, para que entre en la cola de
publicación.

API

      POST /api/{marca}/piezas/{id}/aprobar → 200 con la pieza. Solo desde
      borrador .

      POST /api/{marca}/piezas/{id}/volver-a-borrador → solo desde aprobada y si
      programada_para está a más de 5 minutos.

Reglas. Si programada_para ya pasó, al aprobar el panel pide una nueva hora (por defecto,
dentro de 30 minutos). Al aprobar se guarda una fila en aprobaciones ( accion =
'aprobar' ).

Criterios de aceptación

 1. Dada una pieza en borrador con hora futura, cuando pulso Aprobar, entonces pasa a
      aprobada y hay una fila nueva en aprobaciones .
 2. Dada una pieza en borrador con hora pasada, cuando pulso Aprobar, entonces el panel
      pide una hora nueva antes de aprobar.
 3. Dada una pieza publicada , cuando llamo a aprobar, entonces responde 409 con
      código ESTADO_INVALIDO .
 4. Dada una pieza aprobada para dentro de 1 hora, cuando pulso Volver a borrador,
      entonces vuelve a borrador .


HU-09 · Aprobar todo lo que no tenga alertas
Prioridad Media · Puntos 2 · Paso 5.1 · Depende de HU-08

Como dueño, quiero aprobar de una vez las piezas sin alertas, para ahorrar tiempo.

API. POST /api/{marca}/piezas/aprobar-lote con { "desde": "AAAA-MM-DD",
"hasta": "AAAA-MM-DD" } . Aprueba en una transacción las piezas en borrador de ese
rango sin alerta y con hora futura. Devuelve { "aprobadas": n, "omitidas": [{
"id", "motivo" }] } .

Criterios de aceptación

 1. Dadas 6 piezas en borrador, 2 con alerta, cuando pulso Aprobar todo y confirmo,
      entonces se aprueban 4 y el panel dice "4 aprobadas, 2 con alertas por revisar".
 2. Dada una pieza con hora pasada, entonces queda omitida con motivo "hora vencida".
 3. Si una aprobación falla, no se aprueba ninguna (todo o nada).


HU-10 · Editar una pieza a mano
Prioridad Alta · Puntos 3 · Paso 5.1 · Depende de HU-06


                                                                                         11 / 30
Como dueño, quiero corregir el texto, los hashtags, la red o la hora, para ajustar detalles
sin rehacer la pieza.

Pantalla. En el detalle, botón Editar: el texto se vuelve editable con contador de
caracteres, emojis, hashtags y exclamaciones contra los máximos de reglas_estilo , en
vivo. Campos: texto, hashtags (chips), red principal, fecha y hora.

API. PATCH /api/{marca}/piezas/{id} con los campos cambiados. Solo en borrador o
aprobada (si está aprobada, vuelve a borrador al guardar, salvo que solo cambie la hora).
Corre la misma revisión de src/estilo.ts que el worker (paquete compartido
packages/estilo ).

Validaciones

      Texto: 1 a 2,200 caracteres (límite de Instagram); en Google Business, máximo 1,500.
      Hashtags: máximo max_hashtags , cada uno empieza con # y sin espacios.
      Hora: futura.

Criterios de aceptación

 1. Dado un texto con 4 emojis y máximo 3, cuando guardo, entonces responde 400 con
      código ESTILO y el mensaje "Tiene 4 emojis; el máximo es 3", y no se guarda.
 2. Dado un texto que contiene una frase prohibida, entonces el mensaje la nombra.
 3. Dada una pieza aprobada a la que solo le cambio la hora, entonces sigue aprobada.
 4. Dada una pieza aprobada a la que le cambio el texto, entonces vuelve a borrador.
 5. Cada edición guarda una fila en aprobaciones con accion = 'editar' .


HU-11 · Descartar y recuperar una pieza
Prioridad Media · Puntos 2 · Paso 5.1 · Depende de HU-06

Como dueño, quiero descartar una pieza y decir por qué, para que no se publique y la
agencia aprenda.

API

      POST /api/{marca}/piezas/{id}/descartar con { "motivo": "..." } opcional.
      Desde borrador o aprobada .
      POST /api/{marca}/piezas/{id}/recuperar → vuelve a borrador .

Reglas. Si hay motivo (10 caracteres o más), también se guarda en feedback con cambiar
= '{todo}' y estado = 'listo' , para que el Analista lo use al proponer preferencias
(HU-15), pero no lanza un rehacer.

Criterios de aceptación




                                                                                          12 / 30
 1. Dada una pieza en borrador, cuando la descarto con motivo "No usamos memes",
    entonces queda descartada y hay una fila en feedback con ese texto.
 2. Dada una pieza descartada, cuando pulso Recuperar, entonces vuelve a borrador .
 3. Dada una pieza publicada, descartar responde 409 .



Épica 4 · Alternativas y feedback

HU-12 · Pedir alternativas con un comentario
Prioridad Alta · Puntos 13 · Paso 9.4 · Depende de HU-06, HU-23

Como dueño, quiero rechazar una propuesta escribiendo qué no me gustó, para recibir
alternativas que lo tengan en cuenta.

Pantalla: formulario Pedir alternativas (modal en la computadora, hoja inferior en el
celular)

    ¿Qué no te gustó y qué esperas?: área de texto obligatoria, 10 a 1,000 caracteres, con
    ejemplos como placeholder ("Más cercano, sin voz en off, que se vea el vaso grande").
    ¿Qué cambiamos?: casillas texto, imagen, video, audio, formato, red y horario. Si no
    marcas ninguna, se entiende "todo". Solo se muestran las que aplican a la combinación
    de la pieza (por ejemplo, audio solo si tiene video).
    ¿Cuántas alternativas?: 1, 2 o 3 (por defecto 2).
    Indicador de ronda: "Ronda 1 de 3".
    Costo estimado: suma aproximada de modelos y medios que se van a regenerar (por
    ejemplo, "≈ US$0.40, incluye 2 videos").
    Botón Enviar.

API. POST /api/{marca}/piezas/{id}/feedback

 { "texto": "Muy formal. Más cercano y sin voz, solo música.", "cambiar":
 ["texto", "audio"], "alternativas": 2 }


Respuesta 202 { "feedback_id": "...", "ejecucion_id": "..." } . En una
transacción: valida, calcula ronda (cantidad de feedback de esa pieza y sus antecesoras +
1), guarda en feedback , cambia la pieza a rehaciendo y lanza markana-rehacer con
FEEDBACK_ID y MODO=rehacer .

Validaciones

    Pieza en borrador (si está aprobada , primero vuelve a borrador). Otros estados:
    409 .

    texto de 10 a 1,000 caracteres; cambiar dentro de la lista; alternativas entre 1 y 3.



                                                                                           13 / 30
   Ronda 4 o más: 409 con código MAX_RONDAS y mensaje "Ya pediste 3 rondas. Edítala a
   mano o descártala".
   Límite de gasto de medios alcanzado y se pide imagen, video o audio: 409 con código
    LIMITE_GASTO .

Flujo del worker ( MODO=rehacer )

 1. Lee el feedback, la pieza original, la cadena de versiones anteriores
   ( pieza_padre_id ) y todos sus comentarios, además de las preferencias activas.
 2. Llama al Director en modo rehacer con el marcador {{feedback}} .
 3. Solo corre a los especialistas de lo marcado: texto → Copywriter; imagen → Director de
   arte y generador; video → Productor de video, Director de arte, generador, Productor
   de audio y Editor; audio → Productor de audio y Editor; formato o red → Estratega y lo
   que cambie por eso; horario → Estratega.
 4. Lo no marcado se copia de la original (mismos archivos, sin regenerar ni gastar).
 5. Crea N piezas nuevas con version = original.version + 1 , pieza_padre_id =
   original.id , estado = 'borrador' y motivo que explica el cambio.
 6. La original vuelve a borrador (sigue visible para comparar), el feedback pasa a
    listo y se avisa en el panel.
 7. Si falla: feedback en error , la original vuelve a borrador con alerta "No se pudieron
   generar alternativas" y llega un aviso en el panel.

Criterios de aceptación

 1. Dado un comentario de 5 caracteres, cuando envío, entonces el botón queda
   deshabilitado y la API responde 400 .
 2. Dada una pieza de texto e imagen, cuando pido 2 alternativas marcando solo texto,
   entonces llegan 2 piezas nuevas con textos distintos y la misma imagen, y no hay filas
   nuevas en medios_generados .
 3. Dado el comentario "sin voz, solo música" sobre un video, entonces ninguna
   alternativa tiene pista de voz en su montaje.
 4. Dada una pieza sin video, las alternativas llegan en menos de 10 minutos; con video, en
   menos de 30 minutos.
 5. Dada una pieza en su tercera ronda, cuando intento pedir otra, entonces veo el
   mensaje de máximo de rondas y la opción Editar a mano.
 6. Dado que el rehacer falla, entonces la original vuelve a borrador con alerta y llega un
   aviso en el panel.
 7. Las alternativas tienen en cuenta los comentarios de rondas anteriores: dado que en
   la ronda 1 pedí "sin emojis" y en la 2 "más corto", entonces las alternativas de la ronda 2
   no tienen emojis y son más cortas que la original.



                                                                                          14 / 30
HU-13 · Elegir entre alternativas
Prioridad Alta · Puntos 5 · Paso 9.4 · Depende de HU-12

Como dueño, quiero ver las alternativas lado a lado con la original, para elegir la mejor.

Pantalla. Vista comparativa: la original a la izquierda y las alternativas a su derecha (en el
celular, deslizables). Cada una muestra su vista previa, texto, combinación, red y la frase
de qué cambió. Botones por alternativa: Usar esta y Usar y aprobar. Arriba, el comentario
que diste y un enlace al historial.

API

      GET /api/{marca}/piezas/{id}/versiones → la cadena completa (original,
      alternativas de cada ronda) con sus comentarios.
      POST /api/{marca}/piezas/{id}/elegir con { "alternativa_id": "...",
      "aprobar": false } .

Reglas. Al elegir, la elegida queda en borrador (o aprobada si aprobar = true ) y la
original y las demás alternativas de esa ronda pasan a descartada . Elegir la original
también es válido (descarta las alternativas). En el calendario solo se ve la pieza vigente
de cada cadena.

Criterios de aceptación

 1. Dadas una original y 2 alternativas, cuando pulso Usar esta en la segunda, entonces
      esa queda en borrador y las otras dos en descartada.
 2. Dado Usar y aprobar, entonces la elegida queda aprobada con una fila en
      aprobaciones .
 3. Dado el historial de una pieza con 2 rondas, entonces veo las 2 rondas con sus
      comentarios en orden.
 4. En Semana solo aparece la versión vigente.


HU-14 · Comentar el plan completo
Prioridad Media · Puntos 5 · Paso 9.4 · Depende de HU-12

Como dueño, quiero dejar un comentario sobre toda la semana, para corregir el rumbo sin
ir pieza por pieza.

Pantalla. Botón Comentar el plan en Semana, con un área de texto (10 a 1,000 caracteres)
y la lista de piezas que se van a rehacer (las que están en borrador), con casillas para
excluir alguna.

API. POST /api/{marca}/ejecuciones/{id}/feedback con { "texto": "...",
"excluir": ["id"] } . Guarda feedback con ejecucion_id y pieza_id nulo y lanza
markana-rehacer en modo plan.



                                                                                             15 / 30
Reglas. El Director rehace solo las piezas en borrador no excluidas, con una alternativa
cada una, y puede cambiar la mezcla de combinaciones y redes. Las aprobadas y
publicadas no se tocan.

Criterios de aceptación

 1. Dadas 6 piezas en borrador y 2 aprobadas, cuando comento "más videos y nada de
    carruseles", entonces se rehacen las 6, ninguna nueva es carrusel y las 2 aprobadas
    siguen igual.
 2. Dada una pieza excluida, entonces no se rehace.


HU-15 · Aprobar preferencias aprendidas
Prioridad Media · Puntos 5 · Paso 9.5 · Depende de HU-12

Como dueño, quiero que la agencia proponga reglas a partir de lo que le pido seguido,
para no repetir lo mismo cada semana.

Proceso. Cada lunes, antes del plan, el Analista lee los feedback de las últimas 4
semanas, agrupa los pedidos parecidos y propone una regla por grupo que aparezca 3
veces o más. También suma las preferencia_sugerida del Director. Si la regla ya existe,
aumenta veces .

Pantalla Ajustes › Preferencias. Dos listas: Propuestas (inactivas, con cuántas veces se
pidió y enlaces a los comentarios de origen) y Activas. Acciones: Activar, Editar texto,
Desactivar, Borrar y Nueva regla (manual).

API. GET /api/{marca}/preferencias , POST /api/{marca}/preferencias ( { "regla":
"..." } , 5 a 200 caracteres, origen = 'manual' , activa), PATCH
/api/{marca}/preferencias/{id} ( regla , activa ), DELETE
/api/{marca}/preferencias/{id} .

Reglas. Solo las activas entran a los skills como {{preferencias}} , una por línea. Máximo
20 activas (si hay más, el panel pide desactivar alguna).

Criterios de aceptación

 1. Dados 3 comentarios en 4 semanas pidiendo menos emojis, cuando corre el Analista,
    entonces aparece una propuesta inactiva "Usar menos emojis" con veces = 3.
 2. Dada una propuesta, cuando la activo, entonces el siguiente plan la recibe en
    {{preferencias}} (comprobable en la entrada del paso del Director en
    pasos_ejecucion ).
 3. Dada una regla desactivada, entonces deja de aparecer en {{preferencias}} .
 4. Dadas 20 activas, cuando activo otra, entonces responde 409 con código
    MAX_PREFERENCIAS .




                                                                                           16 / 30
Épica 5 · Contenido local (Perú y distritos)

HU-16 · Configurar mis distritos
Prioridad Alta · Puntos 3 · Paso 9.1 · Depende de HU-02

Como dueño, quiero indicar en qué distritos vendo y cuáles son más importantes, para
que el contenido le hable a esa gente.

Pantalla Ajustes › Público. Tabla con nombre, prioridad (1 a 5 con estrellas), coordenadas,
notas y activo. Botón Agregar distrito con un buscador de los 43 distritos de Lima
Metropolitana y los 7 del Callao (lista fija en el código) que completa las coordenadas
aproximadas; se pueden ajustar a mano.

API. GET/POST /api/{marca}/distritos , PATCH/DELETE
/api/{marca}/distritos/{id} .

Validaciones. Nombre único; prioridad de 1 a 5; latitud entre −18.5 y 0, longitud entre −82 y
−68 (rango del Perú); notas hasta 500 caracteres. No se puede borrar un distrito usado en
una fecha clave: se desactiva.

Criterios de aceptación

 1. Dado que agrego Miraflores con prioridad 5, entonces aparece en la lista con sus
    coordenadas.
 2. Dadas coordenadas fuera del Perú, entonces responde 400 con código
     COORDENADAS .
 3. Dado que no hay distritos activos, cuando se lanza el plan, entonces el panel muestra
    el aviso "Agrega al menos un distrito" y el worker usa la ciudad general (Lima)
    dejándolo en el registro.
 4. Dado un distrito inactivo, entonces no aparece en {{distritos}} ni en ninguna pieza.


HU-17 · Editar el calendario de fechas
Prioridad Alta · Puntos 3 · Paso 9.1 · Depende de HU-02

Como dueño, quiero mantener las fechas clave, para que el plan aproveche feriados,
fechas comerciales y eventos locales.

Pantalla Ajustes › Calendario. Vista de mes y vista de lista. Cada fecha muestra nombre,
tipo (feriado, comercial, local, marca) con color, relevancia (1 a 5), distrito (si es local) e
idea base. Botón Agregar fecha y opción Repetir cada año que crea la misma fecha del
año siguiente.

API. GET /api/{marca}/fechas?desde&hasta , POST , PATCH /{id} , DELETE /{id} .




                                                                                                  17 / 30
Validaciones. Fecha y nombre obligatorios; no se repite el par fecha y nombre;
distrito_id obligatorio si el tipo es local .

Reglas. El worker pasa al Director las fechas de los próximos 14 días. Desde el 1 de
diciembre, si no hay fechas cargadas del año siguiente, Inicio muestra el aviso "Carga el
calendario de 2028".

Criterios de aceptación

 1. Dado el script 007 ejecutado, entonces el calendario muestra los 16 feriados de 2027 y
    las fechas comerciales.
 2. Dada una fecha local sin distrito, entonces responde 400 .
 3. Dada una fecha de relevancia 5 dentro de los próximos 14 días, entonces el plan
    incluye al menos una pieza con esa fecha en contexto .
 4. Dado el 1 de diciembre de 2027 sin fechas de 2028, entonces Inicio muestra el aviso.


HU-18 · Revisar las tendencias de la semana
Prioridad Media · Puntos 8 · Paso 9.2 · Depende de HU-16

Como dueño, quiero ver qué está de moda en el Perú antes del plan, para apagar lo que no
va con mi marca.

Fuentes (trabajo markana-tendencias , domingo a las 8 p.m.)


 Fuente         Cómo                                         Resultado

 Google         Feed RSS de búsquedas en tendencia con       Hasta 20 temas
 Trends            geo=PE

 TikTok         Apify, actor data_xplorer/tiktok-            Hasta 50 hashtags
                trends , countryCode: PE , periodo 7 días

 Noticias       RSS de RPP, Andina y El Comercio             Hasta 30 titulares de las
                                                             últimas 48 horas

 Clima          API de clima por coordenadas de cada         Pronóstico de 7 días
                distrito activo


Después, el Investigador puntúa cada tema (1 a 5), marca usar , explica el motivo y
descarta lo que toque un tema vetado.

Pantalla Semana › Tendencias. Lista agrupada por fuente con tema, relevancia, motivo,
enlace e interruptor Usar. Arriba: fecha y hora de la última actualización y estado de cada
fuente (ok o falló). Botón Actualizar ahora.




                                                                                         18 / 30
API. GET /api/{marca}/tendencias?semana=AAAA-MM-DD , PATCH
/api/{marca}/tendencias/{id} ( usar ), POST /api/{marca}/ejecuciones con tipo =
'tendencias' .

Criterios de aceptación

 1. Dado el domingo a las 8 p.m., entonces se guardan tendencias de al menos 3 fuentes
    con su relevancia y motivo.
 2. Dado que Apify falla dos veces, entonces se guardan las otras fuentes, el estado de
    TikTok dice "falló" y llega un aviso en el panel.
 3. Dada una tendencia sobre elecciones, entonces queda con usar = false y motivo
    "tema vetado".
 4. Dado que apago una tendencia antes del lunes, entonces no aparece en
    {{tendencias}} del plan.
 5. Una corrida semanal de Apify cuesta menos de US$0.50 (comprobable en Billing de
    Apify).


HU-19 · Mantener una lista de temas vetados
Prioridad Media · Puntos 2 · Paso 9.1 · Depende de HU-02

Como dueño, quiero definir temas que la agencia nunca toca, para proteger la marca.

Pantalla Ajustes › Temas vetados. Lista editable con interruptor de activo. Viene con los
cinco temas del script 007.

API. GET/POST /api/{marca}/temas-vetados , PATCH/DELETE /api/{marca}/temas-
vetados/{id} . Tema de 3 a 120 caracteres, único.

Reglas. Los temas activos van a los skills del Investigador y del Director como
{{temas_vetados}} . Además, src/estilo.ts revisa que el texto final no contenga
palabras clave de esos temas (columna temas_vetados.palabras , que agrega el script
007) y lo devuelve al Copywriter si las tiene.

Criterios de aceptación

 1. Dado el tema "política y elecciones" activo, entonces ninguna tendencia sobre
    elecciones queda marcada para usar.
 2. Dado un texto que menciona a un candidato, entonces el revisor de estilo lo devuelve.
 3. Dado un tema desactivado, entonces deja de enviarse en {{temas_vetados}} .




                                                                                        19 / 30
Épica 6 · Medios y biblioteca

HU-20 · Subir una foto para generar contenido
Prioridad Alta · Puntos 5 · Paso 8.2 · Depende de HU-02

Como dueño, quiero subir una foto desde el celular, para que la agencia cree piezas a
partir de ella.

Pantalla. En Biblioteca, botón Subir foto (en el celular ofrece cámara o galería). Pasos:
elegir archivo → vista previa → modo (Generar a partir de la foto o Usar tal cual) → nota
opcional (hasta 200 caracteres) → Guardar. Aviso fijo: "No subas fotos con caras
reconocibles". Barra de progreso durante la subida.

API

 1. POST /api/{marca}/biblioteca/subidas con { "nombre": "vaso.heic", "tipo":
      "image/heic", "tamano": 3500000 } → { "subida_id": "...", "url": "URL
      firmada de escritura", "expira": "..." } .
 2. El navegador sube el archivo directo al bucket con PUT .
 3. POST /api/{marca}/biblioteca/subidas/{id}/confirmar con { "modo":
      "foto_subida", "nota": "..." } : comprueba que el archivo existe, lo convierte a
      JPG si es HEIC (con sharp ), crea una miniatura de 400 px y guarda la fila en
      referencias_marca con origen = 'subida' .

Validaciones. Tipos JPG, PNG, HEIC o WEBP; máximo 20 MB; mínimo 1080 px en el lado
corto (si es menor, avisa que puede verse pixelada pero deja guardarla). Ruta en el bucket:
subidas/AAAA/MM/{uuid}.jpg .

Criterios de aceptación

 1. Dada una foto HEIC de 5 MB desde el celular, cuando la subo con modo Generar,
      entonces queda en el bucket como JPG, con miniatura, y aparece en Biblioteca › Mis
      fotos.
 2. Dado un PDF, entonces el panel lo rechaza antes de subir con el mensaje "Solo
      imágenes JPG, PNG, HEIC o WEBP".
 3. Dado un archivo de 25 MB, entonces se rechaza con el mensaje de tamaño máximo.
 4. Dada una foto subida en la semana, cuando corre el plan, entonces el Director la
    recibe en {{referencias_marca}} y puede usarla con modo_fuente =
      'foto_subida' .

 5. La URL de subida vence a los 10 minutos y no sirve para leer el archivo.




                                                                                            20 / 30
HU-21 · Publicar una foto tal cual
Prioridad Media · Puntos 2 · Paso 8.2 · Depende de HU-20

Como dueño, quiero usar una foto mía sin cambios, para mostrar algo real del día.

Pantalla. Al guardar una foto con modo Usar tal cual, el panel pregunta: "¿Para cuándo?"
(fecha y hora) y "¿En qué red?" (o "Que la agencia decida").

Proceso. Crea una pieza con modo_fuente = 'foto_tal_cual' , combinacion =
'texto_imagen' y etiqueta_ia = false , y lanza al Copywriter (y al Estratega si la red
quedó a criterio de la agencia). No llama al generador de imágenes. Solo recorta al formato
de la red si hace falta, centrado.

Criterios de aceptación

 1. Dada una foto con modo tal cual para mañana a las 8:00, entonces en menos de 3
    minutos aparece una pieza en borrador con mi foto y un texto nuevo.
 2. La pieza tiene etiqueta_ia = false y ninguna fila en medios_generados .


HU-22 · Ver la biblioteca
Prioridad Media · Puntos 3 · Paso 8.2 · Depende de HU-20

Como dueño, quiero ver las imágenes del libro de marca, mis fotos y todo lo generado,
para reutilizarlo.

Pantalla. Cuadrícula de miniaturas con pestañas Libro de marca, Mis fotos y Generado, y
filtros por tipo (imagen, video, voz, música) y por mes. Al abrir un elemento: vista grande o
reproductor, origen, fecha, proveedor y costo (si es generado), y las piezas que lo usan.
Acciones: Usar en una pieza nueva (abre el formulario de HU-21) y Archivar (deja de
ofrecerse a los agentes; no borra el archivo).

API. GET /api/{marca}/biblioteca?origen=&tipo=&mes=&pagina= (paginado de a 40) y
PATCH /api/{marca}/biblioteca/{id} ( archivada ).

Criterios de aceptación

 1. Dado el filtro Generado + video, entonces solo veo videos generados con su
    proveedor y costo.
 2. Dado un elemento archivado, entonces no aparece en {{referencias_marca}} del
    siguiente plan.
 3. Con 500 elementos, la primera página carga en menos de 1.5 segundos.


HU-23 · Ver y escuchar los medios antes de aprobar
Prioridad Alta · Puntos 3 · Paso 8.6 · Depende de HU-06




                                                                                         21 / 30
Como dueño, quiero ver la imagen y reproducir el video con sus voces y música en la
tarjeta, para aprobar con seguridad.

Pantalla. En el detalle: imagen a tamaño real o carrusel deslizable; para video, reproductor
con controles, subtítulos activables y botón de silencio. Debajo: guion con la voz de cada
línea, estilo de música y duración. Interruptor Etiqueta de IA visible.

API. GET /api/{marca}/piezas/{id}/medios → URLs firmadas de 15 minutos para cada
archivo, subtítulos en WebVTT y metadatos del montaje.

Reglas. Si la pieza tiene imagen o video realista generado, etiqueta_ia = true y el
interruptor está bloqueado. Solo se puede apagar en piezas foto_tal_cual .

Criterios de aceptación

 1. Dada una pieza con video, cuando abro el detalle, entonces se reproduce el montaje
    final con voz, música y subtítulos.
 2. El volumen del montaje está normalizado a −14 LUFS (±1), comprobado con ffmpeg -
    af loudnorm=print_format=json en la prueba automática del worker.
 3. Dada una pieza con imagen generada, entonces la etiqueta de IA está activada y no se
    puede apagar.
 4. Una URL firmada deja de funcionar a los 15 minutos.


Épica 7 · Publicación

HU-24 · Publicación automática en Instagram y Facebook
Prioridad Alta · Puntos 8 · Paso 7.2 · Depende de HU-08

Como dueño, quiero que lo aprobado se publique solo a su hora, para no estar pendiente.

Proceso ( markana-publicar , cada 5 minutos)

 1. Toma con select ... for update skip locked las piezas aprobada con
    programada_para <= now() , cuya cuenta tiene publica_auto = true .
 2. Genera URLs firmadas de 1 hora de los archivos.
 3. Instagram: crea el contenedor según el formato (imagen, carrusel, Reel, historia),
    espera a que esté listo (consulta su estado cada 10 segundos, máximo 5 minutos para
    videos) y lo publica. Facebook: publica en la página con su token.
 4. Si la pieza tiene etiqueta_ia = true y la API no permite marcar contenido hecho con
    IA, no la publica: la pasa a paquete manual y avisa.
 5. Guarda id_externo , publicada_en y el enlace; estado publicada .
 6. En redes extra con publicación automática, publica cada una con su texto adaptado.




                                                                                         22 / 30
Errores. Token vencido, archivo inválido o límite de la API: pieza en error con el mensaje
de Meta, aviso en el panel. En el detalle: botones Reintentar (vuelve a aprobada con hora
ahora) y Pasar a paquete.

Criterios de aceptación

 1. Dada una pieza de imagen aprobada para dentro de 10 minutos, entonces se publica
    en Instagram entre 0 y 5 minutos después de su hora y queda publicada con su
    enlace.
 2. Dado un Reel, entonces el publicador espera a que Meta procese el video antes de
    publicarlo.
 3. Dado un token vencido, entonces la pieza queda en error con el mensaje y llega un
    aviso en el panel.
 4. Dados dos publicadores corriendo a la vez, entonces ninguna pieza se publica dos
    veces.
 5. Dado Reintentar, entonces la pieza se publica en la siguiente corrida.


HU-25 · Paquete para publicar a mano
Prioridad Alta · Puntos 5 · Paso 7.2 · Depende de HU-08

Como dueño, quiero un paquete listo para TikTok, WhatsApp y Google Business, para
publicar en segundos.

Pantalla Publicar. Lista de paquetes de hoy y los próximos 7 días, ordenados por hora, con
los vencidos arriba en ámbar. Cada paquete: red, hora, vista previa, botón Descargar
(archivo en el formato de la red, nombre markana_AAAAMMDD_HHMM_red.ext ), botón
Copiar texto (texto y hashtags juntos) y botón Ya lo publiqué con campo opcional para
pegar el enlace.

Formatos. TikTok y estado de WhatsApp: MP4 1080 x 1920 o JPG 1080 x 1920. Google
Business: JPG 1200 x 900, texto sin hashtags.

API. GET /api/{marca}/paquetes?desde&hasta , GET
/api/{marca}/paquetes/{id}/descarga (URL firmada con Content-Disposition:
attachment ), POST /api/{marca}/piezas/{id}/publicada-manual con { "enlace":
"https://..." } opcional.

Criterios de aceptación

 1. Dada una pieza aprobada para TikTok, cuando llega su hora, entonces aparece en
    Publicar y llega un aviso en el panel con el enlace al paquete.
 2. Dado Copiar texto, entonces el portapapeles tiene el texto con sus hashtags.
 3. Dado Ya lo publiqué con un enlace válido, entonces la pieza pasa a publicada y
    guarda el enlace.


                                                                                        23 / 30
 4. Dado un enlace que no empieza con https:// , entonces responde 400 .
 5. En el celular, Descargar guarda el archivo en la galería o en Archivos.


HU-26 · Avisos en el panel
Prioridad Media · Puntos 2 · Paso 4.1 · Depende de —

Como dueño, quiero ver los avisos importantes en una campana del panel, para enterarme
de todo en cuanto entro, sin depender de otra app.

Implementación. src/avisos.ts en el worker y lib/avisos.ts en el panel:
avisar(tipo, mensaje, enlace) guarda una fila en la tabla avisos de la marca. En el
panel, una campana arriba a la derecha muestra el número de avisos sin leer y la lista al
abrirla; cada aviso trae un enlace directo a la pantalla. La campana se actualiza con el
mismo canal en vivo de la vista 3D ( GET /api/{marca}/eventos ). API: GET
/api/{marca}/avisos?no_leidos=true y POST /api/{marca}/avisos/{id}/leido . En la
nube, además, la alerta de Cloud Monitoring (Paso 11.9) te manda un correo si falla un
trabajo.


 Tipo                      Cuándo                        Ejemplo

  plan_listo               Termina el plan semanal       Markana: tu plan de la semana está
                                                         listo, 9 piezas por revisar

  alternativas_listas      Termina un rehacer            Markana: llegaron 2 alternativas
                                                         para el Reel del viernes

  paquete_hora             Llega la hora de un           Markana: hora de publicar en TikTok
                           paquete manual

  error                    Falla una ejecución o una     Markana: no se pudo publicar en
                           publicación                   Instagram (token vencido)

  limite_gasto             Se alcanza el límite de       Markana: llegaste al límite de US$5
                           medios                        en video este mes


Criterios de aceptación

 1. Dado cada tipo de la tabla, entonces se crea una fila en avisos con su plantilla y un
    enlace que abre la pantalla correcta.
 2. Dados 3 avisos sin leer, cuando abro el panel, entonces la campana muestra 3; al abrir
    uno, queda leído y el contador baja a 2.
 3. Dado un aviso nuevo con el panel abierto, entonces la campana se actualiza en menos
    de 5 segundos sin recargar la página.
 4. Los avisos de Markana solo aparecen en el panel de Markana.



                                                                                            24 / 30
Épica 8 · Resultados

HU-27 · Ver métricas y reporte del Analista
Prioridad Media · Puntos 8 · Paso 7.3 · Depende de HU-24

Como dueño, quiero saber qué funcionó, para invertir esfuerzo en lo que rinde.

Proceso. markana-metricas corre a las 6:00 y guarda en metricas (una fila por pieza y
día) alcance, reproducciones, guardados, compartidos, comentarios, clics y mensajes de
las piezas publicadas en los últimos 30 días. Las piezas manuales con enlace se registran
sin métricas automáticas. El lunes, el Analista escribe el reporte y lo guarda en
ejecuciones como salida de su paso.

Pantalla Resultados

    Selector de período (7, 30 o 90 días).
    Totales del período y variación contra el período anterior.
    Gráficos: alcance por red, rendimiento promedio por combinación, por tipo de
    contexto (fecha, tendencia, distrito) y por hora del día.
    Tabla de piezas ordenable por cualquier métrica, con enlace a cada publicación.
    Tarjeta con el último reporte del Analista: mejores, peores, aprendizajes, cambios
    sugeridos y nivel de confianza.

API. GET /api/{marca}/resultados?desde&hasta y GET
/api/{marca}/reportes/ultimo .

Criterios de aceptación

 1. Dada una pieza publicada ayer, cuando corre markana-metricas , entonces hay una
    fila en metricas con la fecha de hoy.
 2. Dado el período de 30 días, entonces los gráficos muestran solo piezas publicadas en
    ese período.
 3. El reporte tiene como máximo 5 aprendizajes y 3 cambios, y entra como
    {{reporte_analista}} en el plan siguiente.
 4. Con menos de 3 piezas publicadas, el reporte marca confianza baja.


Épica 9 · Ajustes

HU-28 · Cambiar el modelo de un agente
Prioridad Alta · Puntos 3 · Paso 5.1 · Depende de HU-02




                                                                                         25 / 30
Como dueño, quiero cambiar el modelo principal, el respaldo y la temperatura de cada
agente, para probar calidad y costo.

Pantalla Ajustes › Agentes y modelos. Tabla con los 10 agentes: nombre, modelo principal
(selector), respaldo (selector), temperatura (control deslizante de 0 a 2 con paso 0.1),
máximo de tokens de salida, versión del skill (selector con fecha) y costo promedio por
ejecución de los últimos 30 días. Botón Ver skill que muestra el texto del SKILL.md activo
(solo lectura).

API. GET /api/{marca}/agentes y PATCH /api/{marca}/agentes/{clave} con {
"modelo": "...", "respaldo": "...", "temperatura": 0.6, "max_tokens_salida":
4000, "skill_version_id": "..." } . Internamente usa la misma lógica que la función
asignar_modelo y actualiza agente_config.actualizado_en .

Validaciones. Solo modelos activo = true y entrena_con_datos = false ; respaldo
distinto del principal; temperatura de 0 a 2; tokens de 256 a 16,000.

Criterios de aceptación

 1. Dado que cambio el Copywriter a otro modelo, cuando corre el siguiente plan,
    entonces su paso en pasos_ejecucion usa ese modelo.
 2. Dado un modelo inactivo, entonces no aparece en el selector y la API responde 400 si
    se envía.
 3. Dado respaldo igual al principal, entonces responde 400 con código
    RESPALDO_IGUAL .
 4. Cambiar el modelo en Markana no cambia nada en la consultora.


HU-29 · Cambiar el proveedor de medios con límite de gasto
Prioridad Alta · Puntos 5 · Paso 8.2 · Depende de HU-02

Como dueño, quiero alternar entre Vertex y otros proveedores con un interruptor, para
controlar calidad y costo.

Pantalla Ajustes › Medios. Una tarjeta por tipo (imagen, video, voz, música) con:
proveedor activo (selector entre los de proveedores_medios ), interruptor encendido o
apagado, límite mensual en dólares, gasto del mes con barra de progreso y costo unitario
del proveedor elegido.

API. GET /api/{marca}/medios y PATCH /api/{marca}/medios/{tipo} con {
"proveedor": "vertex_imagen", "activo": true, "limite_usd": 5 } . Usa la lógica de
usar_proveedor .

Reglas. Antes de cada generación, el worker suma medios_generados.costo_usd del
mes para ese tipo; si sumando el costo estimado pasa el límite, no genera, marca la pieza
con alerta "Límite de gasto alcanzado" y avisa (HU-26). Si el tipo está apagado, las piezas


                                                                                           26 / 30
que lo necesitan se proponen con foto_tal_cual o en otra combinación.

Criterios de aceptación

 1. Dado que cambio imagen de Vertex a FLUX, cuando se genera la siguiente imagen,
    entonces la fila de medios_generados tiene el proveedor FLUX.
 2. Dado un límite de US$5 en video con US$4.80 gastados y un video estimado en
    US$0.50, entonces no se genera, la pieza queda con alerta y llega el aviso.
 3. Dado video apagado, entonces el plan no propone piezas texto_video ni
    solo_video .
 4. Un límite negativo responde 400 .


HU-30 · Ajustar las reglas de estilo
Prioridad Media · Puntos 3 · Paso 8.1 · Depende de HU-02

Como dueño, quiero definir emojis, hashtags, exclamaciones y frases prohibidas, para que
el contenido no suene a IA.

Pantalla Ajustes › Estilo. Campos numéricos para máximo de emojis (0 a 5), hashtags (0 a
10) y exclamaciones (0 a 3). Lista editable de frases prohibidas. Un área Probar un texto
que muestra en vivo qué reglas incumple.

API. GET /api/{marca}/estilo , PUT /api/{marca}/estilo y POST
/api/{marca}/estilo/probar con { "texto": "..." } → { "ok": false,
"problemas": ["Tiene 4 emojis; el máximo es 3"] } . Usa el paquete compartido
packages/estilo .

Criterios de aceptación

 1. Dado máximo de emojis 2, cuando pruebo un texto con 3, entonces veo el problema.
 2. Dada una frase prohibida nueva, entonces el siguiente plan no la usa y el revisor del
    worker la detecta.
 3. Ningún texto aprobado supera los máximos vigentes al momento de aprobar.


HU-31 · Elegir y escuchar las voces
Prioridad Baja · Puntos 3 · Paso 8.3 · Depende de HU-29

Como dueño, quiero escuchar y cambiar las voces de narradora, barista y cliente, para que
suenen como mi marca.

Pantalla Ajustes › Voces. Una fila por voz (clave, descripción, proveedor, voz, estilo) con
botón Escuchar muestra y selector de voz del proveedor.




                                                                                          27 / 30
API. GET /api/{marca}/voces , PATCH /api/{marca}/voces/{clave} (usa usar_voz ) y
POST /api/{marca}/voces/{clave}/muestra , que genera una frase fija ("Hola, te
esperamos hoy en Markana hasta las once"), la guarda en caché en el bucket y devuelve
su URL firmada. La muestra cuenta en el gasto de voz.

Criterios de aceptación

 1. Dado que pulso Escuchar en la narradora, entonces suena la muestra en menos de 5
    segundos (o al instante si ya está en caché).
 2. Dado que cambio la voz del barista, entonces el siguiente video usa la nueva voz en
    sus líneas.



Épica 10 · Agencia de Marketing, registro y consultora

HU-32 · Ver la Agencia de Marketing en 3D en vivo
Prioridad Media · Puntos 8 · Paso 6 · Depende de HU-04

Como dueño, quiero ver a los agentes trabajar en la vista 3D de mi Agencia de Marketing,
para entender en qué va el plan.

Pantalla Agencia de Marketing. Escena Three.js (componente
components/agencia/AgenciaMarketing.tsx , cargado sin SSR) con 10 escritorios y un
personaje por agente con su nombre. Estados: gris (esperando), animación de escribir
(pensando), verde (terminó), rojo (error). Líneas animadas entre el Director y el
especialista al que le encarga trabajo. Panel lateral al hacer clic en un agente: último paso,
modelo, tokens, costo, duración y resumen de la salida. Barra superior con la ejecución en
curso, su tipo y el tiempo transcurrido.

API. GET /api/{marca}/eventos (Server-Sent Events). El panel escucha
pg_notify('pasos', ...) con una conexión dedicada por marca y reenvía { "id",
"agente", "estado", "ejecucion_id" } . Mensaje de vida cada 25 segundos. GET
/api/{marca}/pasos/{id} para el detalle.

Rendimiento y accesibilidad. Mínimo 30 cuadros por segundo en un celular de gama
media; si baja de 20 por 5 segundos, reduce la calidad (sin sombras). Si el dispositivo no
soporta WebGL, muestra la misma información como lista de agentes con su estado.

Criterios de aceptación

 1. Dado un plan en curso, cuando un paso cambia a pensando , entonces su agente se
    anima en menos de 2 segundos.
 2. Dado un paso en error , entonces el agente se pone en rojo y el panel lateral muestra
    el error.




                                                                                           28 / 30
 3. Dado que se corta la conexión, entonces el navegador reconecta solo y recupera el
    estado actual.
 4. Dado un navegador sin WebGL, entonces veo la lista de agentes con su estado.
 5. Los eventos de Markana nunca llegan a la vista de la consultora.


HU-33 · Ver el registro y los costos
Prioridad Media · Puntos 3 · Paso 5.1 · Depende de HU-04

Como dueño, quiero ver cada ejecución con sus pasos y costos, para detectar errores y
controlar el gasto.

Pantalla Registro. Lista de ejecuciones (tipo, inicio, duración, estado, costo de modelos y
de medios). Al abrir una: sus pasos en orden con agente, modelo, si usó respaldo, tokens,
costo, duración, entrada y salida (plegables) y error. Filtros: fecha, tipo, agente y estado.
Totales del mes arriba. Botón Exportar CSV.

API. GET /api/{marca}/registro?desde&hasta&tipo&estado&pagina , GET
/api/{marca}/registro/{ejecucion_id} y GET /api/{marca}/registro.csv .

Criterios de aceptación

 1. Dada una ejecución con 15 pasos, entonces veo los 15 en orden y la suma de costos
    coincide con el total.
 2. Dado el filtro estado = error, entonces solo veo ejecuciones con error.
 3. El CSV tiene una fila por paso con todas las columnas de la tabla.


HU-34 · Llenar la consultora sin activarla
Prioridad Baja · Puntos 2 · Paso 14 · Depende de HU-02

Como dueño, quiero cargar los datos de la consultora sin que genere contenido, para
tenerla lista.

Reglas. Con la consultora apagada, en su panel solo funcionan las pantallas de Ajustes
(marca, público, calendario, temas vetados, agentes y modelos, medios, voces, estilo,
redes). No hay trabajos ni programaciones de la consultora en Cloud Run o Cloud
Scheduler. El interruptor Activar marca en Ajustes › Marca muestra la lista de los 7 pasos
del plan para activarla y no hace nada por sí solo.

Criterios de aceptación

 1. Dada la consultora apagada, cuando guardo su ficha de marca, entonces se guarda en
    la base consultora .
 2. Dada la consultora apagada, gcloud scheduler jobs list no muestra trabajos
     consultora-* .



                                                                                           29 / 30
 3. Dada la consultora apagada, cualquier ruta de API que no sea de Ajustes responde
    423 .



Trazabilidad con el manual

 Proceso del manual                  Historias

 Entrar y elegir la marca            HU-01, HU-02, HU-03

 P1 · Preparar la semana             HU-04, HU-05, HU-18, HU-26

 P2 · Revisar una pieza              HU-06, HU-07, HU-08, HU-09, HU-10, HU-11, HU-23

 P3 · Pedir alternativas             HU-12, HU-13, HU-14, HU-15

 P4 · Usar tus fotos                 HU-20, HU-21, HU-22

 P5 · Publicación automática         HU-24

 P6 · Publicar a mano                HU-25

 P7 · Resultados                     HU-27

 P8 · Ajustes                        HU-16, HU-17, HU-19, HU-28, HU-29, HU-30, HU-31,
                                     HU-34

 P9 · Agencia de Marketing en vivo   HU-32, HU-33




                                                                                        30 / 30
