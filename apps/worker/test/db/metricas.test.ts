// HU-27 (D2c) contra la base local de Markana: la tarea metricas con respuestas de Meta grabadas
// (nunca se llama a Meta de verdad) y el reporte del Analista con respuestas de modelo grabadas.
// Necesita: docker compose up -d db (lo demás lo prepara la prueba).

import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { correrAnalista, normalizarReporte } from '../../src/analista.ts';
import { cargarAgentes, cargarValores } from '../../src/config.ts';
import { ClienteMeta, type Pedido } from '../../src/meta.ts';
import { metricasSimuladas, recogerMetricas, type OpcionesMetricas } from '../../src/metricas.ts';
import { AHORA, HOY, IAGrabada, RAIZ, deps, poolAdmin, poolWorker } from '../ayuda.ts';

const worker = poolWorker();
const admin = poolAdmin();
const DIA = 86_400_000;
let ig: string;
let fb: string;
let tiktok: string;

beforeAll(() => {
  for (const args of [['scripts/reset-db-local.mjs'], ['scripts/cargar-skills.mjs', 'markana']]) {
    const r = spawnSync('node', args, { cwd: RAIZ, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stderr);
  }
}, 120_000);
beforeEach(async () => {
  await admin.query('truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos, cuentas_sociales cascade');
  const { rows } = await admin.query(
    `insert into cuentas_sociales (red, handle, id_cuenta, publica_auto) values
       ('instagram', '@markana_cafe', '178', true), ('facebook', 'Markana Café', '100', true), ('tiktok', '@markana_cafe', null, false)
     returning id, red`,
  );
  ig = rows.find((r) => r.red === 'instagram').id;
  fb = rows.find((r) => r.red === 'facebook').id;
  tiktok = rows.find((r) => r.red === 'tiktok').id;
});
afterAll(async () => {
  await worker.end();
  await admin.end();
});

async function publicada(cuenta: string, cambios: Record<string, unknown> = {}): Promise<string> {
  const v = {
    formato: 'imagen',
    archivo: 'piezas/vaso.jpg',
    id_externo: null as string | null,
    publicada_en: new Date(AHORA.getTime() - DIA),
    texto: 'Un buen café donde estés.',
    ...cambios,
  };
  const { rows } = await admin.query(
    `insert into piezas (cuenta_social_id, formato, estado, programada_para, publicada_en, texto, archivo, id_externo)
     values ($1, $2, 'publicada', $3, $3, $4, $5, $6) returning id`,
    [cuenta, v.formato, v.publicada_en, v.texto, v.archivo, v.id_externo],
  );
  return rows[0].id;
}

/** Respuestas de Meta grabadas. Guarda cada pedido sin el token. */
class MetaGrabada {
  pedidos: Pedido[] = [];
  constructor(private readonly responder: (p: Pedido) => { estado?: number; cuerpo: unknown }) {}
  opciones(token: (red: string) => string | undefined = () => 'token-de-prueba'): OpcionesMetricas {
    return {
      meta: new ClienteMeta(async (p) => {
        const { access_token: _t, ...resto } = p.parametros;
        this.pedidos.push({ ...p, parametros: resto });
        const r = this.responder(p);
        return { estado: r.estado ?? 200, cuerpo: r.cuerpo };
      }),
      token,
    };
  }
}

const valor = (name: string, value: number) => ({ name, period: 'lifetime', values: [{ value }] });

/** Insights de Instagram (media-ig) y de Facebook (post-fb). */
function metaNormal(p: Pedido) {
  if (p.ruta === '/media-ig/insights')
    return { cuerpo: { data: [valor('reach', 820), valor('views', 1500), valor('saved', 31), valor('shares', 12), valor('comments', 9)] } };
  if (p.ruta === '/historia-ig/insights')
    return { cuerpo: { data: [valor('reach', 300), { name: 'views', total_value: { value: 410 } }, valor('shares', 2), valor('replies', 4)] } };
  if (p.ruta === '/post-fb/insights')
    return { cuerpo: { data: [valor('post_impressions_unique', 640), valor('post_clicks', 27), valor('post_video_views', 900)] } };
  if (p.ruta === '/post-fb') return { cuerpo: { shares: { count: 5 }, comments: { summary: { total_count: 7 } } } };
  return { estado: 404, cuerpo: { error: { message: `Ruta inesperada ${p.ruta}` } } };
}

const metricasDe = async (id: string) =>
  (
    await admin.query(
      `select to_char(fecha, 'YYYY-MM-DD') as fecha, alcance, reproducciones, guardados, compartidos, comentarios, clics, mensajes
         from metricas where pieza_id = $1 order by fecha`,
      [id],
    )
  ).rows;
const d = (ahora = AHORA) => ({ ...deps(worker, new IAGrabada({})), ahora: () => ahora });

describe('HU-27 · markana-metricas', () => {
  it('CA1: una pieza publicada ayer en Instagram tiene su fila de hoy con los números de Meta', async () => {
    const id = await publicada(ig, { id_externo: 'media-ig', formato: 'reel', archivo: 'piezas/reel.mp4' });
    const meta = new MetaGrabada(metaNormal);
    const r = await recogerMetricas(d(), meta.opciones());
    expect(r).toMatchObject({ fecha: HOY, medidas: [id], simuladas: [], sinMetricas: [], errores: [] });
    expect(meta.pedidos).toEqual([{ metodo: 'GET', ruta: '/media-ig/insights', parametros: { metric: 'reach,views,saved,shares,comments' } }]);
    expect(await metricasDe(id)).toEqual([
      { fecha: HOY, alcance: 820, reproducciones: 1500, guardados: 31, compartidos: 12, comentarios: 9, clics: null, mensajes: null },
    ]);
    const { rows } = await admin.query(`select tipo, estado, terminada_en from ejecuciones where id = $1`, [r.ejecucionId]);
    expect(rows[0]).toMatchObject({ tipo: 'metricas', estado: 'ok' });
    expect(rows[0].terminada_en).not.toBeNull();
  });

  it('el mismo día pisa la fila; al día siguiente agrega otra', async () => {
    const id = await publicada(ig, { id_externo: 'media-ig' });
    let alcance = 100;
    const meta = new MetaGrabada((p) => (p.ruta.endsWith('/insights') ? { cuerpo: { data: [valor('reach', alcance)] } } : metaNormal(p)));
    await recogerMetricas(d(), meta.opciones());
    alcance = 150;
    await recogerMetricas(d(), meta.opciones());
    alcance = 210;
    await recogerMetricas(d(new Date(AHORA.getTime() + DIA)), meta.opciones());
    expect((await metricasDe(id)).map((m) => [m.fecha, m.alcance, m.reproducciones])).toEqual([
      ['2026-12-14', 150, null], // imagen: views no es reproducciones
      ['2026-12-15', 210, null],
    ]);
  });

  it('historias de Instagram y videos de Facebook', async () => {
    const historia = await publicada(ig, { id_externo: 'historia-ig', formato: 'historia' });
    const video = await publicada(fb, { id_externo: 'post-fb', formato: 'video', archivo: 'piezas/clip.mp4' });
    const meta = new MetaGrabada(metaNormal);
    await recogerMetricas(d(), meta.opciones());
    expect(meta.pedidos.find((p) => p.ruta === '/historia-ig/insights')!.parametros.metric).toBe('reach,views,shares,replies');
    expect(meta.pedidos.find((p) => p.ruta === '/post-fb/insights')!.parametros.metric).toBe(
      'post_impressions_unique,post_clicks,post_video_views',
    );
    expect(await metricasDe(historia)).toEqual([
      { fecha: HOY, alcance: 300, reproducciones: null, guardados: null, compartidos: 2, comentarios: 4, clics: null, mensajes: null },
    ]);
    expect(await metricasDe(video)).toEqual([
      { fecha: HOY, alcance: 640, reproducciones: 900, guardados: null, compartidos: 5, comentarios: 7, clics: 27, mensajes: null },
    ]);
  });

  it('las publicadas a mano se registran sin métricas automáticas y sin pisar nada', async () => {
    const manual = await publicada(tiktok);
    await admin.query(`update piezas set enlace = 'https://www.tiktok.com/@markana_cafe/video/1' where id = $1`, [manual]);
    const sinEnlace = await publicada(ig); // Instagram pasado a paquete y publicado a mano
    const meta = new MetaGrabada(metaNormal);
    const r = await recogerMetricas(d(), meta.opciones());
    expect(r.sinMetricas.sort()).toEqual([manual, sinEnlace].sort());
    expect(meta.pedidos).toEqual([]);
    expect(await metricasDe(manual)).toEqual([
      { fecha: HOY, alcance: null, reproducciones: null, guardados: null, compartidos: null, comentarios: null, clics: null, mensajes: null },
    ]);
    // Si alguien ya cargó números ese día, no se pierden.
    await admin.query(`update metricas set alcance = 77 where pieza_id = $1`, [manual]);
    await recogerMetricas(d(), meta.opciones());
    expect((await metricasDe(manual))[0].alcance).toBe(77);
  });

  it('solo mide lo publicado en los últimos 30 días', async () => {
    const vieja = await publicada(ig, { id_externo: 'media-ig', publicada_en: new Date(AHORA.getTime() - 31 * DIA) });
    const limite = await publicada(ig, { id_externo: 'media-ig', publicada_en: new Date(AHORA.getTime() - 29 * DIA) });
    const r = await recogerMetricas(d(), new MetaGrabada(metaNormal).opciones());
    expect(r.medidas).toEqual([limite]);
    expect(await metricasDe(vieja)).toEqual([]);
  });

  it('modo simulado: números estables que crecen con los días, solo para probar en local', async () => {
    const id = await publicada(ig, { id_externo: 'simulado-abc' });
    const meta = new MetaGrabada(metaNormal);
    const r = await recogerMetricas(d(), meta.opciones(() => undefined));
    expect(r).toMatchObject({ simuladas: [id], errores: [] });
    expect(meta.pedidos).toEqual([]);
    const [fila] = await metricasDe(id);
    expect(fila.alcance).toBeGreaterThan(0);
    expect(metricasSimuladas(id, 'instagram', false, 1)).toEqual(metricasSimuladas(id, 'instagram', false, 1));
    expect(metricasSimuladas(id, 'instagram', false, 3).alcance!).toBeGreaterThanOrEqual(metricasSimuladas(id, 'instagram', false, 0).alcance!);
  });

  it('con el token vencido sigue con las demás, avisa una vez y la ejecución queda en error', async () => {
    const a = await publicada(ig, { id_externo: 'media-ig' });
    const b = await publicada(ig, { id_externo: 'media-ig-2' });
    const c = await publicada(fb, { id_externo: 'post-fb' });
    const meta = new MetaGrabada((p) =>
      p.ruta.startsWith('/media-ig')
        ? { estado: 400, cuerpo: { error: { message: 'Error validating access token: Session has expired.', code: 190 } } }
        : metaNormal(p),
    );
    const r = await recogerMetricas(d(), meta.opciones());
    expect(r.medidas).toEqual([c]);
    expect(r.errores.map((e) => e.pieza).sort()).toEqual([a, b].sort());
    expect(r.errores[0].motivo).toMatch(/^token vencido: /);
    const { rows: avisos } = await admin.query('select tipo, mensaje, enlace from avisos');
    expect(avisos).toEqual([
      {
        tipo: 'error',
        mensaje: 'Markana Café: no se pudieron leer las métricas de 2 piezas (token vencido)',
        enlace: `/registro?ejecucion=${r.ejecucionId}`,
      },
    ]);
    expect((await admin.query('select estado from ejecuciones where id = $1', [r.ejecucionId])).rows[0].estado).toBe('error');
  });

  it('sin token de Facebook, esa pieza queda con error y no llama a Meta', async () => {
    await publicada(fb, { id_externo: 'post-fb' });
    const meta = new MetaGrabada(metaNormal);
    const r = await recogerMetricas(d(), meta.opciones((red) => (red === 'facebook' ? undefined : 'x')));
    expect(r.errores).toEqual([{ pieza: expect.any(String), motivo: 'falta el token de Facebook' }]);
    expect(meta.pedidos).toEqual([]);
  });
});

describe('HU-27 · reporte del Analista', () => {
  const semana = { desde: '2026-12-07', hasta: '2026-12-13' };

  it('CA3: como máximo 5 aprendizajes y 3 cambios; solo piezas que analizó', () => {
    const r = normalizarReporte(
      JSON.stringify({
        mejores: [
          { pieza_id: 'a', por_que: 'Buen gancho.' },
          { pieza_id: 'inventada', por_que: 'No existe.' },
          { pieza_id: 'b' },
        ],
        peores: [{ pieza_id: 'c', por_que: 'Poco alcance.' }],
        aprendizajes: ['1', '2', '3', '4', '5', '6', 7, ''],
        cambios_proxima_semana: ['x', 'y', 'z', 'w'],
        confianza: 'alta',
      }),
      ['a', 'b', 'c', 'd'],
      semana,
    );
    expect(r).toEqual({
      semana,
      piezas_analizadas: 4,
      mejores: [{ pieza_id: 'a', por_que: 'Buen gancho.' }],
      peores: [{ pieza_id: 'c', por_que: 'Poco alcance.' }],
      aprendizajes: ['1', '2', '3', '4', '5'],
      cambios_proxima_semana: ['x', 'y', 'z'],
      confianza: 'alta',
    });
  });

  it('CA4: con menos de 3 piezas publicadas la confianza es baja', () => {
    const texto = '```json\n{"aprendizajes":["Pocas piezas."],"cambios_proxima_semana":[],"confianza":"alta"}\n```';
    expect(normalizarReporte(texto, ['a', 'b'], semana).confianza).toBe('baja');
    expect(normalizarReporte(texto, ['a', 'b', 'c'], semana).confianza).toBe('alta');
    expect(normalizarReporte('{"confianza":"muchísima"}', ['a', 'b', 'c'], semana).confianza).toBe('baja');
    expect(() => normalizarReporte('No tengo datos.', ['a'], semana)).toThrow('JSON');
  });

  it('CA3: el reporte queda como salida de su paso y entra como {{reporte_analista}}', async () => {
    const ids = [await publicada(ig, { id_externo: 'x1' }), await publicada(fb, { id_externo: 'x2' }), await publicada(tiktok)];
    await admin.query(
      `insert into metricas (pieza_id, fecha, alcance) values ($1, '2026-12-13', 100), ($1, '2026-12-14', 180), ($2, '2026-12-14', 90)`,
      [ids[0], ids[1]],
    );
    const ia = new IAGrabada({
      analista: [
        JSON.stringify({
          mejores: [{ pieza_id: ids[0], por_que: 'El latte art en primer plano.' }],
          peores: [{ pieza_id: ids[1], por_que: 'Texto largo.' }],
          aprendizajes: ['Las manos con la bebida rinden más.'],
          cambios_proxima_semana: ['Más reels de 12 segundos.'],
          confianza: 'media',
        }),
      ],
    });
    const dd = deps(worker, ia);
    const { rows } = await admin.query(`insert into ejecuciones (tipo) values ('plan_semanal') returning id`);
    const agentes = await cargarAgentes(worker, (await cargarValores(dd)).valores);
    const reporte = await correrAnalista(dd, rows[0].id, agentes.get('analista'));
    expect(reporte).toMatchObject({ piezas_analizadas: 3, confianza: 'media', semana: { desde: '2026-12-07', hasta: '2026-12-13' } });

    // Lo que leyó: una fila por pieza con sus últimas métricas; la manual, sin números.
    const tarea = ia.llamadasDe('analista')[0].mensajes.at(-1)!.contenido;
    const datos = JSON.parse(tarea.slice(tarea.indexOf('Piezas (JSON):\n') + 15));
    expect(datos).toHaveLength(3);
    expect(datos.find((p: { pieza_id: string }) => p.pieza_id === ids[0])).toMatchObject({ alcance: 180, fecha_metricas: '2026-12-14', medio: 'imagen' });
    expect(datos.find((p: { pieza_id: string }) => p.pieza_id === ids[2])).toMatchObject({ red: 'tiktok', sin_metricas: true });

    const { valores } = await cargarValores(dd);
    expect(JSON.parse(valores.reporte_analista)).toEqual(reporte);
  });

  it('sin piezas publicadas no lo llama; si responde mal, su paso queda en error y el reporte anterior sigue', async () => {
    const ia = new IAGrabada({ analista: ['No hay suficientes datos para opinar.'] });
    const dd = deps(worker, ia);
    const { rows } = await admin.query(`insert into ejecuciones (tipo) values ('plan_semanal') returning id`);
    const agentes = await cargarAgentes(worker, (await cargarValores(dd)).valores);
    expect(await correrAnalista(dd, rows[0].id, agentes.get('analista'))).toBeNull();
    expect(ia.llamadasDe('analista')).toHaveLength(0);

    await publicada(ig, { id_externo: 'x1' });
    expect(await correrAnalista(dd, rows[0].id, agentes.get('analista'))).toBeNull();
    const { rows: pasos } = await admin.query(`select estado, error from pasos_ejecucion where ejecucion_id = $1`, [rows[0].id]);
    expect(pasos).toEqual([{ estado: 'error', error: 'El Analista no respondió un JSON válido.' }]);
    expect((await cargarValores(dd)).valores.reporte_analista).toBe('(sin reporte todavía)');
  });
});
