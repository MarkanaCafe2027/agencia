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

type PiezaDeSemana = Pick<Pieza, 'fecha' | 'combinacion'> & { contexto?: Pieza['contexto'] };

/**
 * Lo que se revisa del plan entero: que cada pieza caiga entre hoy y los 7 días siguientes (hora de
 * Lima), que mezcle al menos `minimoCombinaciones` combinaciones (HU-07 CA2) y que cada fecha de
 * relevancia 5 de la semana tenga una pieza con esa fecha en su contexto (HU-17 CA3). null si cumple.
 */
function revisarSemana(
  piezas: PiezaDeSemana[],
  hoy: string,
  { minimoCombinaciones = MIN_COMBINACIONES, fechas = [] }: { minimoCombinaciones?: number; fechas?: FechaObligatoria[] },
): string | null {
  const hasta = sumarDias(hoy, 7);
  const fuera = piezas.map((p, i) => ({ p, i })).filter(({ p }) => p.fecha < hoy || p.fecha > hasta);
  if (fuera.length) {
    return fuera.map(({ p, i }) => `piezas.${i}.fecha: ${p.fecha} está fuera de ${hoy} a ${hasta}`).join('; ');
  }
  const distintas = new Set(piezas.map((p) => p.combinacion));
  if (distintas.size < minimoCombinaciones) {
    return `el plan usa ${distintas.size} combinación(es) (${[...distintas].join(', ')}); mezcla al menos ${minimoCombinaciones} distintas`;
  }
  const faltan = fechas.filter(
    (f) =>
      !piezas.some((p) => p.contexto?.tipo === 'fecha' && comparable(p.contexto.referencia).includes(comparable(f.nombre))),
  );
  if (faltan.length) {
    return `faltan piezas para estas fechas de relevancia 5: ${faltan
      .map((f) => `${f.nombre} (${f.fecha})`)
      .join(', ')}. Cada una necesita al menos una pieza con contexto {"tipo": "fecha", "referencia": "<nombre de la fecha>"}`;
  }
  return null;
}

const errorZod = (e: z.ZodError) => e.issues.map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`).join('; ');

/** Valida un plan completo (modo rehacer y pruebas): forma, fechas, combinaciones y fechas de relevancia 5. */
export function validarPlan(
  json: unknown,
  hoy: string,
  opciones: { minimoCombinaciones?: number; fechas?: FechaObligatoria[] } = {},
): ResultadoValidacion {
  const r = esquemaPlan.safeParse(json);
  if (!r.success) return { ok: false, error: errorZod(r.error) };
  const error = revisarSemana(r.data.piezas, hoy, opciones);
  return error ? { ok: false, error } : { ok: true, plan: r.data };
}

// ---------- J1 (D161): el esqueleto del plan ----------

/**
 * Una pieza del esqueleto: lo que decide el Director (qué, dónde, cuándo y por qué), sin texto,
 * arte, guion, audio ni montaje. `encargo` son una o dos frases para los especialistas.
 */
export const esquemaFicha = esquemaPieza
  .pick({
    fecha: true, hora: true, combinacion: true, red: true, formato: true, motivo: true, contexto: true,
    objetivo: true, idea: true, modo_fuente: true, referencias: true,
  })
  .extend({
    redes_extra: z.array(z.object({ red: z.enum(REDES), formato: z.string() })).default([]),
    encargo: z.string().max(600, 'el encargo va en una o dos frases').default(''),
  });

export const esquemaEsqueleto = z.object({
  semana: z.string(),
  resumen: z.string(),
  piezas: z.array(esquemaFicha).min(5, 'el plan necesita al menos 5 piezas').max(10, 'el plan admite como máximo 10 piezas'),
});

export type Ficha = z.infer<typeof esquemaFicha>;
export type Esqueleto = z.infer<typeof esquemaEsqueleto>;

export const COMBINACIONES_CON_VIDEO: readonly Ficha['combinacion'][] = ['texto_video', 'solo_video'];

/**
 * Valida el esqueleto del Director: de 5 a 10 piezas, las mismas reglas de semana que el plan y,
 * con el video apagado (HU-29 CA3), ninguna pieza de video.
 */
export function validarEsqueleto(
  json: unknown,
  hoy: string,
  { video = true, ...opciones }: { minimoCombinaciones?: number; fechas?: FechaObligatoria[]; video?: boolean } = {},
): { ok: true; esqueleto: Esqueleto } | { ok: false; error: string } {
  // Si el Director entrega un plan completo (con texto, arte...), los campos de más se ignoran.
  const r = esquemaEsqueleto.safeParse(json);
  if (!r.success) return { ok: false, error: errorZod(r.error) };
  const error = revisarSemana(r.data.piezas, hoy, opciones);
  if (error) return { ok: false, error };
  if (!video) {
    const conVideo = r.data.piezas.map((p, i) => ({ p, i })).filter(({ p }) => COMBINACIONES_CON_VIDEO.includes(p.combinacion));
    if (conVideo.length) {
      return {
        ok: false,
        error: `el video está apagado en Ajustes › Medios: ${conVideo
          .map(({ p, i }) => `piezas.${i} (${p.combinacion})`)
          .join(', ')} no puede ir; usa texto_imagen, texto_carrusel o solo_texto`,
      };
    }
  }
  return { ok: true, esqueleto: r.data };
}

/** Lo que le falta a una ficha antes de pasar a los especialistas: motivo, contexto y la foto tal cual. */
export function fallosDeFicha(f: Ficha): string[] {
  const fallos: string[] = [];
  const motivo = f.motivo.trim();
  if (motivo.length < MIN_MOTIVO) {
    fallos.push(`El motivo tiene ${motivo.length} caracteres: necesita ${MIN_MOTIVO} o más y decir por qué ese formato y esa red.`);
  }
  if (!f.contexto) fallos.push('Falta el contexto: una fecha, una tendencia o un distrito que motive la pieza.');
  if (f.modo_fuente === 'foto_tal_cual' && !f.referencias.length) fallos.push('Usa una foto tal cual, pero no dice cuál (referencias vacío).');
  return fallos;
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
