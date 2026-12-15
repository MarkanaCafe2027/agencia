# Próximos bloques de código: J1 y J2

Dos bloques nuevos, pedidos el 15 de diciembre después de las fallas del plan en la nube (D157 a D160). Los dos los hace una sola sesión de Claude Code, para no chocar en `main`. Orden recomendado: primero J1, porque sin él el plan no termina; después J2.

## J1 · Plan por piezas (el arreglo de fondo de D160)

**Estado: hecho el 15 de diciembre (D161).** Las diferencias con lo planeado están en D161: el esqueleto del Director conserva su límite de tokens, los trabajos siguen en 90 minutos y, con el video apagado, el esqueleto vuelve al Director. Falta J1b.

**El problema.** Hoy el Director conversa con su equipo y al final reescribe todo el plan en un solo JSON: de 5 a 10 piezas, cada una con texto, `arte`, `guion`, `audio` y `montaje`. Esa respuesta pasa de 16.000 tokens, se corta y tarda más de 38 minutos. Si falla, Cloud Run repite el plan desde cero. D159 y D160 subieron los límites como parche.

**La solución.** El Director decide *qué* se publica y el worker arma *cómo*, pieza por pieza. Ninguna respuesta pasa de unos pocos miles de tokens.

### Cómo funciona

1. **Etapa 1 · Esqueleto (Director, Investigador y Estratega).**
   - El Director solo llama al Investigador (ideas) y al Estratega (combinación, red, día y hora).
   - Entrega un JSON corto, `esqueleto`:
     - para el plan: `semana` y `resumen`;
     - para cada pieza: `fecha`, `hora`, `combinacion`, `red`, `formato`, `redes_extra` (sin texto), `motivo`, `contexto`, `objetivo`, `idea`, `modo_fuente` y `referencias`;
     - también por pieza, un `encargo` de una o dos frases para los especialistas.
   - `validarEsqueleto` (en `piezas.ts`) revisa:
     - que haya de 5 a 10 piezas dentro de los 7 días;
     - que las fechas de relevancia 4 o 5 tengan su pieza;
     - que haya al menos 3 combinaciones;
     - que solo se usen medios encendidos.
   - El esqueleto se guarda en `ejecuciones.esqueleto`.
2. **Etapa 2 · Cada pieza (el worker llama a los especialistas, sin el Director en medio).** Según la combinación:
   - texto: el Copywriter entrega `texto`, `hashtags` y el texto de cada red extra;
   - imagen o carrusel: el Director de arte entrega `arte`;
   - video: el Productor de video (`guion`), luego el Director de arte (escenas), luego el Productor de audio (`audio`) y al final el Editor de video (`montaje`).

   Cada especialista recibe la ficha de la pieza, el encargo y lo que ya entregaron los anteriores para esa misma pieza. Su respuesta es un JSON chico, validado con su propio esquema. Si no valida, se le pide una corrección.
3. **Etapa 3 · Revisión del Director, pieza por pieza.**
   - Una llamada corta: recibe la pieza armada y responde `{ "ok": true }` o `{ "cambios": [{ "agente", "instruccion" }], "alerta" }`.
   - Hay una sola ronda de cambios. Si la pieza sigue sin cumplir, queda con `alerta`, como dice hoy el skill.
4. **Guardado pieza por pieza.**
   - Al terminar cada pieza, el worker hace lo mismo que hoy: `corregirEstilo`, guarda la pieza en borrador y genera sus medios en el acto.
   - Una pieza que falla se descarta con su motivo y el plan sigue. Si no queda ninguna pieza, la ejecución falla.
5. **Reanudar sin rehacer.**
   - Cada pieza guarda su número dentro del esqueleto (`piezas.orden_plan`).
   - Si Cloud Run reintenta la ejecución, el worker lee el esqueleto guardado, salta las piezas que ya están y sigue con las demás. No paga dos veces.

### Lo que cambia

- **Base:** `db/sql/018_plan_por_piezas.sql`, con `ejecuciones.esqueleto jsonb` y `piezas.orden_plan int`.
- **Skills:**
  - `skills/director/SKILL.md`: «Cómo trabajas» y «Respuesta» pasan a ser el esqueleto, y se agrega la revisión por pieza. Las reglas de marca de la revisión final no cambian.
  - Los skills de los 6 especialistas dejan claro su JSON de salida. Hoy ya lo tienen; solo se ajusta lo que el worker necesite.
- **Worker:**
  - nuevo `apps/worker/src/plan-por-piezas.ts`, con las etapas 2 y 3 y sus esquemas;
  - `orquestador.ts`: `conversarDirector` se mantiene para la etapa 1 y queda limitado al Investigador y al Estratega;
  - `plan-semanal.ts`: arma las 3 etapas y deja de guardar todo al final;
  - `piezas.ts`: `validarEsqueleto` y los esquemas parciales.
- **Límites:** con respuestas chicas, Ajustes › Agentes puede volver a unos 8.000 tokens de salida, y el trabajo `plan`, a 60 minutos.
- **Después (J1b):** el mismo esquema para «Pedir alternativas» (HU-12) y «Comentar el plan» (HU-14), en `rehacer.ts` y `plan-comentado.ts`. Hoy son más chicos (de 1 a 3 alternativas) y pueden esperar.

### Pruebas

- **Vitest de unidad:**
  - `validarEsqueleto` (piezas, fechas, combinaciones, medios apagados);
  - el esquema de cada especialista;
  - qué especialistas se llaman y en qué orden, para cada combinación.
- **Vitest con base:**
  - los criterios de HU-02 a HU-06 siguen pasando con las respuestas grabadas: ejecución ok, de 5 a 10 piezas, respaldo, JSON inválido, plan en curso, reglas de estilo y costo;
  - una pieza que falla no tumba el plan;
  - reanudar después de una caída no duplica piezas ni pagos;
  - ninguna llamada pide más de 8.000 tokens.
- **Playwright:** sin pantallas nuevas. La Semana debe seguir igual, a 1440 y 390 px.

### Cierre

D161 en `docs/decisiones.md` y el estado en este plan. Después, «Generar plan» en la nube y revisar el Registro: cada paso debe ser corto.

## J2 · Medios en vivo en la Agencia de Marketing

**Estado: hecho el 15 de diciembre (D162).** Diferencias con lo planeado (ver D162):
- `terminado_en` lo pone un trigger de la base y no el worker;
- el medio se muestra como texto en la etiqueta del agente, no como ícono;
- los medios de montaje y de muestra de voz no se siguen (los de rehacer, sí).

**Lo que pediste.** Que en «Agencia de Marketing» se vea, para seguirlo, cuando se está generando la imagen, el video, la voz o la música de cada pieza.

**Lo que hay hoy.** El canal en vivo (`GET /api/{marca}/eventos`) avisa de los pasos de los agentes, los avisos y las ejecuciones. La tabla `medios_generados` ya anota cada medio con su estado `generando`, `ok` o `error`, pero no avisa a nadie. Por eso, mientras se generan los medios, la sala 3D se ve quieta.

### Cómo funciona

1. **Aviso desde la base:** `db/sql/019_medios_en_vivo.sql`.
   - Un trigger en `medios_generados` (al insertar y al cambiar `estado`) llama a `pg_notify('medios', …)` con: `id`, `pieza_id`, `tipo` (imagen, video, voz o música), `rol`, `estado` y `ejecucion_id` (de la pieza).
   - Columna nueva `terminado_en`, para medir cuánto tardó cada medio.
2. **Canal en vivo:** `lib/en-vivo.ts` escucha también `medios` y reparte un evento `medio`.
3. **Quién lo hace en la sala 3D:**

   | Medio | Agente |
   |---|---|
   | Imagen | Director de arte |
   | Video | Productor de video |
   | Voz y música | Productor de audio |
   | Montaje (opcional) | Editor de video |

   Mientras haya un medio en `generando`, ese agente se ve trabajando, con un estado nuevo, «Generando imagen», «Generando video», etc. Encima de su escritorio aparece el ícono del medio.
4. **Panel «Medios en curso»,** junto al detalle del agente. Una fila por medio de la ejecución:
   - la pieza (su idea), el tipo y el proveedor (Gemini, Veo, Chirp 3 HD, Lyria);
   - el estado: «Generando…» con los segundos que lleva, «Listo» con su costo, o «Error» con el motivo;
   - un enlace a la pieza.

   Arriba, un total con lo listo, lo que va en curso, lo que falló y el gasto en dólares.
5. **Foto inicial y repetición:**
   - la foto que carga la pantalla (`lib/vista-agencia.ts`) trae los medios de la ejecución en curso o elegida;
   - la «Repetición» también reproduce los medios, con sus horas de inicio y fin;
   - lo mismo para las tareas `montaje`, `rehacer` y `muestra_voz`.
6. **Accesibilidad:**
   - en la lista sin 3D, el mismo panel;
   - los cambios se anuncian con `aria-live="polite"`;
   - el estado se dice con palabras, no solo con color.

### Lo que cambia

- **Base:** `019_medios_en_vivo.sql`, con el trigger, la columna y los permisos de lectura de `panel_markana` y `panel_consultora`.
- **Worker:** `medios/index.ts` y `audio/index.ts` anotan `terminado_en` al terminar.
- **Panel:**
  - `lib/en-vivo.ts`, `lib/en-vivo-cliente.ts` y `lib/vista-agencia.ts`;
  - `components/agencia/vista-agencia.tsx` y `AgenciaMarketing.tsx`;
  - un componente nuevo, `components/agencia/medios-en-curso.tsx`.

### Pruebas

- **Vitest con base:**
  - el trigger avisa al insertar y al cambiar el estado, con `ejecucion_id`;
  - la foto inicial trae los medios de la ejecución;
  - cada marca solo ve sus propios medios.
- **Vitest de unidad:** el mapeo de medio a agente y el texto de cada estado.
- **Playwright, a 1440 y 390 px:**
  - llega un evento `medio` y el Director de arte pasa a «Generando imagen», con su fila en el panel;
  - al terminar dice «Lista» con su costo;
  - un error muestra el motivo;
  - sin WebGL, la lista hace lo mismo.

### Cierre

D162 en `docs/decisiones.md` y el estado en este plan. Para verlo en la nube: «Generar plan» con la Agencia de Marketing abierta.

## Riesgos y coordinación

- **J1 cambia el corazón del plan.** Los 322 casos de las pruebas con base se repasan. Ninguno se borra para pasar.
- **Una sola sesión a la vez.** La otra sesión de Claude Code no sube a `main` mientras dure J1.
- **J2 no depende de J1.** Con J1, los medios salen pieza por pieza y el seguimiento se aprovecha mejor.
