// F3c (HU-12, D143) contra la base local de Markana: la tarea rehacer con el feedback que deja el
// panel. Solo corre lo marcado, lo demás se copia sin gastar, y las alternativas quedan como
// versión 2 no vigente. Medios simulados y bucket en memoria.
// Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { COLOR } from '@agencia/estilo';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { almacenEnMemoria, type Almacen } from '../../src/almacen.ts';
import { planSemanal } from '../../src/plan-semanal.ts';
import { ALERTA_FALLO, rehacer } from '../../src/rehacer.ts';
import { IAGrabada, RAIZ, RESPUESTAS_EQUIPO, deps, directorNormal, llamar, pieza, plan, poolAdmin, poolWorker, prepararBase } from '../ayuda.ts';

const worker = poolWorker();
const admin = poolAdmin();
const filas = async (sql: string, params: unknown[] = []) => (await admin.query(sql, params)).rows;

beforeAll(() => {
  for (const script of ['scripts/reset-db-local.mjs', 'scripts/cargar-skills.mjs']) {
    const r = spawnSync('node', [script, ...(script.includes('skills') ? ['markana'] : [])], { cwd: RAIZ, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`${script}: ${r.stderr}`);
  }
}, 120_000);
beforeEach(async () => {
  await prepararBase(admin);
  await admin.query('truncate feedback, preferencias_marca');
});
afterAll(async () => {
  await worker.end();
  await admin.end();
});

async function conLogo(almacen: Almacen) {
  const circulo = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><circle cx="200" cy="200" r="190" fill="${COLOR.verdeMarkana}"/></svg>`);
  await almacen.subir('marca/logos/logo_circulo_verde_principal.png', await sharp(circulo).png().toBuffer(), 'image/png');
  return almacen;
}

/** Arma un plan con medios simulados y devuelve el almacén. */
async function conPlan(piezas = [0, 1, 2, 3, 4, 5].map((n) => pieza(n))) {
  const almacen = await conLogo(almacenEnMemoria());
  const ia = new IAGrabada({ director: directorNormal(plan(piezas)), ...RESPUESTAS_EQUIPO });
  const r = await planSemanal({ ...deps(worker, ia), almacen, medios: { modo: 'simulado' } });
  expect(r.estado).toBe('ok');
  return almacen;
}

/** Lo que hace el panel al pedir alternativas (HU-12): ejecución, feedback y pieza en rehaciendo. */
async function pedir(piezaId: string, texto: string, cambiar: string[], alternativas = 2, ronda = 1) {
  const [e] = await filas(`insert into ejecuciones (tipo, estado) values ('rehacer', 'en_curso') returning id`);
  const [f] = await filas(
    `insert into feedback (pieza_id, ejecucion_id, texto, cambiar, alternativas, ronda) values ($1, $2, $3, $4, $5, $6) returning id`,
    [piezaId, e.id, texto, cambiar, alternativas, ronda],
  );
  await admin.query(`update piezas set estado = 'rehaciendo' where id = $1`, [piezaId]);
  return { feedbackId: f.id as string, ejecucionId: e.id as string };
}

const respuesta = (piezas: Record<string, unknown>[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ piezas, cambios: piezas.map((_, i) => `Cambio ${i + 1}: más cercano.`), preferencia_sugerida: null, ...extra });

const TEXTOS = [
  'Tu fin de año, con café hecho al momento. Escríbenos por WhatsApp.',
  'Celebra con frappés al momento, también para los niños. Reserva tu fecha.',
];

describe('rehacer (HU-12)', () => {
  it('CA2: solo texto en una pieza con imagen → 2 textos distintos, la misma imagen y sin medios nuevos', async () => {
    const almacen = await conPlan();
    const [o] = await filas(`select id, archivo, texto from piezas where combinacion = 'texto_imagen' order by programada_para limit 1`);
    expect(o.archivo).toBeTruthy();
    const antes = (await filas(`select count(*)::int as n from medios_generados`))[0].n;
    const { feedbackId, ejecucionId } = await pedir(o.id, 'Muy formal. Más cercano y más corto.', ['texto']);

    const ia = new IAGrabada({
      director: [
        llamar('director_arte', 'Haz otra imagen.'),
        llamar('copywriter', 'Dos textos más cercanos.'),
        respuesta(TEXTOS.map((texto) => ({ texto, hashtags: ['#MarkanaCafe'], arte: { prompts: [{ prompt: 'otra cosa' }] } })), {
          preferencia_sugerida: 'Textos cercanos y cortos',
        }),
      ],
      ...RESPUESTAS_EQUIPO,
    });
    const r = await rehacer({ ...deps(worker, ia, { FEEDBACK_ID: feedbackId }), almacen, medios: { modo: 'simulado' } });
    expect(r).toMatchObject({ estado: 'ok', ejecucionId, descartadas: [] });

    // Solo el Copywriter: el Director de arte no está en el protocolo y su llamada se rechaza.
    const sistema = ia.llamadasDe('director')[0].sistema;
    expect(sistema).toContain('Especialistas disponibles: copywriter.');
    expect(ia.llamadasDe('director_arte')).toHaveLength(0);
    expect(ia.llamadasDe('director')[1].mensajes.at(-1)!.contenido).toContain('"director_arte" no es un especialista disponible');
    expect(ia.llamadasDe('director')[0].mensajes[0].contenido).toContain('Muy formal. Más cercano y más corto.');

    const alts = await filas(
      `select texto, archivo, prompt_imagen, version, pieza_padre_id, vigente, estado, cambio, medios_de, etiqueta_ia, ejecucion_id
         from piezas where pieza_padre_id = $1 order by creada_en, id`,
      [o.id],
    );
    expect(alts).toHaveLength(2);
    // Las dos alternativas nacen en la misma transacción: el orden entre ellas no importa.
    expect(alts.map((a) => a.texto.split('\n')[0]).sort()).toEqual([...TEXTOS].sort());
    for (const a of alts) {
      expect(a).toMatchObject({ archivo: o.archivo, version: 2, vigente: false, estado: 'borrador', medios_de: o.id, etiqueta_ia: true, ejecucion_id: ejecucionId });
      expect(a.cambio).toMatch(/^Cambio \d: más cercano\.$/);
      // El arte no marcado se copió de la original aunque el Director mandara otro.
      expect(JSON.stringify(a.prompt_imagen)).not.toContain('otra cosa');
    }
    expect((await filas(`select count(*)::int as n from medios_generados`))[0].n).toBe(antes);

    expect(await filas(`select estado, vigente, alerta from piezas where id = $1`, [o.id])).toEqual([{ estado: 'borrador', vigente: true, alerta: null }]);
    expect(await filas(`select estado from feedback where id = $1`, [feedbackId])).toEqual([{ estado: 'listo' }]);
    expect(await filas(`select estado from ejecuciones where id = $1`, [ejecucionId])).toEqual([{ estado: 'ok' }]);
    expect(await filas(`select tipo, enlace from avisos where tipo = 'alternativas_listas'`)).toEqual([
      { tipo: 'alternativas_listas', enlace: `/pieza/${o.id}/alternativas` },
    ]);
    // La regla general queda propuesta y apagada (HU-15 la aprueba).
    expect(await filas(`select regla, origen, activa, veces from preferencias_marca`)).toEqual([
      { regla: 'Textos cercanos y cortos', origen: 'feedback', activa: false, veces: 1 },
    ]);
  }, 120_000);

  it('CA7: las alternativas reciben los comentarios de rondas anteriores; la ronda 2 es versión 3', async () => {
    const almacen = await conPlan();
    const [o] = await filas(`select id from piezas where combinacion = 'solo_texto' limit 1`);
    const r1 = await pedir(o.id, 'Sin emojis, por favor.', ['texto'], 1);
    const ia1 = new IAGrabada({ director: [respuesta([{ texto: TEXTOS[0] }])], ...RESPUESTAS_EQUIPO });
    expect((await rehacer({ ...deps(worker, ia1, { FEEDBACK_ID: r1.feedbackId }), almacen, medios: { modo: 'simulado' } })).estado).toBe('ok');
    const [alt] = await filas(`select id from piezas where pieza_padre_id = $1`, [o.id]);
    // El dueño elige la alternativa y pide otra ronda sobre ella.
    await admin.query(`update piezas set vigente = (id = $2), estado = case when id = $2 then 'borrador' else 'descartada' end where id in ($1, $2)`, [o.id, alt.id]);
    const r2 = await pedir(alt.id, 'Más corto todavía.', ['texto'], 1, 2);
    const ia2 = new IAGrabada({ director: [respuesta([{ texto: 'Café al momento para tu evento. Reserva tu fecha.' }])], ...RESPUESTAS_EQUIPO });
    const r = await rehacer({ ...deps(worker, ia2, { FEEDBACK_ID: r2.feedbackId }), almacen, medios: { modo: 'simulado' } });
    expect(r.estado).toBe('ok');
    const pedido = ia2.llamadasDe('director')[0].mensajes[0].contenido;
    expect(pedido).toContain('ronda 2 de 3');
    expect(pedido).toContain('- Ronda 1: «Sin emojis, por favor.» (cambiar: texto)');
    expect(await filas(`select version from piezas where pieza_padre_id = $1`, [alt.id])).toEqual([{ version: 3 }]);
  }, 120_000);

  it('CA3: «sin voz, solo música» en un video → se vuelve a montar con los mismos clips y sin pista de voz', async () => {
    const video = pieza(0, {
      combinacion: 'texto_video', formato: 'reel',
      arte: { formato: '9:16', prompts: [{ prompt: 'Hands pouring a frappe, garden, morning light' }, { prompt: 'Latte art in a paper cup' }] },
      guion: { escenas: [{ n: 1, segundos: 5, visual: 'Manos con un frappé' }, { n: 2, segundos: 6, visual: 'Latte art' }] },
      audio: { modo: 'dialogo', lineas: [{ voz: 'narradora', texto: 'Llevamos el café a tu evento.', desde_s: 0.5 }], musica: { prompt: 'Lo-fi cálido', duracion_s: 12 } },
      montaje: { cierre: { texto: 'Reserva tu fecha', segundos: 1.5 } },
    });
    const almacen = await conPlan([video, ...[1, 2, 3, 4, 5].map((n) => pieza(n))]);
    const [o] = await filas(`select id from piezas where formato = 'reel'`);
    const [m0] = await filas(`select edl from montajes where pieza_id = $1 and estado = 'ok'`, [o.id]);
    expect(m0.edl.pistas_audio.some((a: any) => a.tipo === 'voz')).toBe(true);
    const videosAntes = (await filas(`select count(*)::int as n from medios_generados where tipo = 'video'`))[0].n;

    const { feedbackId } = await pedir(o.id, 'Sin voz, solo música, más alegre.', ['audio'], 1);
    const ia = new IAGrabada({
      director: [respuesta([{ audio: { modo: 'solo_musica', lineas: [], musica: { prompt: 'Acústico alegre', duracion_s: 12 } } }])],
      ...RESPUESTAS_EQUIPO,
    });
    const r = await rehacer({ ...deps(worker, ia, { FEEDBACK_ID: feedbackId }), almacen, medios: { modo: 'simulado' } });
    expect(r.estado).toBe('ok');
    expect(ia.llamadasDe('director')[0].sistema).toContain('Especialistas disponibles: productor_audio, editor_video.');

    const [alt] = await filas(`select id, archivo, medios_de from piezas where pieza_padre_id = $1`, [o.id]);
    expect(alt.medios_de).toBe(o.id);
    const [m] = await filas(`select edl, estado from montajes where pieza_id = $1`, [alt.id]);
    expect(m.estado).toBe('ok');
    expect(m.edl.pistas_audio.map((a: any) => a.tipo)).toEqual(['musica']);
    expect(new Set(m.edl.pistas_video.map((v: any) => v.clip))).toEqual(new Set(m0.edl.pistas_video.map((v: any) => v.clip)));
    expect(alt.archivo).toBeTruthy();
    // Sin clips nuevos.
    expect((await filas(`select count(*)::int as n from medios_generados where tipo = 'video'`))[0].n).toBe(videosAntes);
  }, 180_000);

  it('CA6: si el Director falla, la original vuelve a borrador con alerta, el feedback queda en error y llega un aviso', async () => {
    const almacen = await conPlan();
    const [o] = await filas(`select id from piezas where combinacion = 'solo_texto' limit 1`);
    const { feedbackId, ejecucionId } = await pedir(o.id, 'Cámbiala completa, no me gusta.', [], 2);
    const ia = new IAGrabada({ director: ['no es json', '{"piezas": []}'], ...RESPUESTAS_EQUIPO });
    const r = await rehacer({ ...deps(worker, ia, { FEEDBACK_ID: feedbackId }), almacen, medios: { modo: 'simulado' } });
    expect(r.estado).toBe('error');
    expect(await filas(`select estado, alerta from piezas where id = $1`, [o.id])).toEqual([{ estado: 'borrador', alerta: ALERTA_FALLO }]);
    expect(await filas(`select estado from feedback where id = $1`, [feedbackId])).toEqual([{ estado: 'error' }]);
    expect(await filas(`select estado from ejecuciones where id = $1`, [ejecucionId])).toEqual([{ estado: 'error' }]);
    const [aviso] = await filas(`select tipo, mensaje, enlace from avisos where tipo = 'error'`);
    expect(aviso).toMatchObject({ enlace: `/pieza/${o.id}` });
    expect(aviso.mensaje).toContain('no se pudieron generar alternativas');
    expect(await filas(`select count(*)::int as n from piezas where pieza_padre_id = $1`, [o.id])).toEqual([{ n: 0 }]);
    // Un feedback ya procesado no se vuelve a correr.
    expect((await rehacer(deps(worker, ia, { FEEDBACK_ID: feedbackId }))).estado).toBe('error');
  }, 120_000);

  it('pedir 2 y recibir 1 hace que el Director corrija; textos repetidos también', async () => {
    const almacen = await conPlan();
    const [o] = await filas(`select id from piezas where combinacion = 'solo_texto' limit 1`);
    const { feedbackId } = await pedir(o.id, 'Más cercano, por favor.', ['texto'], 2);
    const ia = new IAGrabada({
      director: [
        respuesta([{ texto: TEXTOS[0] }]),
        respuesta([{ texto: TEXTOS[0] }, { texto: TEXTOS[0] }]),
      ],
      ...RESPUESTAS_EQUIPO,
    });
    const r = await rehacer({ ...deps(worker, ia, { FEEDBACK_ID: feedbackId }), almacen, medios: { modo: 'simulado' } });
    expect(r.estado).toBe('error');
    const mensajes = ia.llamadasDe('director')[1].mensajes;
    expect(mensajes.at(-1)!.contenido).toContain('pedí 2 alternativas y llegaron 1');
    expect(r).toMatchObject({ motivo: expect.stringContaining('dos alternativas tienen el mismo texto') });
  }, 120_000);
});
