// F4 (HU-18, D145): los lectores de cada fuente con respuestas grabadas, sin salir a internet.

import { describe, expect, it } from 'vitest';
import { leerClima, resumenDia } from '../../src/tendencias/clima.js';
import { leerGoogleTrends } from '../../src/tendencias/google.js';
import { lunesDe, leerPuntajes, semanaDeTendencias, SIN_PUNTAJE } from '../../src/tendencias/index.js';
import { feedsDesdeEntorno, leerNoticias } from '../../src/tendencias/noticias.js';
import { decodificar, leerRss } from '../../src/tendencias/rss.js';
import { ENTRADA_TIKTOK, candidataTiktok, leerTiktok } from '../../src/tendencias/tiktok.js';
import type { EntornoFuentes } from '../../src/tendencias/tipos.js';
import { RSS_GOOGLE } from '../tendencias-fuentes.ts';

const AHORA = new Date('2026-12-14T01:00:00Z'); // domingo 13, 8 p.m. en Lima

type Respuesta = { status?: number; cuerpo: string | unknown } | Error;
function entorno(rutas: (url: string, init?: RequestInit) => Respuesta, env: Record<string, string> = {}) {
  const pedidos: { url: string; init?: RequestInit }[] = [];
  const e: EntornoFuentes = {
    env,
    ahora: () => AHORA,
    esperaMs: 0,
    fetch: (async (url: string | URL, init?: RequestInit) => {
      pedidos.push({ url: String(url), init });
      const r = rutas(String(url), init);
      if (r instanceof Error) throw r;
      const cuerpo = typeof r.cuerpo === 'string' ? r.cuerpo : JSON.stringify(r.cuerpo);
      return new Response(cuerpo, { status: r.status ?? 200 });
    }) as typeof fetch,
  };
  return { e, pedidos };
}



const rssDiario = (titulos: [string, string][]) =>
  `<rss><channel>${titulos.map(([t, f]) => `<item><title>${t}</title><link>https://diario.pe/${encodeURIComponent(t)}</link><pubDate>${f}</pubDate></item>`).join('')}</channel></rss>`;

describe('RSS', () => {
  it('lee título, enlace, fecha y etiquetas con prefijo; decodifica CDATA y entidades', () => {
    const items = leerRss(RSS_GOOGLE, ['ht:approx_traffic', 'ht:news_item_title']);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ titulo: 'Teletón 2026', campos: { 'ht:approx_traffic': ['50K+'], 'ht:news_item_title': ['La Teletón supera su meta & celebra'] } });
    expect(decodificar('Caf&#233; &quot;al&quot; <b>momento</b>')).toBe('Café "al" momento');
  });
});

describe('fuentes', () => {
  it('Google Trends: hasta 20 temas con su tráfico y el titular', async () => {
    const { e, pedidos } = entorno(() => ({ cuerpo: RSS_GOOGLE }));
    const r = await leerGoogleTrends(e);
    expect(pedidos[0].url).toBe('https://trends.google.com/trending/rss?geo=PE');
    expect(r[0]).toEqual({ fuente: 'google_trends', tema: 'Teletón 2026', detalle: '50K+ búsquedas · La Teletón supera su meta & celebra', enlace: 'https://rpp.pe/teleton' });
    expect(r[1].enlace).toContain('trends.google.com');
    await expect(leerGoogleTrends(entorno(() => ({ status: 503, cuerpo: '' })).e)).rejects.toThrow('Google Trends respondió 503');
  });

  it('TikTok: llama al actor con la entrada del plan y el token en la cabecera; reintenta una vez', async () => {
    let n = 0;
    const { e, pedidos } = entorno(
      () => (++n === 1 ? { status: 500, cuerpo: '' } : { cuerpo: [{ hashtag_name: 'navidadperu', rank: 1, video_views: 120000 }, { name: '#NavidadPeru' }, { otro: 1 }] }),
      { APIFY_TOKEN: 'secreto-apify' },
    );
    const r = await leerTiktok(e);
    expect(pedidos).toHaveLength(2);
    expect(pedidos[0].url).toBe('https://api.apify.com/v2/acts/data_xplorer~tiktok-trends/run-sync-get-dataset-items?timeout=240');
    expect(pedidos[0].url).not.toContain('secreto-apify');
    expect((pedidos[0].init!.headers as Record<string, string>).authorization).toBe('Bearer secreto-apify');
    expect(JSON.parse(String(pedidos[0].init!.body))).toEqual(ENTRADA_TIKTOK);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ fuente: 'tiktok', tema: '#navidadperu', detalle: 'puesto 1 · 120000 vistas' });
    // CA2: dos fallos (o 0 filas) → error.
    await expect(leerTiktok(entorno(() => ({ cuerpo: [] }), { APIFY_TOKEN: 'secreto-apify' }).e)).rejects.toThrow('2 intentos');
    await expect(leerTiktok(entorno(() => ({ cuerpo: [] })).e)).rejects.toThrow('SIN_CLAVE');
    expect(candidataTiktok({ title: 'x', url: 'javascript:alert(1)' })!.enlace).toContain('ads.tiktok.com');
  });

  it('Noticias: solo de las últimas 48 horas; un diario que falla no tumba a los otros', async () => {
    const { e } = entorno((url) =>
      url.includes('rpp')
        ? new Error('sin red')
        : { cuerpo: rssDiario([['Feriado largo por Navidad', 'Sat, 12 Dec 2026 15:00:00 GMT'], ['Noticia vieja', 'Mon, 07 Dec 2026 15:00:00 GMT']]) },
    );
    const r = await leerNoticias(e);
    expect(r.map((x) => x.tema)).toEqual(['Feriado largo por Navidad', 'Feriado largo por Navidad']);
    expect(r.map((x) => x.detalle)).toEqual(['Andina', 'El Comercio']);
    await expect(leerNoticias(entorno(() => ({ status: 404, cuerpo: '' })).e)).rejects.toThrow('RPP: respondió 404');
    expect(feedsDesdeEntorno('Infobae|https://infobae.com/peru/rss, malo|ftp://x')).toEqual([{ nombre: 'Infobae', url: 'https://infobae.com/peru/rss' }]);
  });

  it('Clima: una fila por distrito con el resumen de 7 días; sin clave se omite', async () => {
    const dias = [14, 15].map((d, i) => ({
      displayDate: { year: 2026, month: 12, day: d },
      maxTemperature: { degrees: 24.4 + i }, minTemperature: { degrees: 18.6 },
      daytimeForecast: { weatherCondition: { description: { text: 'Soleado' } }, precipitation: { probability: { percent: i ? 40 : 0 } } },
    }));
    const { e, pedidos } = entorno(() => ({ cuerpo: { forecastDays: dias } }), { CLIMA_API_KEY: 'k' });
    const r = await leerClima(e, [{ nombre: 'Miraflores', latitud: -12.121, longitud: -77.03 }]);
    expect(pedidos[0].url).toContain('location.latitude=-12.121');
    expect(pedidos[0].url).not.toContain('key=');
    expect(r).toEqual([{ fuente: 'clima', tema: 'Clima en Miraflores esta semana: hasta 25 °C', detalle: 'lun 14: 19-24 °C, soleado · mar 15: 19-25 °C, soleado, lluvia 40 %', enlace: null }]);
    expect(resumenDia({})).toBeNull();
    await expect(leerClima(entorno(() => ({ cuerpo: {} })).e, [])).rejects.toThrow('SIN_CLAVE');
  });
});

describe('semana y puntajes', () => {
  it('el domingo en la noche ya es la semana siguiente; de lunes a sábado, la de esa semana', () => {
    expect(lunesDe('2026-12-16')).toBe('2026-12-14');
    expect(lunesDe('2026-12-13')).toBe('2026-12-07');
    expect(semanaDeTendencias('2026-12-13')).toBe('2026-12-14');
    expect(semanaDeTendencias('2026-12-14')).toBe('2026-12-14');
    expect(semanaDeTendencias('2026-12-19')).toBe('2026-12-14');
  });

  it('empareja por número o por fuente y tema; lo que falta queda sin puntuar', () => {
    const c = [
      { fuente: 'google_trends' as const, tema: 'Teletón 2026', detalle: null, enlace: null },
      { fuente: 'tiktok' as const, tema: '#navidadperu', detalle: null, enlace: null },
      { fuente: 'noticias' as const, tema: 'Otra', detalle: null, enlace: null },
    ];
    const r = leerPuntajes(
      JSON.stringify({ tendencias: [{ n: 1, relevancia: 4, usar: true, motivo: 'Une a las familias.' }, { fuente: 'tiktok', tema: '#NavidadPeru', relevancia: 2, usar: false, motivo: '' }] }),
      c,
    );
    expect(r).toEqual([{ relevancia: 4, usar: true, motivo: 'Une a las familias.' }, { relevancia: 2, usar: false, motivo: 'Sin motivo.' }, SIN_PUNTAJE]);
    expect(() => leerPuntajes('no es json', c)).toThrow();
  });
});
