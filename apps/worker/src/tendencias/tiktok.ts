// TikTok: hashtags en tendencia del Perú del Creative Center, con el actor de Apify
// data_xplorer/tiktok-trends (TikTok no tiene API pública para esto). Hasta 50 hashtags.
// Se llama a la API REST de Apify con fetch: es lo mismo que hace apify-client, sin otra
// dependencia (D145). El token va en la cabecera, nunca en la URL.

import { ErrorFuente, recortar, type Candidata, type EntornoFuentes } from './tipos.js';

export const ACTOR_TIKTOK = 'data_xplorer~tiktok-trends';
export const MAX_TIKTOK = 50;
export const ENTRADA_TIKTOK = { trendType: 'hashtags', countryCode: 'PE', hashtagPeriod: '7', maxItems: MAX_TIKTOK } as const;

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);

/** El actor puede nombrar los campos de varias formas; se toma la primera que venga. */
export function candidataTiktok(item: Record<string, unknown>): Candidata | null {
  const nombre = texto(item.hashtag_name) ?? texto(item.hashtagName) ?? texto(item.hashtag) ?? texto(item.name) ?? texto(item.title);
  if (!nombre) return null;
  const tema = nombre.startsWith('#') ? nombre : `#${nombre}`;
  const vistas = texto(item.video_views) ?? texto(item.videoViews) ?? texto(item.views);
  const publicaciones = texto(item.publish_cnt) ?? texto(item.posts) ?? texto(item.publishCount);
  const puesto = texto(item.rank);
  const detalle = [puesto ? `puesto ${puesto}` : '', publicaciones ? `${publicaciones} publicaciones` : '', vistas ? `${vistas} vistas` : '']
    .filter(Boolean)
    .join(' · ');
  const enlace = texto(item.url) ?? texto(item.link);
  return {
    fuente: 'tiktok',
    tema: recortar(tema, 200),
    detalle: detalle || null,
    enlace: enlace && /^https?:\/\//.test(enlace) ? enlace : `https://ads.tiktok.com/business/creativecenter/hashtag/${encodeURIComponent(tema.slice(1))}/pc/es?countryCode=PE&period=7`,
  };
}

async function unaCorrida(e: EntornoFuentes, token: string): Promise<Candidata[]> {
  const url = `https://api.apify.com/v2/acts/${ACTOR_TIKTOK}/run-sync-get-dataset-items?timeout=240`;
  const r = await e.fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(ENTRADA_TIKTOK),
  });
  if (!r.ok) throw new ErrorFuente(`Apify respondió ${r.status}.`);
  const datos = (await r.json()) as unknown;
  if (!Array.isArray(datos)) throw new ErrorFuente('Apify no devolvió una lista.');
  const vistos = new Set<string>();
  return datos
    .map((d) => (d && typeof d === 'object' ? candidataTiktok(d as Record<string, unknown>) : null))
    .filter((c): c is Candidata => !!c && !vistos.has(c.tema.toLowerCase()) && !!vistos.add(c.tema.toLowerCase()))
    .slice(0, MAX_TIKTOK);
}

/** Si una corrida falla o trae 0 filas, se reintenta una vez (9.2); si vuelve a fallar, se lanza el error. */
export async function leerTiktok(e: EntornoFuentes): Promise<Candidata[]> {
  const token = e.env.APIFY_TOKEN;
  if (!token) throw new ErrorFuente('SIN_CLAVE');
  let ultimo = 'Apify no devolvió hashtags.';
  for (let intento = 1; intento <= 2; intento++) {
    try {
      const filas = await unaCorrida(e, token);
      if (filas.length) return filas;
      ultimo = 'Apify no devolvió hashtags.';
    } catch (err) {
      ultimo = (err as Error).message;
    }
    if (intento === 1 && e.esperaMs) await new Promise((r) => setTimeout(r, e.esperaMs));
  }
  throw new ErrorFuente(`${ultimo} (2 intentos)`);
}
