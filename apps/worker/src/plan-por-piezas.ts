// J1 (D161): el plan semanal pieza por pieza.
// Etapa 2: según la combinación, el worker le pide a cada especialista su parte de la pieza, sin
// el Director en medio. Cada especialista recibe la ficha, el encargo y lo que ya entregaron los
// anteriores, y responde un JSON chico que se valida con su propio esquema (una corrección).
// Etapa 3: el Director revisa la pieza armada; puede pedir una ronda de cambios. Si después de
// esa ronda todavía no la aprueba, la pieza queda con alerta.

import { z } from 'zod';
import { pareceIngles } from './audio/idioma.js';
import { pideCierreOLogo } from './medios/referencias.js';
import { llamarAgente } from './especialista.js';
import { extraerJson } from './json.js';
import { esquemaPieza, fallosDePieza, type Ficha, type Pieza } from './piezas.js';
import type { Mensaje } from './ia.js';
import type { ConfigAgente, Dependencias } from './tipos.js';

/** Ninguna llamada de las etapas 2 y 3 pide más que esto: las respuestas son chicas. */
export const TOPE_TOKENS_PIEZA = 8000;

export type Especialista = 'copywriter' | 'director_arte' | 'productor_video' | 'productor_audio' | 'editor_video';
type Parte = 'copy' | 'arte' | 'guion' | 'audio' | 'montaje';

const PARTE: Record<Especialista, Parte> = {
  copywriter: 'copy',
  director_arte: 'arte',
  productor_video: 'guion',
  productor_audio: 'audio',
  editor_video: 'montaje',
};

/** Quiénes arman la pieza y en qué orden, según su combinación (skill del Director, paso 5). */
export function especialistasDe(f: Pick<Ficha, 'combinacion' | 'modo_fuente'>): Especialista[] {
  // Con la foto tal cual no se genera nada: solo hace falta el texto.
  if (f.modo_fuente === 'foto_tal_cual' || f.combinacion === 'solo_texto') return ['copywriter'];
  if (f.combinacion === 'texto_imagen' || f.combinacion === 'texto_carrusel') return ['copywriter', 'director_arte'];
  return ['copywriter', 'productor_video', 'director_arte', 'productor_audio', 'editor_video'];
}

// ---------- Esquemas de cada especialista ----------

const objeto = z.object({}).passthrough();

export const esquemaTexto = z.object({
  texto: z.string().trim().min(1, 'falta el texto').max(2200, 'el texto pasa de 2200 caracteres'),
  hashtags: z.array(z.string()).default([]),
  redes_extra: z.array(z.object({ red: z.string(), texto: z.string() })).default([]),
});

const esquemaArte = z
  .object({
    prompts: z.array(z.object({ prompt: z.string().trim().min(1) }).passthrough(), { error: 'faltan los prompts' }).min(1, 'faltan los prompts'),
  })
  .passthrough();

const esquemaGuion = z
  .object({
    // La imagen de cada escena puede venir en `visual` o en el prompt del Director de arte.
    escenas: z.array(z.object({}).passthrough(), { error: 'faltan las escenas' }).min(1, 'faltan las escenas'),
    duracion_s: z.number().optional(),
  })
  .passthrough();

type Partes = {
  copy?: z.infer<typeof esquemaTexto>;
  arte?: Record<string, unknown>;
  guion?: Record<string, unknown>;
  audio?: Record<string, unknown>;
  montaje?: Record<string, unknown>;
};

const errorZod = (e: z.ZodError) => e.issues.map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`).join('; ');

/**
 * Valida la respuesta de un especialista para esta ficha. Acepta la parte suelta o envuelta en su
 * nombre ({"arte": {...}}). Devuelve la parte o el error para pedirle la corrección.
 */
export function validarParte(
  agente: Especialista,
  json: unknown,
  f: Pick<Ficha, 'combinacion'>,
): { ok: true; valor: Record<string, unknown> } | { ok: false; error: string } {
  const parte = PARTE[agente];
  let crudo = json as any;
  if (crudo && typeof crudo === 'object' && !Array.isArray(crudo) && crudo[parte] && typeof crudo[parte] === 'object') crudo = crudo[parte];
  if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) return { ok: false, error: 'la respuesta tiene que ser un objeto JSON' };
  switch (agente) {
    case 'copywriter': {
      const r = esquemaTexto.safeParse(crudo);
      return r.success ? { ok: true, valor: r.data } : { ok: false, error: errorZod(r.error) };
    }
    case 'director_arte': {
      const r = esquemaArte.safeParse(crudo);
      if (!r.success) return { ok: false, error: errorZod(r.error) };
      const n = r.data.prompts.length;
      if (f.combinacion === 'texto_carrusel' && (n < 3 || n > 10)) return { ok: false, error: `un carrusel necesita de 3 a 10 prompts; trae ${n}` };
      // D166: el cierre con el logo lo monta el editor; la IA no dibuja logos.
      if (r.data.prompts.some((x) => pideCierreOLogo(x.prompt))) {
        return { ok: false, error: 'un prompt pide el logo o la tarjeta de cierre: el editor pone el cierre con el logo oficial; quita ese prompt' };
      }
      return { ok: true, valor: r.data };
    }
    case 'productor_video': {
      const r = esquemaGuion.safeParse(crudo);
      if (!r.success) return { ok: false, error: errorZod(r.error) };
      const d = r.data.duracion_s;
      if (d !== undefined && (d < 10 || d > 15)) return { ok: false, error: `el video dura ${d} s: tiene que durar de 10 a 15 segundos` };
      // D166: el cierre no es una escena; va en "cierre" y lo arma el editor con el logo oficial.
      if (r.data.escenas.some((e) => typeof (e as { visual?: unknown }).visual === 'string' && pideCierreOLogo((e as { visual: string }).visual))) {
        return { ok: false, error: 'una escena es el cierre con el logo: el cierre no es una escena, va en "cierre" y lo arma el editor' };
      }
      return { ok: true, valor: r.data };
    }
    case 'productor_audio': {
      const r = objeto.safeParse(crudo);
      if (!r.success) return { ok: false, error: errorZod(r.error) };
      // Lyria solo acepta inglés (D163): si la música viene en otro idioma, se pide la corrección.
      const musica = (r.data as Record<string, unknown>).musica;
      const prompt = typeof musica === 'string' ? musica : (musica as { prompt?: unknown } | undefined)?.prompt;
      if (typeof prompt === 'string' && prompt.trim() && !pareceIngles(prompt)) {
        return { ok: false, error: 'el prompt de la música tiene que estar en inglés: el generador de música (Lyria) solo acepta inglés' };
      }
      return { ok: true, valor: r.data };
    }
    default: {
      const r = objeto.safeParse(crudo);
      return r.success ? { ok: true, valor: r.data } : { ok: false, error: errorZod(r.error) };
    }
  }
}

// ---------- Qué se le pide a cada uno ----------

/** La ficha que ven los especialistas y el Director, sin el encargo (va aparte). */
function fichaVisible(f: Ficha) {
  const { encargo: _encargo, ...resto } = f;
  return resto;
}

function queHacer(agente: Especialista, f: Ficha): string {
  switch (agente) {
    case 'copywriter': {
      const extra = f.redes_extra.length
        ? ` También el texto adaptado para ${f.redes_extra.map((r) => `${r.red} (${r.formato})`).join(', ')}, en "redes_extra": [{"red", "texto"}].`
        : '';
      const largo = f.combinacion === 'solo_video' ? ' Es un video: el texto es un caption de una sola línea.' : '';
      return `Escribe el texto y los hashtags de la pieza para ${f.red} (${f.formato}).${largo}${extra}`;
    }
    case 'director_arte':
      if (f.combinacion === 'texto_carrusel') return 'Escribe de 3 a 10 prompts de imagen, uno por imagen del carrusel.';
      if (f.combinacion === 'texto_imagen') return 'Escribe el prompt de la imagen (uno).';
      return 'Escribe un prompt por cada escena del guion, con su movimiento de cámara.';
    case 'productor_video':
      return 'Escribe el guion del video: de 10 a 15 segundos, con sus escenas, la locución y la música.';
    case 'productor_audio':
      return 'Prepara las voces y la música del guion. El prompt de la música va en inglés: el generador solo lo entiende así.';
    case 'editor_video':
      return 'Prepara el montaje: subtítulos, cierre con el logo y el texto del cierre. La lista de cortes la arma el worker.';
  }
}

export interface ContextoPlan {
  semana: string;
  total: number;
  agentes: Map<string, ConfigAgente>;
}

function tarea(ctx: ContextoPlan, n: number, agente: Especialista, f: Ficha, partes: Partes, extra?: string): string {
  const previas = Object.entries(partes)
    .filter(([, v]) => v)
    .map(([k, v]) => `- ${k}: ${JSON.stringify(v)}`);
  return [
    `Pieza ${n} de ${ctx.total} del plan de la semana ${ctx.semana}.`,
    `Ficha: ${JSON.stringify(fichaVisible(f))}`,
    `Encargo del Director: ${f.encargo.trim() || f.idea}`,
    ...(previas.length ? ['Lo que ya está hecho para esta pieza:', ...previas] : []),
    `Tu parte: ${queHacer(agente, f)}`,
    ...(extra ? [extra] : []),
    'Responde solo el JSON de tu «Respuesta».',
  ].join('\n');
}

/** El agente con su límite de tokens, nunca más que el tope de las etapas 2 y 3. */
export const conTope = (a: ConfigAgente): ConfigAgente => ({ ...a, maxTokensSalida: Math.min(a.maxTokensSalida, TOPE_TOKENS_PIEZA) });

class FalloPieza extends Error {}

/** Le pide su parte a un especialista; si no valida, una corrección. Lanza FalloPieza si no la logra. */
async function pedirParte(
  deps: Dependencias,
  ejecucionId: string,
  ctx: ContextoPlan,
  n: number,
  agente: Especialista,
  f: Ficha,
  partes: Partes,
  extra?: string,
): Promise<Record<string, unknown>> {
  const config = ctx.agentes.get(agente);
  if (!config) throw new FalloPieza(`el agente ${agente} no está activo`);
  const mensajes: Mensaje[] = [{ rol: 'user', contenido: tarea(ctx, n, agente, f, partes, extra) }];
  let error = '';
  for (let intento = 1; intento <= 2; intento++) {
    let texto: string;
    try {
      texto = await llamarAgente(deps, ejecucionId, conTope(config), mensajes);
    } catch (e) {
      throw new FalloPieza(`${agente} no respondió: ${(e as Error).message}`);
    }
    let r: ReturnType<typeof validarParte>;
    try {
      r = validarParte(agente, extraerJson(texto), f);
    } catch (e) {
      r = { ok: false, error: `no es un JSON válido (${(e as Error).message})` };
    }
    if (r.ok) return r.valor;
    error = r.error;
    mensajes.push({ rol: 'assistant', contenido: texto }, { rol: 'user', contenido: `Tu respuesta no cumple: ${error}. Corrígela y responde solo el JSON.` });
  }
  throw new FalloPieza(`${agente} entregó dos veces algo que no cumple: ${error}`);
}

/** Junta la ficha con las partes en una pieza completa (la forma de siempre, HU-07). */
export function armar(f: Ficha, partes: Partes, alerta: string | null): Pieza {
  const copy = partes.copy!;
  const redes_extra = f.redes_extra.map((r) => {
    const texto = copy.redes_extra.find((x) => x.red === r.red)?.texto?.trim();
    return texto ? { ...r, texto } : { ...r };
  });
  return esquemaPieza.parse({
    ...fichaVisible(f),
    redes_extra,
    texto: copy.texto,
    hashtags: copy.hashtags,
    arte: partes.arte ?? {},
    guion: partes.guion ?? {},
    audio: partes.audio ?? {},
    montaje: partes.montaje ?? {},
    publicacion: 'auto',
    alerta,
  });
}

// ---------- Etapa 3: la revisión del Director ----------

export type Revision = { ok: true } | { ok: false; cambios: { agente: Especialista; instruccion: string }[]; alerta: string | null };

/** Valida la revisión del Director: {"ok": true} o {"cambios": [...], "alerta"} con los agentes de la pieza. */
export function validarRevision(json: unknown, agentes: Especialista[]): { ok: true; valor: Revision } | { ok: false; error: string } {
  const j = json as any;
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, error: 'la revisión tiene que ser un objeto JSON' };
  const cambios = Array.isArray(j.cambios) ? j.cambios : [];
  if (j.ok === true && !cambios.length) return { ok: true, valor: { ok: true } };
  const esquema = z.object({
    cambios: z
      .array(
        z.object({
          agente: z.enum(agentes as [Especialista, ...Especialista[]], { message: `agente tiene que ser uno de: ${agentes.join(', ')}` }),
          instruccion: z.string().trim().min(1),
        }),
      )
      .min(1, 'sin cambios, responde {"ok": true}'),
    alerta: z.string().nullable().optional(),
  });
  const r = esquema.safeParse(j);
  if (!r.success) return { ok: false, error: errorZod(r.error) };
  return { ok: true, valor: { ok: false, cambios: r.data.cambios, alerta: r.data.alerta?.trim() || null } };
}

async function revisar(
  deps: Dependencias,
  ejecucionId: string,
  ctx: ContextoPlan,
  n: number,
  pieza: Pieza,
  encargo: string,
  agentes: Especialista[],
  ronda: 1 | 2,
): Promise<Revision | { error: string }> {
  const director = ctx.agentes.get('director');
  if (!director) return { error: 'el Director no está activo' };
  const mensajes: Mensaje[] = [
    {
      rol: 'user',
      contenido: [
        `Revisión de la pieza ${n} de ${ctx.total} (semana ${ctx.semana})${ronda === 2 ? ', después de tus cambios' : ''}.`,
        'Revísala con tu lista de «Revisión de cada pieza».',
        `Tu encargo: ${encargo || pieza.idea}`,
        `Pieza: ${JSON.stringify({ ...pieza, alerta: undefined, publicacion: undefined })}`,
        ronda === 1
          ? `Responde solo {"ok": true} o {"cambios": [{"agente": "<${agentes.join('|')}>", "instruccion": "..."}], "alerta": "qué revisar si no se arregla"}.`
          : 'Ya no hay otra ronda: responde {"ok": true} si cumple, o {"cambios": [...], "alerta": "qué tiene que revisar el dueño"}.',
      ].join('\n'),
    },
  ];
  let error = '';
  for (let intento = 1; intento <= 2; intento++) {
    let texto: string;
    try {
      texto = await llamarAgente(deps, ejecucionId, conTope(director), mensajes);
    } catch (e) {
      return { error: (e as Error).message };
    }
    let r: ReturnType<typeof validarRevision>;
    try {
      r = validarRevision(extraerJson(texto), agentes);
    } catch (e) {
      r = { ok: false, error: `no es un JSON válido (${(e as Error).message})` };
    }
    if (r.ok) return r.valor;
    error = r.error;
    mensajes.push({ rol: 'assistant', contenido: texto }, { rol: 'user', contenido: `Tu revisión no cumple el formato: ${error}. Responde solo el JSON.` });
  }
  return { error };
}

export type PiezaArmada = { ok: true; pieza: Pieza } | { ok: false; fallos: string[] };

/**
 * Etapas 2 y 3 de una pieza: sus especialistas en orden, la revisión del Director y, si pide
 * cambios, una ronda más con su segunda revisión. Un especialista que no entrega descarta la pieza.
 */
export async function armarPieza(deps: Dependencias, ejecucionId: string, ctx: ContextoPlan, n: number, f: Ficha): Promise<PiezaArmada> {
  const agentes = especialistasDe(f);
  const partes: Partes = {};
  try {
    for (const agente of agentes) {
      partes[PARTE[agente]] = (await pedirParte(deps, ejecucionId, ctx, n, agente, f, partes)) as any;
    }
    let pieza = armar(f, partes, null);
    const fallos = fallosDePieza(pieza);
    if (fallos.length) return { ok: false, fallos };

    const primera = await revisar(deps, ejecucionId, ctx, n, pieza, f.encargo, agentes, 1);
    if ('error' in primera) return { ok: true, pieza: { ...pieza, alerta: `El Director no pudo revisarla: ${primera.error}`.slice(0, 300) } };
    if (primera.ok) return { ok: true, pieza };

    // Una sola ronda de cambios: cada especialista nombrado rehace su parte con la instrucción.
    const noAplicados: string[] = [];
    for (const agente of agentes.filter((a) => primera.cambios.some((c) => c.agente === a))) {
      const instrucciones = primera.cambios.filter((c) => c.agente === agente).map((c) => c.instruccion);
      const anterior = partes[PARTE[agente]];
      const extra = [
        `El Director revisó la pieza y pide este cambio: ${instrucciones.join(' ')}`,
        `Tu entrega anterior: ${JSON.stringify(anterior)}`,
      ].join('\n');
      const { [PARTE[agente]]: _fuera, ...otras } = partes;
      try {
        partes[PARTE[agente]] = (await pedirParte(deps, ejecucionId, ctx, n, agente, f, otras, extra)) as any;
      } catch (e) {
        noAplicados.push((e as Error).message);
      }
    }
    pieza = armar(f, partes, null);
    const quedan = fallosDePieza(pieza);
    if (quedan.length) return { ok: false, fallos: quedan };

    const segunda = await revisar(deps, ejecucionId, ctx, n, pieza, f.encargo, agentes, 2);
    let alerta: string | null = null;
    if ('error' in segunda) alerta = `El Director no pudo revisar los cambios: ${segunda.error}`;
    else if (!segunda.ok) alerta = segunda.alerta ?? primera.alerta ?? `El Director pidió más cambios: ${segunda.cambios.map((c) => c.instruccion).join(' ')}`;
    if (!alerta && noAplicados.length) alerta = `Un cambio del Director no se aplicó: ${noAplicados.join(' ')}`;
    return { ok: true, pieza: { ...pieza, alerta: alerta ? alerta.slice(0, 300) : null } };
  } catch (e) {
    if (e instanceof FalloPieza) return { ok: false, fallos: [e.message] };
    throw e;
  }
}
