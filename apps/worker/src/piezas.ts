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

/** Valida el plan y que cada pieza caiga entre hoy y los 7 días siguientes (hora de Lima). */
export function validarPlan(json: unknown, hoy: string): ResultadoValidacion {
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
  return { ok: true, plan: r.data };
}

export function fallosDeEstilo(p: Pick<Pieza, 'texto' | 'hashtags'>, reglas: ReglasEstilo): string[] {
  return revisarTexto(p.texto, p.hashtags, reglas).map((f) => f.mensaje);
}

export const esquemaCopy = z.object({ texto: z.string().min(1).max(2200), hashtags: z.array(z.string()).default([]) });
