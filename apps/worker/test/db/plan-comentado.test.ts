// F3d (HU-14 y HU-15, D144) contra la base local de Markana: rehacer el plan completo con un
// comentario y las preferencias que el Analista aprende de los comentarios del dueño.
// Medios simulados y bucket en memoria. Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { COLOR } from '@agencia/estilo';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { almacenEnMemoria, type Almacen } from '../../src/almacen.ts';
import { proponerPreferencias } from '../../src/analista.ts';
import { cargarAgentes, cargarValores } from '../../src/config.ts';
import type { PedidoIA } from '../../src/ia.ts';
import { planSemanal } from '../../src/plan-semanal.ts';
import { rehacer } from '../../src/rehacer.ts';
import { IAGrabada, RAIZ, RESPUESTAS_EQUIPO, deps, directorNormal, pieza, plan, poolAdmin, poolWorker, prepararBase } from '../ayuda.ts';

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

/** Plan de 8 piezas (la 6.ª en carrusel) con medios simulados. Devuelve el almacén y la ejecución. */
async function conPlan() {
  const almacen = await conLogo(almacenEnMemoria());
  const ia = new IAGrabada({ director: directorNormal(plan([0, 1, 2, 3, 4, 5, 6, 7].map((n) => pieza(n)))), ...RESPUESTAS_EQUIPO });
  const r = await planSemanal({ ...deps(worker, ia), almacen, medios: { modo: 'simulado' } });
  expect(r.estado).toBe('ok');
  return { almacen, planId: r.ejecucionId as string };
}

/** Lo que hace el panel al comentar el plan (HU-14): ejecución, feedback sin pieza y piezas en rehaciendo. */
async function comentar(planId: string, texto: string, excluir: string[] = []) {
  const [e] = await filas(`insert into ejecuciones (tipo, estado) values ('rehacer', 'en_curso') returning id`);
  const [f] = await filas(
    `insert into feedback (pieza_id, ejecucion_id, texto, cambiar, alternativas, ronda, excluir)
     values (null, $1, $2, '{todo}', 1, 1, $3) returning id`,
    [planId, texto, excluir],
  );
  await admin.query(
    `update piezas set estado = 'rehaciendo' where ejecucion_id = $1 and vigente and estado = 'borrador' and not (id = any($2::uuid[]))`,
    [planId, excluir],
  );
  return { feedbackId: f.id as string, ejecucionId: e.id as string };
}

const VIDEO = {
  combinacion: 'texto_video', red: 'instagram', formato: 'reel',
  arte: { formato: '9:16', prompts: [{ prompt: 'Hands pouring a frappe, garden, morning light' }, { prompt: 'Latte art in a paper cup' }] },
  guion: { escenas: [{ n: 1, segundos: 5, visual: 'Manos con un frappé' }, { n: 2, segundos: 6, visual: 'Latte art' }] },
  audio: { modo: 'solo_musica', lineas: [], musica: { prompt: 'Acústico alegre', duracion_s: 12 } },
  montaje: { cierre: { texto: 'Reserva tu fecha', segundos: 1.5 } },
};

/** Director que lee las piezas del pedido y devuelve una por cada una: los carruseles pasan a video. */
function directorQueRehace(p: PedidoIA) {
  const lineas = p.mensajes[0].contenido.split('\n').filter((l) => /^\d+\. \(id /.test(l));
  const piezas = lineas.map((l) => {
    const original = JSON.parse(l.slice(l.indexOf('{')));
    return original.combinacion === 'texto_carrusel'
      ? VIDEO
      : { texto: 'Tu evento, con café hecho al momento. Escríbenos por WhatsApp.' };
  });
  return JSON.stringify({ piezas, cambios: piezas.map(() => 'Más video, sin carrusel.'), preferencia_sugerida: 'Menos carruseles y más videos' });
}

describe('rehacer el plan completo (HU-14)', () => {
  it('CA1: 6 en borrador y 2 aprobadas → se rehacen las 6, ninguna en carrusel, las aprobadas no cambian', async () => {
    const { almacen, planId } = await conPlan();
    const aprobadas = await filas(`select id, texto from piezas where idea like 'Idea 1:%' or idea like 'Idea 2:%' order by id`);
    await admin.query(`update piezas set estado = 'aprobada' where id = any($1::uuid[])`, [aprobadas.map((a) => a.id)]);
    const { feedbackId, ejecucionId } = await comentar(planId, 'Más videos y nada de carruseles esta semana.');

    const ia = new IAGrabada({ director: [directorQueRehace], ...RESPUESTAS_EQUIPO });
    const r = await rehacer({ ...deps(worker, ia, { FEEDBACK_ID: feedbackId, MODO: 'plan', EJECUCION_ID: ejecucionId }), almacen, medios: { modo: 'simulado' } });
    expect(r).toMatchObject({ estado: 'ok', ejecucionId, descartadas: [] });
    expect(r.alternativas).toHaveLength(6);

    const pedido = ia.llamadasDe('director')[0].mensajes[0].contenido;
    expect(pedido).toContain('Modo rehacer del plan completo.');
    expect(pedido).toContain('«Más videos y nada de carruseles esta semana.»');
    expect(pedido.match(/^\d+\. \(id /gm)).toHaveLength(6);
    for (const a of aprobadas) expect(pedido).not.toContain(a.id);

    // Las 6 originales quedan descartadas y fuera de la vista; sus versiones nuevas son las vigentes.
    const originales = await filas(`select estado, vigente from piezas where ejecucion_id = $1 and not (id = any($2::uuid[]))`, [planId, aprobadas.map((a) => a.id)]);
    expect(originales).toHaveLength(6);
    expect(originales.every((o) => o.estado === 'descartada' && !o.vigente)).toBe(true);
    const nuevas = await filas(
      `select combinacion, estado, vigente, version, pieza_padre_id, cambio, archivo from piezas where ejecucion_id = $1`,
      [ejecucionId],
    );
    expect(nuevas).toHaveLength(6);
    for (const n of nuevas) {
      expect(n).toMatchObject({ estado: 'borrador', vigente: true, version: 2, cambio: 'Más video, sin carrusel.' });
      expect(n.pieza_padre_id).toBeTruthy();
    }
    const vigentes = await filas(`select combinacion from piezas where vigente and estado <> 'descartada'`);
    expect(vigentes).toHaveLength(8);
    expect(vigentes.some((v) => v.combinacion === 'texto_carrusel')).toBe(false);
    expect(nuevas.filter((n) => n.combinacion === 'texto_video')).toHaveLength(1);
    // El video nuevo se generó y montó.
    expect(nuevas.find((n) => n.combinacion === 'texto_video')!.archivo).toBeTruthy();

    // Las aprobadas siguen igual.
    expect(await filas(`select id, texto from piezas where id = any($1::uuid[]) and estado = 'aprobada' and vigente order by id`, [aprobadas.map((a) => a.id)])).toEqual(aprobadas);
    expect(await filas(`select estado from feedback where id = $1`, [feedbackId])).toEqual([{ estado: 'listo' }]);
    expect(await filas(`select estado from ejecuciones where id = $1`, [ejecucionId])).toEqual([{ estado: 'ok' }]);
    const [aviso] = await filas(`select mensaje, enlace from avisos where tipo = 'alternativas_listas'`);
    expect(aviso).toMatchObject({ enlace: '/semana' });
    expect(aviso.mensaje).toContain('rehicimos 6 piezas del plan');
    expect(await filas(`select regla, activa, feedback_ids from preferencias_marca`)).toEqual([
      { regla: 'Menos carruseles y más videos', activa: false, feedback_ids: [feedbackId] },
    ]);
  }, 240_000);

  it('CA2: una pieza excluida no se rehace; si el Director falla, todo vuelve a borrador sin alerta', async () => {
    const { almacen, planId } = await conPlan();
    const [excluida] = await filas(`select id, texto from piezas where idea like 'Idea 3:%'`);
    const { feedbackId, ejecucionId } = await comentar(planId, 'Textos más cortos, por favor.', [excluida.id]);
    expect(await filas(`select estado from piezas where id = $1`, [excluida.id])).toEqual([{ estado: 'borrador' }]);

    const ia = new IAGrabada({ director: [directorQueRehace], ...RESPUESTAS_EQUIPO });
    const r = await rehacer({ ...deps(worker, ia, { FEEDBACK_ID: feedbackId, EJECUCION_ID: ejecucionId }), almacen, medios: { modo: 'simulado' } });
    expect(r.estado).toBe('ok');
    expect(r.alternativas).toHaveLength(7);
    expect(ia.llamadasDe('director')[0].mensajes[0].contenido).not.toContain(excluida.id);
    expect(await filas(`select id, texto from piezas where id = $1 and estado = 'borrador' and vigente`, [excluida.id])).toEqual([excluida]);
    expect(await filas(`select count(*)::int as n from piezas where pieza_padre_id = $1`, [excluida.id])).toEqual([{ n: 0 }]);

    // Un segundo comentario con un Director que nunca entrega: las piezas vuelven a borrador.
    const alertas = async () => (await filas(`select count(*)::int as n from piezas where alerta is not null and vigente`))[0].n;
    const alertasAntes = await alertas();
    const segundo = await comentar(planId, 'Ahora todo en Facebook, por favor.');
    const fallido = new IAGrabada({ director: ['no es json', '{"piezas": []}'], ...RESPUESTAS_EQUIPO });
    const r2 = await rehacer({ ...deps(worker, fallido, { FEEDBACK_ID: segundo.feedbackId, EJECUCION_ID: segundo.ejecucionId }), almacen, medios: { modo: 'simulado' } });
    expect(r2.estado).toBe('error');
    expect(await filas(`select count(*)::int as n from piezas where estado = 'rehaciendo'`)).toEqual([{ n: 0 }]);
    expect(await alertas()).toBe(alertasAntes);
    expect(await filas(`select estado from feedback where id = $1`, [segundo.feedbackId])).toEqual([{ estado: 'error' }]);
    const [aviso] = await filas(`select mensaje, enlace from avisos where tipo = 'error' order by creado_en desc limit 1`);
    expect(aviso).toMatchObject({ enlace: '/semana' });
    expect(aviso.mensaje).toContain('no se pudo rehacer el plan');
  }, 240_000);
});

describe('preferencias aprendidas (HU-15)', () => {
  const COMENTARIOS = ['Usa menos emojis en este texto.', 'Le sobran emojis, quita algunos.', 'Demasiados emojis otra vez.'];

  async function sembrar(textos: string[], dia = '2026-12-10') {
    const ids: string[] = [];
    for (const texto of textos) {
      const [f] = await filas(`insert into feedback (texto, estado, creado_en) values ($1, 'listo', $2::date + time '15:00') returning id`, [texto, dia]);
      ids.push(f.id);
    }
    return ids;
  }

  /** Analista que agrupa todos los comentarios que recibe en una sola regla. */
  const analistaQueAgrupa = (p: PedidoIA) => {
    const json = p.mensajes[0].contenido.split('Comentarios (JSON):\n')[1];
    const ids = (JSON.parse(json) as { id: string }[]).map((c) => c.id);
    return JSON.stringify({ reglas: [{ regla: 'Usar menos emojis', feedback_ids: ids }, { regla: 'Otra', feedback_ids: ids }] });
  };

  it('CA1: 3 comentarios parecidos → «Usar menos emojis» propuesta con veces 3; los ya contados no suman', async () => {
    const ids = await sembrar(COMENTARIOS);
    await sembrar(['Este comentario es de hace dos meses.'], '2026-10-01');
    const ia = new IAGrabada({ director: directorNormal(), analista: [analistaQueAgrupa], ...RESPUESTAS_EQUIPO });
    const r = await planSemanal({ ...deps(worker, ia), medios: { modo: 'simulado' }, almacen: await conLogo(almacenEnMemoria()) });
    expect(r.estado).toBe('ok');
    const tarea = ia.llamadasDe('analista')[0].mensajes[0].contenido;
    expect(tarea).toContain('últimas 4 semanas (3)');
    expect(tarea).not.toContain('hace dos meses');

    // «Otra» tiene menos de 5 caracteres y se descarta.
    const [p] = await filas(`select regla, origen, veces, activa, feedback_ids from preferencias_marca`);
    expect(p).toMatchObject({ regla: 'Usar menos emojis', origen: 'feedback', veces: 3, activa: false });
    expect([...p.feedback_ids].sort()).toEqual([...ids].sort());
    expect(await filas(`select count(*)::int as n from preferencias_marca`)).toEqual([{ n: 1 }]);

    // Otra corrida con un comentario nuevo: suma solo ese.
    const [nuevo] = await sembrar(['Sin tantos emojis, gracias.']);
    const d = deps(worker, ia);
    const { valores } = await cargarValores(d);
    const agentes = await cargarAgentes(worker, valores);
    expect(await proponerPreferencias(d, r.ejecucionId as string, agentes.get('analista'))).toBe(1);
    const [p2] = await filas(`select veces, feedback_ids from preferencias_marca`);
    expect(p2.veces).toBe(4);
    expect(p2.feedback_ids).toContain(nuevo);
  }, 120_000);

  it('con menos de 3 comentarios el Analista no se llama', async () => {
    await sembrar(COMENTARIOS.slice(0, 2));
    const ia = new IAGrabada({ director: directorNormal(), analista: [analistaQueAgrupa], ...RESPUESTAS_EQUIPO });
    const r = await planSemanal({ ...deps(worker, ia), medios: { modo: 'simulado' }, almacen: await conLogo(almacenEnMemoria()) });
    expect(r.estado).toBe('ok');
    expect(ia.llamadasDe('analista')).toHaveLength(0);
    expect(await filas(`select count(*)::int as n from preferencias_marca`)).toEqual([{ n: 0 }]);
  }, 120_000);

  it('CA2 y CA3: una regla activa entra a las instrucciones del Director; desactivada, desaparece', async () => {
    await admin.query(
      `insert into preferencias_marca (regla, origen, activa) values ('Usar menos emojis', 'feedback', true), ('Nunca fondos oscuros', 'manual', false)`,
    );
    const correr = async () => {
      await prepararBase(admin);
      const ia = new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO });
      const r = await planSemanal({ ...deps(worker, ia), medios: { modo: 'simulado' }, almacen: await conLogo(almacenEnMemoria()) });
      expect(r.estado).toBe('ok');
      return ia.llamadasDe('director')[0].sistema;
    };
    const con = await correr();
    expect(con).toContain('Preferencias del dueño: - Usar menos emojis');
    expect(con).not.toContain('Nunca fondos oscuros');

    await admin.query(`update preferencias_marca set activa = false`);
    const sin = await correr();
    expect(sin).not.toContain('Usar menos emojis');
  }, 240_000);
});
