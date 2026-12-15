// Noticias: titulares de RPP, Andina y El Comercio por RSS, de las últimas 48 horas. Hasta 30.
// Las direcciones se pueden cambiar con TENDENCIAS_NOTICIAS_RSS (nombre|url separados por comas)
// si un diario mueve su feed (D145). Un diario que falla no tumba a los otros.

import { leerRss } from './rss.js';
import { ErrorFuente, recortar, type Candidata, type EntornoFuentes } from './tipos.js';

export const FEEDS_NOTICIAS: { nombre: string; url: string }[] = [
  { nombre: 'RPP', url: 'https://rpp.pe/rss' },
  { nombre: 'Andina', url: 'https://andina.pe/agencia/rss/0.xml' },
  { nombre: 'El Comercio', url: 'https://elcomercio.pe/arc/outboundfeeds/rss/?outputType=xml' },
];
export const MAX_NOTICIAS = 30;
export const HORAS_NOTICIAS = 48;

export function feedsDesdeEntorno(valor: string | undefined) {
  if (!valor?.trim()) return FEEDS_NOTICIAS;
  return valor.split(',').flatMap((par) => {
    const [nombre, url] = par.split('|').map((s) => s.trim());
    return nombre && url && /^https?:\/\//.test(url) ? [{ nombre, url }] : [];
  });
}

export async function leerNoticias(e: EntornoFuentes): Promise<Candidata[]> {
  const desde = e.ahora().getTime() - HORAS_NOTICIAS * 3600_000;
  const feeds = feedsDesdeEntorno(e.env.TENDENCIAS_NOTICIAS_RSS);
  const porDiario = Math.ceil(MAX_NOTICIAS / feeds.length);
  const errores: string[] = [];
  const listas = await Promise.all(
    feeds.map(async (f) => {
      try {
        const r = await e.fetch(f.url, { headers: { accept: 'application/rss+xml, application/xml' } });
        if (!r.ok) throw new Error(`respondió ${r.status}`);
        return leerRss(await r.text())
          .filter((i) => !i.fecha || i.fecha.getTime() >= desde)
          .slice(0, porDiario)
          .map((i): Candidata => ({ fuente: 'noticias', tema: recortar(i.titulo, 200), detalle: f.nombre, enlace: i.enlace }));
      } catch (err) {
        errores.push(`${f.nombre}: ${(err as Error).message}`);
        return [];
      }
    }),
  );
  const todas = listas.flat().slice(0, MAX_NOTICIAS);
  if (!todas.length && errores.length) throw new ErrorFuente(errores.join('; '));
  return todas;
}
