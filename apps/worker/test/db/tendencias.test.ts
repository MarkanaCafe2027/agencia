// F4 (HU-18, D145) contra la base local de Markana: la tarea tendencias con las fuentes grabadas
// (sin salir a internet) y el Investigador de mentira. Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PedidoIA } from '../../src/ia.ts';
import { planSemanal } from '../../src/plan-semanal.ts';
import { recogerTendencias } from '../../src/tendencias/index.ts';
import type { EntornoFuentes } from '../../src/tendencias/tipos.ts';
import { IAGrabada, RAIZ, RESPUESTAS_EQUIPO, deps, directorNormal, poolAdmin, poolWorker, prepararBase } from '../ayuda.ts';
import { RSS_GOOGLE } from '../tendencias-fuentes.ts';

const worker = poolWorker();
const admin = poolAdmin();
const filas = async (sql: string, params: unknown[] = []) => (await admin.query(sql, params)).rows;

/** Domingo 13 de diciembre, 8 p.m. en Lima: la corrida semanal. */
const DOMINGO = new Date('2026-12-14T01:00:00Z');
const SEMANA = '2026-12-14';

beforeAll(() => {
  for (const script of ['scripts/reset-db-local.mjs', 'scripts/cargar-skills.mjs']) {
    const r = spawnSync('node', [script, ...(script.includes('skills') ? ['markana'] : [])], { cwd: RAIZ, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`${script}: ${r.stderr}`);
  }
}, 120_000);
beforeEach(async () => {
  await prepararBase(admin);
  await admin.query('truncate tendencias');
  await admin.query('delete from distritos_objetivo');
  await admin.query(`insert into distritos_objetivo (nombre, peso, latitud, longitud) values ('Miraflores', 5, -12.121, -77.03), ('Surco', 4, null, null)`);
});
afterAll(async () => {
  await worker.end();
  await admin.end();
});

const NOTICIAS = `<rss><channel>
<item><title>Debate de candidatos a las elecciones 2026</title><link>https://andina.pe/debate</link><pubDate>Sun, 13 Dec 2026 14:00:00 GMT</pubDate></item>
<item><title>Lima tendrá un verano más caluroso</title><link>https://andina.pe/verano</link><pubDate>Sun, 13 Dec 2026 15:00:00 GMT</pubDate></item>
</channel></rss>`;
const CLIMA = { forecastDays: [{ displayDate: { year: 2026, month: 12, day: 14 }, maxTemperature: { degrees: 26 }, minTemperature: { degrees: 19 } }] };

/** Las fuentes de mentira; `tiktok` decide qué responde Apify. */
function entorno(tiktok: () => Response = () => Response.json([{ hashtag_name: 'navidadperu', rank: 1 }])): { entorno: Partial<EntornoFuentes>; pedidos: string[] } {
  const pedidos: string[] = [];
  return {
    pedidos,
    entorno: {
      env: { APIFY_TOKEN: 'secreto-apify', CLIMA_API_KEY: 'clave-clima', TENDENCIAS_NOTICIAS_RSS: 'Andina|https://andina.pe/rss' },
      esperaMs: 0,
      fetch: (async (url: string | URL) => {
        const u = String(url);
        pedidos.push(u);
        if (u.includes('trends.google.com')) return new Response(RSS_GOOGLE);
        if (u.includes('apify.com')) return tiktok();
        if (u.includes('andina.pe')) return new Response(NOTICIAS);
        if (u.includes('weather.googleapis.com')) return Response.json(CLIMA);
        return new Response('', { status: 404 });
      }) as typeof fetch,
    },
  };
}

/** Investigador que puntúa todo con 4 y marca usar, salvo lo de fútbol (relevancia 2). */
const investigador = (p: PedidoIA) => {
  const lineas = p.mensajes[0].contenido.split('\n').filter((l) => /^\d+\. \[/.test(l));
  return JSON.stringify({
    tendencias: lineas.map((l) => {
      const n = Number(l.slice(0, l.indexOf('.')));
      const futbol = l.includes('Clásico');
      return { n, relevancia: futbol ? 2 : 4, usar: !futbol, motivo: futbol ? 'Rivalidad de clubes.' : 'Le importa a las familias de la zona.' };
    }),
  });
};

const correr = (ia: IAGrabada, e = entorno().entorno, variables: Record<string, string> = {}) =>
  recogerTendencias({ ...deps(worker, ia, variables), ahora: () => DOMINGO }, { entorno: e });

describe('tendencias (HU-18)', () => {
  it('CA1 y CA3: se guardan temas de las 4 fuentes con relevancia y motivo; lo de elecciones queda sin usar por tema vetado', async () => {
    const ia = new IAGrabada({ investigador: [investigador] });
    const { entorno: e, pedidos } = entorno();
    const r = await correr(ia, e);
    expect(r).toMatchObject({ estado: 'ok', semana: SEMANA, guardadas: 6 });
    expect(r.fuentes).toEqual([
      { fuente: 'google_trends', estado: 'ok', filas: 2 },
      { fuente: 'tiktok', estado: 'ok', filas: 1 },
      { fuente: 'noticias', estado: 'ok', filas: 2 },
      { fuente: 'clima', estado: 'ok', filas: 1 },
    ]);
    // Solo Miraflores tiene coordenadas.
    expect(pedidos.filter((u) => u.includes('weather'))).toHaveLength(1);

    const t = await filas(`select fuente, tema, relevancia, usar, motivo, semana::text from tendencias order by fuente, tema`);
    expect(new Set(t.map((x) => x.fuente))).toEqual(new Set(['google_trends', 'tiktok', 'noticias', 'clima']));
    expect(t.every((x) => x.semana === SEMANA && x.relevancia && x.motivo)).toBe(true);
    expect(t.find((x) => x.tema.includes('elecciones'))).toMatchObject({ usar: false, motivo: 'Toca un tema vetado: política y elecciones.' });
    expect(t.find((x) => x.tema === 'Teletón 2026')).toMatchObject({ usar: true, relevancia: 4 });
    expect(t.find((x) => x.fuente === 'clima').tema).toBe('Clima en Miraflores esta semana: hasta 26 °C');

    // El Investigador recibió la lista numerada con los temas vetados en su skill.
    const pedido = ia.llamadasDe('investigador')[0];
    expect(pedido.mensajes[0].contenido).toContain('1. [google_trends] Teletón 2026');
    expect(pedido.sistema).toContain('política y elecciones');
    expect(await filas(`select tipo, estado, fuentes is not null as con_fuentes from ejecuciones where id = $1`, [r.ejecucionId])).toEqual([
      { tipo: 'tendencias', estado: 'ok', con_fuentes: true },
    ]);
    expect(await filas(`select count(*)::int as n from avisos`)).toEqual([{ n: 0 }]);
  }, 60_000);

  it('CA2: si Apify falla dos veces se guardan las otras fuentes, TikTok queda en «fallo» y llega un aviso', async () => {
    const ia = new IAGrabada({ investigador: [investigador] });
    let intentos = 0;
    const r = await correr(ia, entorno(() => (++intentos, new Response('', { status: 502 }))).entorno);
    expect(intentos).toBe(2);
    expect(r.estado).toBe('ok');
    expect(r.fuentes.find((f) => f.fuente === 'tiktok')).toMatchObject({ estado: 'fallo', error: expect.stringContaining('502') });
    expect(await filas(`select count(*)::int as n from tendencias where fuente = 'tiktok'`)).toEqual([{ n: 0 }]);
    expect(await filas(`select count(distinct fuente)::int as n from tendencias`)).toEqual([{ n: 3 }]);
    const [aviso] = await filas(`select tipo, mensaje, enlace from avisos`);
    expect(aviso).toMatchObject({ tipo: 'error', enlace: '/semana/tendencias' });
    expect(aviso.mensaje).toContain('TikTok falló');
    // La ejecución guarda el estado de cada fuente para la pantalla.
    const [e] = await filas(`select fuentes from ejecuciones where id = $1`, [r.ejecucionId]);
    expect(e.fuentes.map((f: { estado: string }) => f.estado)).toEqual(['ok', 'fallo', 'ok', 'ok']);
  }, 60_000);

  it('sin claves de Apify y del clima esas fuentes se omiten; si el Investigador falla, quedan sin usar y llega un aviso', async () => {
    const ia = new IAGrabada({ investigador: [new Error('sin modelo')] });
    const { entorno: e } = entorno();
    const r = await correr(ia, { ...e, env: {} });
    expect(r.estado).toBe('ok');
    expect(r.fuentes.map((f) => f.estado)).toEqual(['ok', 'omitida', 'ok', 'omitida']);
    expect(await filas(`select count(*)::int as n from tendencias where usar`)).toEqual([{ n: 0 }]);
    expect((await filas(`select mensaje from avisos`))[0].mensaje).toContain('quedaron sin puntuar');
  }, 60_000);

  it('CA4: una tendencia apagada a mano no llega a {{tendencias}} del plan y se respeta al volver a actualizar', async () => {
    const ia = new IAGrabada({ investigador: [investigador] });
    await correr(ia);
    // Lo que hace el panel al apagarla (HU-18).
    await admin.query(`update tendencias set usar = false, ajustada = true where tema = 'Teletón 2026'`);
    // Actualizar ahora: el Investigador la vuelve a marcar, pero queda apagada.
    const r2 = await correr(new IAGrabada({ investigador: [investigador] }));
    expect(r2.estado).toBe('ok');
    expect(await filas(`select usar, ajustada from tendencias where tema = 'Teletón 2026'`)).toEqual([{ usar: false, ajustada: true }]);
    expect(await filas(`select count(*)::int as n from tendencias`)).toEqual([{ n: 6 }]);

    const plan = new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO });
    expect((await planSemanal(deps(worker, plan))).estado).toBe('ok');
    const sistema = plan.llamadasDe('director')[0].sistema;
    expect(sistema).toContain('#navidadperu');
    expect(sistema).toContain('Lima tendrá un verano más caluroso');
    expect(sistema).not.toContain('Teletón 2026');
    expect(sistema).not.toContain('Clásico Alianza');
  }, 120_000);
});
