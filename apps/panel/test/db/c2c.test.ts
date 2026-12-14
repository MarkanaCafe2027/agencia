// HU-28 (agentes y modelos), HU-33 (registro y CSV) y HU-26 (avisos) contra la base local,
// con sus criterios de aceptación. Necesita la base local corriendo (la prueba la reinicia):
//   docker compose up -d db && npm run test:db

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const RAIZ = join(import.meta.dirname, '..', '..', '..', '..');
if (existsSync(join(RAIZ, '.env'))) process.loadEnvFile(join(RAIZ, '.env'));

function clave(nombre: string): string {
  const v = process.env[nombre];
  if (!v) throw new Error(`Falta ${nombre} en .env`);
  return v;
}

Object.assign(process.env, {
  AUTH_MODO: 'local',
  CORREO_DUENO: 'dueno@ejemplo.com',
  DB_HOST: process.env.DB_HOST_PRUEBAS ?? '127.0.0.1',
  DB_PORT: process.env.DB_PORT_PRUEBAS ?? '5432',
  DB_PASS_PANEL_MARKANA: clave('CLAVE_PANEL_MARKANA'),
  DB_PASS_PANEL_CONSULTORA: clave('CLAVE_PANEL_CONSULTORA'),
});

const A = await import('../../lib/agentes');
const R = await import('../../lib/registro');
const Av = await import('../../lib/avisos');
const { db, cerrarPools } = await import('../../lib/db');
const rutaAgentes = await import('../../app/api/[marca]/agentes/route');
const rutaAgente = await import('../../app/api/[marca]/agentes/[clave]/route');
const rutaSkill = await import('../../app/api/[marca]/agentes/[clave]/skill/route');
const rutaRegistro = await import('../../app/api/[marca]/registro/route');
const rutaEjecucion = await import('../../app/api/[marca]/registro/[id]/route');
const rutaCsv = await import('../../app/api/[marca]/registro.csv/route');
const rutaAvisos = await import('../../app/api/[marca]/avisos/route');
const rutaLeido = await import('../../app/api/[marca]/avisos/[id]/leido/route');

const admin = (base: string) =>
  new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT), database: base, user: 'postgres', password: clave('POSTGRES_PASSWORD') });
const adminM = admin('markana');
const adminC = admin('consultora');

const CONFIG = 'select agente_id, modelo_id, modelo_respaldo_id, temperatura, max_tokens_salida, skill_version_id from agente_config';
const copias = new Map<pg.Pool, Record<string, unknown>[]>();

beforeAll(async () => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  for (const a of [adminM, adminC]) copias.set(a, (await a.query(CONFIG)).rows);
});
afterAll(async () => {
  await adminM.end();
  await adminC.end();
  await cerrarPools();
});

beforeEach(async () => {
  for (const a of [adminM, adminC]) {
    await a.query('truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos cascade');
    await a.query(`update modelos_ia set activo = true where model_id = 'minimax-m3'`);
    // Cada prueba empieza con la configuración de agentes que dejó el reinicio.
    for (const c of copias.get(a)!) {
      await a.query(
        `update agente_config set modelo_id = $2, modelo_respaldo_id = $3, temperatura = $4, max_tokens_salida = $5, skill_version_id = $6
          where agente_id = $1`,
        [c.agente_id, c.modelo_id, c.modelo_respaldo_id, c.temperatura, c.max_tokens_salida, c.skill_version_id],
      );
    }
  }
});

const peticion = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const params = <T extends object>(p: T) => ({ params: Promise.resolve(p) });
const json = (cuerpo: unknown) => ({ method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) });

async function configDe(pool: pg.Pool, agente: string) {
  return (await pool.query(`select * from v_config_agentes where agente = $1`, [agente])).rows[0];
}

describe('HU-28 · Agentes y modelos', () => {
  it('lista los 10 agentes con sus modelos, y solo modelos activos que no entrenan con datos', async () => {
    await adminM.query(`update modelos_ia set activo = false where model_id = 'minimax-m3'`);
    const r = await rutaAgentes.GET(peticion('/api/markana/agentes'), params({ marca: 'markana' }));
    expect(r.status).toBe(200);
    const { agentes, modelos } = await r.json();
    expect(agentes).toHaveLength(10);
    expect(agentes[0].clave).toBe('director');
    expect(modelos.map((m: { model_id: string }) => m.model_id)).not.toContain('minimax-m3');
    const copy = agentes.find((a: { clave: string }) => a.clave === 'copywriter');
    expect(copy).toMatchObject({ modelo: 'claude-haiku-5.5', respaldo: 'qwen4-max', temperatura: 0.8 });
  });

  it('CA1: el cambio queda en v_config_agentes, que es lo que usa el worker en el siguiente plan', async () => {
    const antes = (await adminM.query(`select actualizado_en from agente_config c join agentes a on a.id = c.agente_id where a.clave = 'copywriter'`)).rows[0];
    const r = await rutaAgente.PATCH(
      peticion('/api/markana/agentes/copywriter', json({ modelo: 'kimi-k3', respaldo: 'glm-5.3', temperatura: 0.6, max_tokens_salida: 3000 })),
      params({ marca: 'markana', clave: 'copywriter' }),
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ modelo: 'kimi-k3', respaldo: 'glm-5.3', temperatura: 0.6, max_tokens_salida: 3000 });
    expect(await configDe(adminM, 'copywriter')).toMatchObject({ modelo: 'kimi-k3', modelo_respaldo: 'glm-5.3', max_tokens_salida: 3000 });
    const despues = (await adminM.query(`select actualizado_en from agente_config c join agentes a on a.id = c.agente_id where a.clave = 'copywriter'`)).rows[0];
    expect(despues.actualizado_en.getTime()).toBeGreaterThan(antes.actualizado_en.getTime());
  });

  it('CA2: un modelo inactivo responde 400 MODELO_NO_DISPONIBLE', async () => {
    await adminM.query(`update modelos_ia set activo = false where model_id = 'minimax-m3'`);
    const r = await rutaAgente.PATCH(peticion('/x', json({ modelo: 'minimax-m3' })), params({ marca: 'markana', clave: 'copywriter' }));
    expect(r.status).toBe(400);
    expect((await r.json()).error.codigo).toBe('MODELO_NO_DISPONIBLE');
    const r2 = await rutaAgente.PATCH(peticion('/x', json({ respaldo: 'minimax-m3' })), params({ marca: 'markana', clave: 'copywriter' }));
    expect((await r2.json()).error.codigo).toBe('MODELO_NO_DISPONIBLE');
    expect((await configDe(adminM, 'copywriter')).modelo).toBe('claude-haiku-5.5');
  });

  it('CA3: respaldo igual al principal responde 400 RESPALDO_IGUAL (también si solo cambia uno)', async () => {
    const r = await rutaAgente.PATCH(peticion('/x', json({ modelo: 'glm-5.3', respaldo: 'glm-5.3' })), params({ marca: 'markana', clave: 'copywriter' }));
    expect(r.status).toBe(400);
    expect((await r.json()).error.codigo).toBe('RESPALDO_IGUAL');
    const r2 = await rutaAgente.PATCH(peticion('/x', json({ modelo: 'qwen4-max' })), params({ marca: 'markana', clave: 'copywriter' }));
    expect((await r2.json()).error.codigo).toBe('RESPALDO_IGUAL');
  });

  it('valida temperatura de 0 a 2, tokens de 256 a 16,000 y campos desconocidos', async () => {
    for (const cuerpo of [{ temperatura: 2.1 }, { temperatura: -0.1 }, { max_tokens_salida: 255 }, { max_tokens_salida: 16001 }, { max_tokens_salida: 1000.5 }, { color: 'rojo' }, {}]) {
      const r = await rutaAgente.PATCH(peticion('/x', json(cuerpo)), params({ marca: 'markana', clave: 'copywriter' }));
      expect(r.status, JSON.stringify(cuerpo)).toBe(400);
      expect((await r.json()).error.codigo).toBe('DATOS_INVALIDOS');
    }
    const ok = await rutaAgente.PATCH(peticion('/x', json({ temperatura: 2, max_tokens_salida: 16000 })), params({ marca: 'markana', clave: 'copywriter' }));
    expect(ok.status).toBe(200);
    const nadie = await rutaAgente.PATCH(peticion('/x', json({ temperatura: 1 })), params({ marca: 'markana', clave: 'nadie' }));
    expect(nadie.status).toBe(404);
  });

  it('CA4: cambiar el modelo en Markana no cambia nada en la consultora', async () => {
    const antes = await configDe(adminC, 'copywriter');
    await rutaAgente.PATCH(peticion('/x', json({ modelo: 'deepseek-v4-pro', respaldo: null })), params({ marca: 'markana', clave: 'copywriter' }));
    expect(await configDe(adminM, 'copywriter')).toMatchObject({ modelo: 'deepseek-v4-pro', modelo_respaldo: null });
    expect(await configDe(adminC, 'copywriter')).toEqual(antes);
  });

  it('funciona con la consultora apagada (Ajustes sí se usa, HU-34)', async () => {
    const r = await rutaAgente.PATCH(peticion('/x', json({ temperatura: 0.4 })), params({ marca: 'consultora', clave: 'copywriter' }));
    expect(r.status).toBe(200);
    expect(Number((await configDe(adminC, 'copywriter')).temperatura)).toBe(0.4);
  });

  it('elige versión del skill, la valida y Ver skill muestra su texto', async () => {
    const { rows } = await adminM.query(
      `insert into skill_versiones (agente_id, version, contenido, activa)
       select a.id, v.n, v.t, v.act from agentes a,
              (values (901, 'Skill viejo', true), (902, 'Skill nuevo', true), (903, 'Skill apagado', false)) v(n, t, act)
        where a.clave = 'copywriter' returning id, version`,
    );
    const v901 = rows.find((r) => r.version === 901).id;
    const v903 = rows.find((r) => r.version === 903).id;
    try {
      let s = await rutaSkill.GET(peticion('/x'), params({ marca: 'markana', clave: 'copywriter' }));
      expect(await s.json()).toMatchObject({ version: 902, contenido: 'Skill nuevo' });

      const r = await rutaAgente.PATCH(peticion('/x', json({ skill_version_id: v901 })), params({ marca: 'markana', clave: 'copywriter' }));
      expect(r.status).toBe(200);
      s = await rutaSkill.GET(peticion('/x'), params({ marca: 'markana', clave: 'copywriter' }));
      expect(await s.json()).toMatchObject({ version: 901, contenido: 'Skill viejo' });
      expect((await configDe(adminM, 'copywriter')).skill).toBe('Skill viejo');

      const apagada = await rutaAgente.PATCH(peticion('/x', json({ skill_version_id: v903 })), params({ marca: 'markana', clave: 'copywriter' }));
      expect((await apagada.json()).error.codigo).toBe('SKILL_INVALIDO');
      const ajena = await rutaAgente.PATCH(peticion('/x', json({ skill_version_id: v901 })), params({ marca: 'markana', clave: 'director' }));
      expect((await ajena.json()).error.codigo).toBe('SKILL_INVALIDO');
    } finally {
      await adminM.query(`update agente_config set skill_version_id = null`);
      await adminM.query(`delete from skill_versiones where version > 900`);
    }
  });

  it('costo promedio por ejecución de los últimos 30 días', async () => {
    const e1 = await ejecucion('ok', 'now()');
    const e2 = await ejecucion('ok', 'now()');
    const viejo = await ejecucion('ok', "now() - interval '40 days'");
    await paso(e1, 'copywriter', 0.01);
    await paso(e1, 'copywriter', 0.02);
    await paso(e2, 'copywriter', 0.01);
    await paso(viejo, 'copywriter', 5, "now() - interval '40 days'");
    const { agentes } = await A.listarAgentes(db('markana'));
    expect(agentes.find((a) => a.clave === 'copywriter')!.costo_promedio_30d).toBe(0.02);
    expect(agentes.find((a) => a.clave === 'director')!.costo_promedio_30d).toBeNull();
  });
});

async function ejecucion(estado: string, inicio = 'now()', tipo = 'plan_semanal', pool = adminM): Promise<string> {
  const { rows } = await pool.query(
    `insert into ejecuciones (tipo, estado, iniciada_en, terminada_en)
     values ($1, $2, ${inicio}, case when $2 = 'en_curso' then null else ${inicio} + interval '95 seconds' end) returning id`,
    [tipo, estado],
  );
  return rows[0].id;
}

async function paso(ejecucionId: string, agente: string, costo: number, creado = 'now()', extra: Record<string, unknown> = {}, pool = adminM) {
  await pool.query(
    `insert into pasos_ejecucion (ejecucion_id, agente_id, modelo_id, estado, costo_usd, tokens_entrada, tokens_salida, duracion_ms,
                                  entrada, salida, error, uso_respaldo, creado_en)
     select $1, a.id, m.id, $3, $4, 1200, 300, 2500, $5, $6, $7, $8, ${creado}
       from agentes a, modelos_ia m where a.clave = $2 and m.model_id = 'glm-5.3'`,
    [ejecucionId, agente, extra.estado ?? 'ok', costo, extra.entrada ?? 'pregunta', extra.salida ?? 'respuesta', extra.error ?? null, extra.uso_respaldo ?? false],
  );
}

describe('HU-33 · Registro', () => {
  it('CA1: una ejecución con 15 pasos muestra los 15 en orden y la suma de costos coincide', async () => {
    const id = await ejecucion('ok', "now() - interval '1 hour'");
    const claves = ['director', 'investigador', 'estratega', 'copywriter', 'director_arte'];
    let suma = 0;
    for (let i = 0; i < 15; i++) {
      const costo = Math.round((0.0011 + i * 0.00037) * 100000) / 100000;
      suma += costo;
      await paso(id, claves[i % 5], costo, `now() - interval '1 hour' + interval '${i} seconds'`);
    }
    const r = await rutaEjecucion.GET(peticion('/x'), params({ marca: 'markana', id }));
    expect(r.status).toBe(200);
    const e = await r.json();
    expect(e.pasos_detalle).toHaveLength(15);
    expect(e.pasos_detalle.map((p: { agente: string }) => p.agente)).toEqual(Array.from({ length: 15 }, (_, i) => claves[i % 5]));
    const total = e.pasos_detalle.reduce((n: number, p: { costo_usd: number }) => n + p.costo_usd, 0);
    expect(e.costo_modelos_usd).toBeCloseTo(suma, 5);
    expect(total).toBeCloseTo(e.costo_modelos_usd, 5);
    expect(e).toMatchObject({ pasos: 15, duracion_ms: 95000, estado: 'ok' });
    expect(e.pasos_detalle[0]).toMatchObject({ modelo: 'glm-5.3', tokens_entrada: 1200, tokens_salida: 300, entrada: 'pregunta', uso_respaldo: false });
  });

  it('CA2: con estado = error solo salen ejecuciones con error; y filtra por tipo, agente y fecha', async () => {
    const ok = await ejecucion('ok');
    const mala = await ejecucion('error');
    const metricas = await ejecucion('ok', "now() - interval '20 days'", 'metricas');
    await paso(ok, 'copywriter', 0.01);
    await paso(mala, 'director', 0.01, 'now()', { estado: 'error', error: 'Tiempo agotado' });
    let r = await rutaRegistro.GET(peticion('/api/markana/registro?estado=error'), params({ marca: 'markana' }));
    let d = await r.json();
    expect(d.ejecuciones.map((e: { id: string }) => e.id)).toEqual([mala]);
    expect(d.total).toBe(1);

    d = await (await rutaRegistro.GET(peticion('/api/markana/registro?tipo=metricas'), params({ marca: 'markana' }))).json();
    expect(d.ejecuciones.map((e: { id: string }) => e.id)).toEqual([metricas]);
    d = await (await rutaRegistro.GET(peticion('/api/markana/registro?agente=copywriter'), params({ marca: 'markana' }))).json();
    expect(d.ejecuciones.map((e: { id: string }) => e.id)).toEqual([ok]);
    const hace10 = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10);
    d = await (await rutaRegistro.GET(peticion(`/api/markana/registro?desde=${hace10}`), params({ marca: 'markana' }))).json();
    expect(d.total).toBe(2);
    d = await (await rutaRegistro.GET(peticion(`/api/markana/registro?hasta=${hace10}`), params({ marca: 'markana' }))).json();
    expect(d.ejecuciones.map((e: { id: string }) => e.id)).toEqual([metricas]);

    r = await rutaRegistro.GET(peticion('/api/markana/registro?estado=roto'), params({ marca: 'markana' }));
    expect(r.status).toBe(400);
    expect((await r.json()).error.codigo).toBe('FILTRO_INVALIDO');
    r = await rutaRegistro.GET(peticion("/api/markana/registro?desde=2026-01-01';drop"), params({ marca: 'markana' }));
    expect(r.status).toBe(400);
  });

  it('totales del mes y paginación de 50 en 50, de la más nueva a la más vieja', async () => {
    for (let i = 0; i < 52; i++) await ejecucion('ok', `now() - interval '${i} minutes'`);
    const primera = await R.listarRegistro(db('markana'), { pagina: 1 });
    expect(primera.ejecuciones).toHaveLength(50);
    expect(primera.total).toBe(52);
    const segunda = await R.listarRegistro(db('markana'), { pagina: 2 });
    expect(segunda.ejecuciones).toHaveLength(2);
    expect(new Date(primera.ejecuciones[0].iniciada_en) > new Date(segunda.ejecuciones[1].iniciada_en)).toBe(true);
    expect(primera.totales_mes).toHaveProperty('modelos_usd');
  });

  it('una ejecución que no existe responde 404', async () => {
    for (const id of ['00000000-0000-4000-8000-000000000000', 'no-es-uuid']) {
      const r = await rutaEjecucion.GET(peticion('/x'), params({ marca: 'markana', id }));
      expect(r.status).toBe(404);
      expect((await r.json()).error.codigo).toBe('EJECUCION_NO_EXISTE');
    }
  });

  it('CA3: el CSV tiene una fila por paso con todas las columnas, y no deja fórmulas', async () => {
    const id = await ejecucion('error');
    await paso(id, 'director', 0.0012);
    await paso(id, 'copywriter', 0.0034, "now() + interval '1 second'", { salida: '=HYPERLINK("http://malo")', error: 'Falló, con "comillas"', uso_respaldo: true });
    const otra = await ejecucion('ok');
    await paso(otra, 'analista', 0.001);
    const r = await rutaCsv.GET(peticion('/api/markana/registro.csv?estado=error'), params({ marca: 'markana' }));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/csv');
    expect(r.headers.get('content-disposition')).toMatch(/^attachment; filename="registro-markana-\d{4}-\d{2}-\d{2}\.csv"$/);
    const texto = (await r.text()).replace(/^﻿/, '');
    const lineas = texto.trimEnd().split('\r\n');
    expect(lineas[0].split(',')).toEqual([...R.COLUMNAS_CSV]);
    expect(lineas).toHaveLength(3);
    expect(lineas[1]).toMatch(new RegExp(`^${id},plan_semanal,error,.*,1,director,glm-5\\.3,false,ok,1200,300,0\\.00120,2500,`));
    expect(lineas[2]).toContain(',2,copywriter,glm-5.3,true,');
    expect(lineas[2]).toContain('"Falló, con ""comillas"""');
    expect(lineas[2]).toContain(`"'=HYPERLINK(""http://malo"")"`);
    expect(texto).not.toContain(',=HYPERLINK');
  });

  it('celdaCsv', () => {
    expect(R.celdaCsv(null)).toBe('');
    expect(R.celdaCsv('hola')).toBe('hola');
    expect(R.celdaCsv('a,b')).toBe('"a,b"');
    expect(R.celdaCsv('línea\notra')).toBe('"línea\notra"');
    expect(R.celdaCsv('+51 999')).toBe("'+51 999");
    expect(R.celdaCsv('-1')).toBe("'-1");
    expect(R.celdaCsv('@suma')).toBe("'@suma");
    expect(R.celdaCsv(0.5)).toBe('0.5');
    expect(R.celdaCsv(new Date('2026-12-14T12:00:00Z'))).toBe('2026-12-14T12:00:00.000Z');
  });

  it('cada marca ve solo su registro', async () => {
    await ejecucion('ok');
    await ejecucion('error', 'now()', 'plan_semanal', adminC);
    const m = await R.listarRegistro(db('markana'), { pagina: 1 });
    const c = await R.listarRegistro(db('consultora'), { pagina: 1 });
    expect(m.ejecuciones.map((e) => e.estado)).toEqual(['ok']);
    expect(c.ejecuciones.map((e) => e.estado)).toEqual(['error']);
  });
});

describe('HU-26 · Avisos', () => {
  it('enlaceDeMarca: solo rutas internas, siempre dentro de la marca', () => {
    expect(Av.enlaceDeMarca('markana', '/semana')).toBe('/markana/semana');
    expect(Av.enlaceDeMarca('markana', '/registro?ejecucion=1')).toBe('/markana/registro?ejecucion=1');
    for (const malo of [null, '', 'semana', '//malo.com', 'https://malo.com', '/\\malo.com']) {
      expect(Av.enlaceDeMarca('markana', malo)).toBeNull();
    }
  });

  it('CA1: cada tipo se guarda con su enlace a la pantalla correcta', async () => {
    const pool = db('markana');
    for (const tipo of Av.TIPOS_AVISO) await Av.avisar(pool, tipo, `Markana: aviso ${tipo}`, '/semana');
    const { avisos } = await Av.listarAvisos(pool, 'markana');
    expect(avisos.map((a) => a.tipo).sort()).toEqual([...Av.TIPOS_AVISO].sort());
    expect(avisos.every((a) => a.enlace === '/markana/semana')).toBe(true);
  });

  it('CA2: con 3 sin leer la campana muestra 3; al abrir uno queda leído y baja a 2', async () => {
    const pool = db('markana');
    await Av.avisar(pool, 'plan_listo', 'Markana: tu plan de la semana está listo, 9 piezas por revisar', '/semana');
    await Av.avisar(pool, 'error', 'Markana: el plan semanal falló.', '/registro');
    await Av.avisar(pool, 'paquete_hora', 'Markana: hora de publicar en TikTok', '/publicar');
    let d = await (await rutaAvisos.GET(peticion('/api/markana/avisos?no_leidos=true'), params({ marca: 'markana' }))).json();
    expect(d.no_leidos).toBe(3);
    expect(d.avisos).toHaveLength(3);
    const r = await rutaLeido.POST(peticion('/x', { method: 'POST' }), params({ marca: 'markana', id: d.avisos[0].id }));
    expect(r.status).toBe(200);
    d = await (await rutaAvisos.GET(peticion('/api/markana/avisos?no_leidos=true'), params({ marca: 'markana' }))).json();
    expect(d.no_leidos).toBe(2);
    expect(d.avisos).toHaveLength(2);
    d = await (await rutaAvisos.GET(peticion('/api/markana/avisos'), params({ marca: 'markana' }))).json();
    expect(d.avisos).toHaveLength(3);
    expect(d.avisos.filter((a: { leido: boolean }) => a.leido)).toHaveLength(1);
  });

  it('marcar leído un aviso que no existe responde 404', async () => {
    for (const id of ['00000000-0000-4000-8000-000000000000', 'x']) {
      const r = await rutaLeido.POST(peticion('/x', { method: 'POST' }), params({ marca: 'markana', id }));
      expect(r.status).toBe(404);
      expect((await r.json()).error.codigo).toBe('AVISO_NO_EXISTE');
    }
  });

  it('CA4: los avisos de Markana solo aparecen en el panel de Markana', async () => {
    await Av.avisar(db('markana'), 'plan_listo', 'Markana: listo', '/semana');
    const { rows } = await adminC.query(`insert into avisos (tipo, mensaje, enlace) values ('error', 'Consultora: algo', '/registro') returning id`);
    const m = await Av.listarAvisos(db('markana'), 'markana');
    expect(m.avisos.map((a) => a.mensaje)).toEqual(['Markana: listo']);
    // El id de un aviso de la consultora no existe en la base de Markana.
    const r = await rutaLeido.POST(peticion('/x', { method: 'POST' }), params({ marca: 'markana', id: rows[0].id }));
    expect(r.status).toBe(404);
    // La consultora está apagada: su API de avisos responde 423.
    const c = await rutaAvisos.GET(peticion('/api/consultora/avisos'), params({ marca: 'consultora' }));
    expect(c.status).toBe(423);
  });
});
