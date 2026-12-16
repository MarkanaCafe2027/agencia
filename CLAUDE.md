# Agencia de agentes Markana

Repositorio de una agencia privada de 10 agentes de marketing para Markana Café, con una consultora de TI preparada pero apagada. Todo se construye y se prueba primero en local con Docker Compose; la nube de Google Cloud (Cloud Run, Cloud SQL, Secret Manager) llega en el Paso 11 del plan.

## Fuentes, en orden de prioridad

1. `markana_marca/` es el libro de marca (`tokens.json`, `LEEME.md`, logos y referencias). **Manda sobre todo lo demás.**
2. Este archivo, con las reglas de marca aplicadas y las correcciones al plan.
3. `docs/plan_original.md`: los Pasos 1 a 15, con esquemas SQL, Dockerfiles, docker-compose y comandos. Para un subpaso, léelo aquí y no lo inventes.
4. `docs/skills_agentes.md`: los 10 SKILL.md de los agentes.
5. `docs/historias_usuario.md`: las 34 historias con criterios de aceptación y reglas técnicas comunes.
6. `docs/manual_usuario.md`: cómo se usa el panel.

Los PDF originales están junto a cada `.md` en `docs/`. Si el texto de un `.md` sale cortado (tablas o código partido entre páginas), revisa el PDF.

## Cómo trabajar

- Cada pieza se construye **ya con las reglas de marca y las correcciones de abajo**. No hay un paso aparte para parchearlas después.
- Cada decisión que se aparta del plan o lo completa se anota en `docs/decisiones.md` (con su número) en el mismo commit, junto con el estado del bloque. También se actualiza el plan de ejecución (estado y qué se hizo).
- Antes de crear o cambiar archivos, di cuáles vas a tocar. Muestra el diff de los cambios grandes antes de guardar.
- Cada historia se cierra con pruebas: Vitest para lógica y API; Playwright para pantallas a 1440 y 390 px.
- Ninguna clave va en el código ni en Git: solo variables de entorno (`.env*` está en `.gitignore`).
- Cada marca usa su propio pool, usuario de base, bucket y secretos. Nunca se mezclan datos.
- Los scripts SQL son numerados en `db/sql/` y se ejecutan en orden.
- Errores con el formato `{ "error": { "codigo", "mensaje" } }`.
- Antes de cada commit importante: `npm audit --omit=dev --audit-level=high`.
- Stack: Node 26.15+ con TypeScript (`apps/worker`), Next.js App Router + Tailwind + Three.js (`apps/panel`), node-cron (`apps/programador`), `packages/estilo`, Postgres 16 y fake-gcs-server.
- Entorno: Windows, repositorio en `D:\Markana_Cafe\agencia`.

## Reglas de marca (mandan sobre `docs/`)

**Negocio:** Markana es un coffee cart que lleva café de especialidad hecho al momento a eventos: cumpleaños, baby showers, bautizos, reuniones en casa y eventos de empresa. No tiene local fijo ni ubicación u horario del día. Frase: «Un buen café donde estés».

**Menú (decisión del dueño, D171; manda sobre el libro de marca):** por ahora solo espresso doble, americano, cappuccino, latte, iced caramel latte e iced moka latte. Sin frappés ni bebidas para niños. La cafetera del carrito es una Rocket Espresso Giotto FAST: nunca otra marca ni modelo.

**Llamado a la acción:** «Arma tu evento», «Reserva tu fecha» o «Escríbenos por WhatsApp». Por ahora, solo WhatsApp: el formulario que menciona `tokens.json` todavía no existe. Nunca «te esperamos hoy» ni «hasta las 11». En `piezas.objetivo`, `visitas` pasa a ser `reservas`.

**Público:** mamás y papás de 25 a 44 años que celebran, y empresas (RR. HH. y marketing). Público principal en Instagram: de 25 a 34 años. Los distritos son la zona de servicio, no lugares donde se para el carrito.

**Precios:** todavía no están definidos y se cargan al final (paso I0). Mientras `marca.productos` no tenga precios, ningún agente escribe precios ni promociones con monto: se invita a cotizar por WhatsApp.

**Tono:** hablamos de tú; frases cortas, una idea por frase; cálidos, no empalagosos. Nada de mayúsculas gritadas ni tecnicismos.

**reglas_estilo (valores iniciales):** `max_emojis = 2` (el Community manager usa 1), `max_hashtags = 3` (con mayúsculas, por ejemplo #MarkanaCafe #CoffeeCart #Lima; no hay regla de minúsculas), `max_exclamaciones = 1`. Frases prohibidas: las del plan («descubre», «sumérgete», «en el mundo de», «eleva tu experiencia», «no es solo un») más «estimado cliente» y «súper promo».

**Testimonios:** prohibido inventarlos. Solo con la frase real de un cliente y una foto real del evento.

**Video:** de 10 a 15 segundos. El Editor de video rechaza más de 15.

**Imagen (Director de arte y generador):**
- Calidad de fotografía comercial profesional de bebidas, natural y no plástica; nunca estilo «foto de celular» (decisión del dueño, D166). Cada prompt recibe las fotos de producto que nombra, nunca el logo; y el cierre con el logo de los videos lo monta el editor, no la IA.
- Luz natural de día. La bebida es la protagonista: manos y detalles (latte art, hielo, vasos).
- Fondos de jardín, madera o lino, claros y con tonos verdes. Para imágenes hechas con IA, también fondos blancos o negros con mucho aire.
- Nunca flash, noche, filtros fuertes, sepia, estilo vintage, marrones, tonos tierra ni fondos desordenados.
- Nunca caras de invitados sin su permiso. No hay personas generadas en primer plano: como mucho manos.
- Nunca logos inventados o redibujados por la IA. El logo y el texto se ponen después con las plantillas (post producto, post frase, post evento, post testimonio, historia encuesta, historia reserva, historia menú).
- Ejemplo de prompt: "Professional commercial beverage photography of the paper cup from reference vaso_papel on a light wooden table with a white linen napkin in a garden, soft diffused morning daylight, 85mm lens, f/2.8, shallow depth of field, clean negative space at the top, white and green tones, no text, no logo".

**Logo:** solo las versiones de `markana_marca/logos/`, sin estirar, girar, recolorear ni agregar efectos. El verde menta sobre blanco está aprobado. Fuera de ese logo, el menta y el menta claro nunca van como texto o línea sobre blanco.

**Colores y letras:** solo los de `tokens.json`. Títulos en Fredoka (en mayúsculas); textos en DM Sans.

**Redes:** Instagram es `@markana_cafe` (por ahora; D138). Facebook es para familias y eventos sociales. LinkedIn es para empresas: es nueva y va como paquete manual, en 1200x1200 y 1200x627. `cuentas_sociales.red` admite `linkedin`.

**Revisión final del Director:** las 6 preguntas «Antes de publicar» de `markana_marca/LEEME.md` (logo, color, letras, foto, texto y contraste).

## Correcciones al plan original (aplicarlas al construir)

1. `003_marca_markana.sql`: `color_hex = '#34C29A'`; `colores` y `tipografias` desde `tokens.json`; `figma_file_key = 'g9NFf0yzmwERBWEDKtWcGh'` y `figma_node_id = '147:632'`.
2. Son 10 agentes, no 8: `v_config_agentes` devuelve 10 filas y Ajustes muestra 10.
3. Un solo campo, `piezas.modo_fuente`, con los valores `libro_marca`, `foto_subida` y `foto_tal_cual` (el plan también decía `modo_medio` y `desde_foto`).
4. En `005_medios.sql`, `referencias_marca` se crea antes de cualquier columna que la referencie. `markana_marca/referencias_marca.sql` se ejecuta después de `005`.
5. El canal en vivo es `GET /api/{marca}/eventos` (no `/api/en-vivo`).
6. El worker se prueba en local con `docker compose exec worker-markana node dist/lanzar.js <tarea>` (sin Auth Proxy).
7. `cloudbuild.yaml` actualiza los 5 trabajos de Markana: plan, metricas, publicar, tendencias y rehacer.
8. `voces.idioma`: probar primero `es-US` o una voz latinoamericana neutra (no `es-MX` por defecto).
9. Text-to-Speech se activa en el subpaso 11.3.
