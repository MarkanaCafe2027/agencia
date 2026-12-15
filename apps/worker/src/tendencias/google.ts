// Google Trends: búsquedas en tendencia del Perú desde el feed RSS público (geo=PE). Hasta 20 temas.
// Si Google aprueba el acceso a su API oficial (en alfa), se cambia solo este archivo.

import { leerRss } from './rss.js';
import { ErrorFuente, recortar, type Candidata, type EntornoFuentes } from './tipos.js';

export const URL_GOOGLE_TRENDS = 'https://trends.google.com/trending/rss?geo=PE';
export const MAX_GOOGLE = 20;

export async function leerGoogleTrends(e: EntornoFuentes): Promise<Candidata[]> {
  const url = e.env.TENDENCIAS_GOOGLE_RSS || URL_GOOGLE_TRENDS;
  const r = await e.fetch(url, { headers: { accept: 'application/rss+xml, application/xml' } });
  if (!r.ok) throw new ErrorFuente(`Google Trends respondió ${r.status}.`);
  const items = leerRss(await r.text(), ['ht:approx_traffic', 'ht:news_item_title', 'ht:news_item_url']);
  return items.slice(0, MAX_GOOGLE).map((i) => {
    const trafico = i.campos['ht:approx_traffic'][0];
    const titular = i.campos['ht:news_item_title'][0];
    const detalle = [trafico ? `${trafico} búsquedas` : '', titular ?? ''].filter(Boolean).join(' · ');
    return {
      fuente: 'google_trends',
      tema: recortar(i.titulo, 200),
      detalle: detalle ? recortar(detalle, 500) : null,
      enlace: i.campos['ht:news_item_url'][0] || `https://trends.google.com/trending?geo=PE`,
    };
  });
}
