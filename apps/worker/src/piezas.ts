// Valida con Zod la respuesta del Director y guarda las piezas en borrador.

import { z } from 'zod';
import { revisarTexto, type ReglasEstilo } from '@agencia/estilo';
import { sumarDias } from './config.js';

export const REDES = ['instagram', 'facebook', 'tiktok', 'whatsapp', 'google_business', 'linkedin'] as const;

const objeto = z.record(z.string(), z.unknown());

export const esquemaPieza = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'fecha debe ser AAAA-MM-DD'),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'hora debe ser HH:MM'),
  combinacion: z.enum(['texto_imagen', 'texto_carrusel', 'texto_video', 'solo_video', 'solo_texto']),
  red: z.enum(REDES),
  formato: z.enum(['reel', 'carrusel', 'imagen', 'historia', 'estado', 'video', 'post']),
  redes_extra: z
    .array(z.object({ red: z.enum(REDES), formato: z.string(), texto: z.string().optional() }))
    .default([]),
  motivo: z.string().min(1),
  contexto: z
    .object({
      tipo: z.enum(['fecha', 'tendencia', 'distrito']),
      referencia: z.string(),
      distritos: z.array(z.string()).default([]),
    })
    .nullable()
    .optional(),
  objetivo: z.enum(['reservas', 'ventas', 'comunidad', 'informar']),
  idea: z.string().min(1),
  modo_fuente: z.enum(['libro_marca', 'foto_subida', 'foto_tal_cual']),
  referencias: z.array(z.string()).default([]),
  texto: z.string().min(1).max(2200),
  hashtags: z.array(z.string()).default([]),
  arte: objeto.default({}),
  guion: objeto.default({}),
  audio: objeto.default({}),
  montaje: objeto.default({}),
  publicacion: z.enum(['auto', 'paquete']),
  alerta: z.string().nullable().optional(),
});

export const esquemaPlan = z.object({
  semana: z.string(),
  resumen: z.string(),
  piezas: z.array(esquemaPieza).min(5, 'el plan necesita al menos 5 piezas').max(10, 'el plan admite como máximo 10 piezas'),
});

export type Pieza = z.infer<typeof esquemaPieza>;
export type Plan = z.infer<typeof esquemaPlan>;

export type ResultadoValidacion = { ok: true; plan: Plan } | { ok: false; error: string };

/** HU-07 CA2: un plan mezcla al menos 3 combinaciones distintas. */
export const MIN_COMBINACIONES = 3;

/** Una fecha clave de relevancia 5 que cae en la semana del plan (HU-17 CA3). */
export interface FechaObligatoria {
  fecha: string;
  nombre: string;
}

const comparable = (t: string) => t.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '').trim();

/**
 * Valida el plan, que cada pieza caiga entre hoy y los 7 días siguientes (hora de Lima), que
 * mezcle al menos `minimoCombinaciones` combinaciones (HU-07 CA2) y que cada fecha de relevancia 5
 * de la semana tenga una pieza con esa fecha en su contexto (HU-17 CA3).
 */
export function validarPlan(
  json: unknown,
  hoy: string,
  { minimoCombinaciones = MIN_COMBINACIONES, fechas = [] }: { minimoCombinaciones?: number; fechas?: FechaObligatoria[] } = {},
): ResultadoValidacion {
  const r = esquemaPlan.safeParse(json);
  if (!r.success) {
    const error = r.error.issues.map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`).join('; ');
    return { ok: false, error };
  }
  const hasta = sumarDias(hoy, 7);
  const fuera = r.data.piezas
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.fecha < hoy || p.fecha > hasta);
  if (fuera.length) {
    return {
      ok: false,
      error: fuera.map(({ p, i }) => `piezas.${i}.fecha: ${p.fecha} está fuera de ${hoy} a ${hasta}`).join('; '),
    };
  }
  const distintas = new Set(r.data.piezas.map((p) => p.combinacion));
  if (distintas.size < minimoCombinaciones) {
    return {
      ok: false,
      error: `el plan usa ${distintas.size} combinación(es) (${[...distintas].join(', ')}); mezcla al menos ${minimoCombinaciones} distintas`,
    };
  }
  const faltan = fechas.filter(
    (f) =>
      !r.data.piezas.some(
        (p) => p.contexto?.tipo === 'fecha' && comparable(p.contexto.referencia).includes(comparable(f.nombre)),
      ),
  );
  if (faltan.length) {
    return {
      ok: false,
      error: `faltan piezas para estas fechas de relevancia 5: ${faltan
        .map((f) => `${f.nombre} (${f.fecha})`)
        .join(', ')}. Cada una necesita al menos una pieza con contexto {"tipo": "fecha", "referencia": "<nombre de la fecha>"}`,
    };
  }
  return { ok: true, plan: r.data };
}

// ---------- HU-07: cada pieza trae lo que su combinación necesita ----------

export const MIN_MOTIVO = 20;
const FORMATOS_VIDEO = ['reel', 'video', 'historia', 'estado'];

const conTexto = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
function cuantosPrompts(arte: Record<string, unknown>): number {
  return Array.isArray(arte.prompts) ? arte.prompts.filter((x: any) => conTexto(x?.prompt)).length : 0;
}
function cuantasEscenas(arte: Record<string, unknown>, guion: Record<string, unknown>): number {
  const escenas = Array.isArray((guion as any).escenas) ? ((guion as any).escenas as any[]).filter((e) => conTexto(e?.visual)).length : 0;
  return Math.max(cuantosPrompts(arte), escenas);
}

/**
 * Lo que le falta a una pieza para guardarse (HU-07): motivo de 20 caracteres o más, contexto y
 * los archivos que pide su combinación (imagen para texto e imagen; 3 a 10 para carrusel; al
 * menos una escena y formato de video para texto y video o solo video; nada para solo texto).
 * La red activa se revisa aparte, con las cuentas del plan.
 */
export function fallosDePieza(p: Pieza): string[] {
  const fallos: string[] = [];
  const motivo = p.motivo.trim();
  if (motivo.length < MIN_MOTIVO) {
    fallos.push(`El motivo tiene ${motivo.length} caracteres: necesita ${MIN_MOTIVO} o más y decir por qué ese formato y esa red.`);
  }
  if (!p.contexto) fallos.push('Falta el contexto: una fecha, una tendencia o un distrito que motive la pieza.');
  if (p.modo_fuente === 'foto_tal_cual') {
    if (!p.referencias.length) fallos.push('Usa una foto tal cual, pero no dice cuál (referencias vacío).');
    return fallos;
  }
  const prompts = cuantosPrompts(p.arte);
  switch (p.combinacion) {
    case 'texto_imagen':
      if (!prompts) fallos.push('Texto con imagen necesita un prompt de imagen del Director de arte.');
      break;
    case 'texto_carrusel':
      if (prompts < 3 || prompts > 10) fallos.push(`Un carrusel necesita de 3 a 10 imágenes; trae ${prompts}.`);
      break;
    case 'texto_video':
    case 'solo_video':
      if (!cuantasEscenas(p.arte, p.guion)) fallos.push('Un video necesita al menos una escena (prompt del Director de arte o escena del guion).');
      if (!FORMATOS_VIDEO.includes(p.formato)) fallos.push(`Un video va como reel, video, historia o estado, no como ${p.formato}.`);
      break;
    case 'solo_texto':
      break;
  }
  return fallos;
}

export function fallosDeEstilo(p: Pick<Pieza, 'texto' | 'hashtags'>, reglas: ReglasEstilo): string[] {
  return revisarTexto(p.texto, p.hashtags, reglas).map((f) => f.mensaje);
}

export const esquemaCopy = z.object({ texto: z.string().min(1).max(2200), hashtags: z.array(z.string()).default([]) });
