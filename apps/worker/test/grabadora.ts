// Reproduce las respuestas grabadas de test/grabaciones/*.json (E2b): un fetch falso que exige
// los pedidos en el orden grabado y guarda lo que el adaptador mandó, para revisarlo después.

import { readFileSync } from 'node:fs';
import { entornoMedios, type EntornoMedios } from '../src/medios/http.ts';
import type { DatosProveedor } from '../src/medios/tipos.ts';

interface Intercambio {
  metodo: string;
  url: string;
  respuesta: { status: number; json?: unknown; texto?: string; cuerpo?: '<imagen>' | '<video>' | '<audio>'; tipo?: string };
}

export interface Grabacion {
  fuente: string;
  proveedor: DatosProveedor;
  env: Record<string, string>;
  intercambios: Intercambio[];
}

export interface PedidoVisto {
  metodo: string;
  url: string;
  cabeceras: Record<string, string>;
  cuerpo: any;
}

export interface Archivos {
  imagen?: Buffer;
  video?: Buffer;
  /** Voz (E3a): un WAV o un MP3, según el proveedor. */
  audio?: Buffer;
  musica?: Buffer;
}

export function leerGrabacion(nombre: string): Grabacion {
  return JSON.parse(readFileSync(new URL(`./grabaciones/${nombre}.json`, import.meta.url), 'utf8'));
}

function rellenar(valor: unknown, archivos: Archivos): unknown {
  if (valor === '<imagen-base64>') return archivos.imagen!.toString('base64');
  if (valor === '<video-base64>') return archivos.video!.toString('base64');
  if (valor === '<audio-base64>') return archivos.audio!.toString('base64');
  if (valor === '<musica-base64>') return archivos.musica!.toString('base64');
  if (Array.isArray(valor)) return valor.map((v) => rellenar(v, archivos));
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, rellenar(v, archivos)]));
  return valor;
}

export function reproducir(g: Grabacion, archivos: Archivos, cambios: Partial<EntornoMedios> = {}) {
  const pendientes = [...g.intercambios];
  const vistos: PedidoVisto[] = [];
  const esperas: number[] = [];
  const falso = async (entrada: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = String(entrada);
    const metodo = (init.method ?? 'GET').toUpperCase();
    // Como fetch: un nombre repetido con otras mayúsculas se une («a, b»).
    const cabeceras = Object.fromEntries(new Headers((init.headers ?? {}) as Record<string, string>));
    vistos.push({ metodo, url, cabeceras, cuerpo: typeof init.body === 'string' ? JSON.parse(init.body) : undefined });
    const sig = pendientes.shift();
    if (!sig) throw new Error(`pedido no grabado: ${metodo} ${url}`);
    if (sig.metodo !== metodo || sig.url !== url) throw new Error(`se esperaba ${sig.metodo} ${sig.url} y llegó ${metodo} ${url}`);
    const r = sig.respuesta;
    if (r.cuerpo) {
      const bytes = r.cuerpo === '<imagen>' ? archivos.imagen! : r.cuerpo === '<audio>' ? archivos.audio! : archivos.video!;
      return new Response(new Uint8Array(bytes), { status: r.status, headers: { 'content-type': r.tipo ?? 'application/octet-stream', 'content-length': String(bytes.length) } });
    }
    if (r.texto !== undefined) return new Response(r.texto, { status: r.status, headers: { 'content-type': 'text/plain' } });
    return new Response(JSON.stringify(rellenar(r.json, archivos)), { status: r.status, headers: { 'content-type': 'application/json' } });
  };
  const entorno = entornoMedios({
    fetch: falso as typeof fetch,
    env: { ...g.env },
    esperar: async (ms) => {
      esperas.push(ms);
    },
    ...cambios,
  });
  return { entorno, vistos, esperas, pendientes, proveedor: g.proveedor };
}
