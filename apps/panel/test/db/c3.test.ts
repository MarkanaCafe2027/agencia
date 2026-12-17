// HU-32 (Agencia de Marketing en vivo) y el canal en vivo de HU-26 contra la base local.
// Necesita la base local corriendo (la prueba la reinicia al empezar):
//   docker compose up -d db && npm run test:db

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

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

const { fotoAgencia, detallePaso } = await import('../../lib/agencia');
const { escuchaDe, flujoEventos, NOMBRE_CONEXION } = await import('../../lib/en-vivo');
const { db, cerrarPools } = await import('../../lib/db');
const rutaEventos = await import('../../app/api/[marca]/eventos/route');
const rutaAgencia = await import('../../app/api/[marca]/agencia/route');
const rutaPaso = await import('../../app/api/[marca]/pasos/[id]/route');

const admin = (base: string) =>
  new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT), database: base, user: 'postgres', password: clave('POSTGRES_PASSWORD') });
const adminM = admin('markana');
const adminC = admin('consultora');

beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
});
afterAll(async () => {
  await adminM.end();
  await adminC.end();
  await cerrarPools();
});
beforeEach(async () => {
  for (const a of [adminM, adminC]) await a.query('truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos cascade');
});

const params = <T extends object>(p: T) => ({ params: Promise.resolve(p) });

/** Lector de un flujo SSE: junta los eventos y permite esperar uno. */
class LectorSse {
  eventos: { evento: string; datos: Record<string, unknown> }[] = [];
  cerrado = false;
  private esperas: (() => void)[] = [];
  constructor(flujo: ReadableStream<Uint8Array>) {
    void (async () => {
      const lector = flujo.getReader();
      const dec = new TextDecoder();
      let resto = '';
      for (;;) {
        const { value, done } = await lector.read().catch(() => ({ value: undefined, done: true }));
        if (done) break;
        resto += dec.decode(value, { stream: true });
        let i;
        while ((i = resto.indexOf('\n\n')) >= 0) {
          const bloque = resto.slice(0, i);
          resto = resto.slice(i + 2);
          const evento = /^event: (.+)$/m.exec(bloque)?.[1];
          const datos = /^data: (.+)$/m.exec(bloque)?.[1];
          if (evento) this.eventos.push({ evento, datos: datos ? JSON.parse(datos) : {} });
        }
        this.esperas.splice(0).forEach((f) => f());
      }
      this.cerrado = true;
      this.esperas.splice(0).forEach((f) => f());
    })();
  }
  async esperar(
    prueba: (e: { evento: string; datos: Record<string, unknown> }) => boolean,
    ms = 2000,
  ): Promise<{ evento: string; datos: Record<string, unknown> }> {
    const limite = Date.now() + ms;
    for (;;) {
      const e = this.eventos.find(prueba);
      if (e) return e;
      if (this.cerrado || Date.now() > limite) throw new Error(`No llegó el evento. Llegaron: ${JSON.stringify(this.eventos)}`);
      await new Promise<void>((ok) => {
        this.esperas.push(ok);
        setTimeout(ok, 50);
      });
    }
  }
}

const abiertos: AbortController[] = [];
afterEach(async () => {
  abiertos.splice(0).forEach((a) => a.abort());
  await new Promise((r) => setTimeout(r, 50));
});

async function conectar(marca: 'markana' | 'consultora' = 'markana') {
  const control = new AbortController();
  abiertos.push(control);
  const r = await rutaEventos.GET(new Request(`http://localhost/api/${marca}/eventos`, { signal: control.signal }), params({ marca }));
  return { r, control, lector: r.ok ? new LectorSse(r.body!) : null };
}

async function ejecucion(estado = 'en_curso', inicio = 'now()', pool = adminM): Promise<string> {
  const { rows } = await pool.query(
    `insert into ejecuciones (tipo, estado, iniciada_en, terminada_en)
     values ('plan_semanal', $1, ${inicio}, case when $1 = 'en_curso' then null else ${inicio} + interval '2 minutes' end) returning id`,
    [estado],
  );
  return rows[0].id;
}

async function paso(ejecucionId: string, agente: string, estado = 'pensando', pool = adminM, extra = ''): Promise<string> {
  const { rows } = await pool.query(
    `insert into pasos_ejecucion (ejecucion_id, agente_id, modelo_id, estado, creado_en, actualizado_en ${extra ? ', salida, error, tokens_entrada, tokens_salida, costo_usd, duracion_ms' : ''})
     select $1, a.id, m.id, $3, clock_timestamp(), clock_timestamp() ${extra}
       from agentes a, modelos_ia m where a.clave = $2 and m.model_id = 'glm-5.3' returning id`,
    [ejecucionId, agente, estado],
  );
  return rows[0].id;
}

describe('GET /api/{marca}/eventos (SSE)', () => {
  it('responde text/event-stream y saluda al conectar', async () => {
    const { r, lector } = await conectar();
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    expect(r.headers.get('cache-control')).toContain('no-cache');
    expect((await lector!.esperar((e) => e.evento === 'hola')).datos).toEqual({ marca: 'markana' });
  });

  it('CA1 y CA2: cada cambio de paso llega con la clave del agente en menos de 2 s', async () => {
    const { lector } = await conectar();
    await lector!.esperar((e) => e.evento === 'hola');
    const e = await ejecucion();
    const inicio = Date.now();
    const id = await paso(e, 'copywriter');
    const llegado = await lector!.esperar((x) => x.evento === 'paso' && x.datos.id === id);
    expect(Date.now() - inicio).toBeLessThan(2000);
    expect(llegado.datos).toEqual({ id, agente: 'copywriter', estado: 'pensando', ejecucion_id: e });
    await adminM.query(`update pasos_ejecucion set estado = 'error', error = 'Tiempo agotado' where id = $1`, [id]);
    await lector!.esperar((x) => x.evento === 'paso' && x.datos.id === id && x.datos.estado === 'error');
  });

  it('también avisa avisos nuevos (campana) y cambios de estado de una ejecución', async () => {
    const { lector } = await conectar();
    await lector!.esperar((e) => e.evento === 'hola');
    const e = await ejecucion();
    await lector!.esperar((x) => x.evento === 'ejecucion' && x.datos.id === e && x.datos.estado === 'en_curso');
    await adminM.query(`update ejecuciones set estado = 'ok', terminada_en = now() where id = $1`, [e]);
    await lector!.esperar((x) => x.evento === 'ejecucion' && x.datos.id === e && x.datos.estado === 'ok');
    const { rows } = await adminM.query(`insert into avisos (tipo, mensaje, enlace) values ('plan_listo', 'Markana: listo', '/semana') returning id`);
    expect((await lector!.esperar((x) => x.evento === 'aviso')).datos).toEqual({ id: rows[0].id, tipo: 'plan_listo' });
  });

  it('CA5: los eventos de Markana nunca llegan a la consultora (y la consultora apagada responde 423)', async () => {
    const { r } = await conectar('consultora');
    expect(r.status).toBe(423);
    // Aunque alguien escuche la base de la consultora, solo recibe lo suyo.
    const recibidos: unknown[] = [];
    const quitar = await escuchaDe('consultora').suscribir((x) => recibidos.push(x));
    const m = await conectar('markana');
    await m.lector!.esperar((e) => e.evento === 'hola');
    try {
      const e = await ejecucion();
      const id = await paso(e, 'director');
      await m.lector!.esperar((x) => x.evento === 'paso' && x.datos.id === id);
      expect(recibidos).toEqual([]);
      const c = await ejecucion('en_curso', 'now()', adminC);
      await paso(c, 'director', 'pensando', adminC);
      await new Promise((ok) => setTimeout(ok, 300));
      expect(recibidos.map((x) => (x as { tipo: string }).tipo).sort()).toEqual(['ejecucion', 'paso']);
      expect(m.lector!.eventos.filter((x) => x.datos.ejecucion_id === c || x.datos.id === c)).toEqual([]);
    } finally {
      quitar();
    }
  });

  it('una sola conexión por marca para todos los navegadores, y se cierra con el último', async () => {
    const conexiones = async () =>
      (await adminM.query(`select count(*)::int as n from pg_stat_activity where datname = 'markana' and application_name = $1`, [NOMBRE_CONEXION]))
        .rows[0].n;
    const a = await conectar();
    const b = await conectar();
    await a.lector!.esperar((e) => e.evento === 'hola');
    await b.lector!.esperar((e) => e.evento === 'hola');
    expect(escuchaDe('markana').cantidad).toBe(2);
    // La de una prueba anterior puede tardar unos milisegundos en desaparecer de pg_stat_activity.
    await expect.poll(conexiones, { timeout: 3000 }).toBe(1);
    a.control.abort();
    b.control.abort();
    await expect.poll(() => escuchaDe('markana').cantidad, { timeout: 3000 }).toBe(0);
    await expect.poll(conexiones, { timeout: 3000 }).toBe(0);
  });

  it('si se cae la conexión de la base, se vuelve a abrir sola y los eventos siguen llegando', async () => {
    const { lector } = await conectar();
    await lector!.esperar((e) => e.evento === 'hola');
    await adminM.query(`select pg_terminate_backend(pid) from pg_stat_activity where datname = 'markana' and application_name = $1`, [NOMBRE_CONEXION]);
    const e = await ejecucion();
    const limite = Date.now() + 8000;
    let id = '';
    // Hasta que reconecte (3 s), los avisos de la base se pierden; la vista los recupera pidiendo la foto.
    while (Date.now() < limite) {
      id = await paso(e, 'analista');
      try {
        await lector!.esperar((x) => x.evento === 'paso' && x.datos.id === id, 600);
        break;
      } catch {
        id = '';
      }
    }
    expect(id).not.toBe('');
  });

  it('cada conexión se cierra a su duración máxima (el navegador reconecta solo)', async () => {
    process.env.EVENTOS_DURACION_MS = '1000';
    try {
      const control = new AbortController();
      abiertos.push(control);
      const lector = new LectorSse(await flujoEventos('markana', control.signal));
      await lector.esperar((e) => e.evento === 'hola');
      const inicio = Date.now();
      while (!lector.cerrado && Date.now() - inicio < 3000) await new Promise((ok) => setTimeout(ok, 50));
      expect(lector.cerrado).toBe(true);
      expect(Date.now() - inicio).toBeLessThan(2000);
    } finally {
      delete process.env.EVENTOS_DURACION_MS;
    }
  });
});

describe('foto de la Agencia y detalle de un paso', () => {
  it('CA3: la foto trae la ejecución en curso con sus pasos en orden (así se recupera al reconectar)', async () => {
    const vieja = await ejecucion('ok', "now() - interval '1 day'");
    const enCurso = await ejecucion('en_curso', "now() - interval '1 hour'");
    await ejecucion('error', "now() - interval '10 minutes'"); // más nueva, pero ya terminó
    const p1 = await paso(enCurso, 'director', 'ok');
    const p2 = await paso(enCurso, 'investigador', 'error');
    const p3 = await paso(enCurso, 'copywriter', 'pensando');
    const r = await rutaAgencia.GET(new Request('http://localhost/api/markana/agencia'), params({ marca: 'markana' }));
    expect(r.status).toBe(200);
    const f = await r.json();
    expect(f.agentes).toHaveLength(10);
    expect(f.agentes[0]).toMatchObject({ clave: 'director', rol: 'orquestador' });
    expect(f.ejecucion).toMatchObject({ id: enCurso, estado: 'en_curso' });
    expect(f.pasos.map((p: { id: string; agente: string; estado: string }) => [p.id, p.agente, p.estado])).toEqual([
      [p1, 'director', 'ok'],
      [p2, 'investigador', 'error'],
      [p3, 'copywriter', 'pensando'],
    ]);
    expect(f.recientes).toHaveLength(3);
    expect((await fotoAgencia(db('markana'), vieja)).ejecucion!.id).toBe(vieja);
  });

  it('D177: una ejecución «en curso» de más de 100 minutos se cierra como error y no tapa a la última', async () => {
    const colgada = await ejecucion('en_curso', "now() - interval '17 hours'");
    const ultima = await ejecucion('ok', "now() - interval '5 hours'");
    const f = await fotoAgencia(db('markana'));
    expect(f.ejecucion!.id).toBe(ultima);
    expect(f.recientes.find((e) => e.id === colgada)).toMatchObject({ estado: 'error' });
    expect(f.recientes.find((e) => e.id === colgada)!.terminada_en).not.toBeNull();
  });

  it('sin ejecución en curso, muestra la última; sin ninguna, ejecucion es null', async () => {
    expect(await fotoAgencia(db('markana'))).toMatchObject({ ejecucion: null, pasos: [], recientes: [] });
    await ejecucion('ok', "now() - interval '2 days'");
    const ultima = await ejecucion('error', "now() - interval '1 day'");
    expect((await fotoAgencia(db('markana'))).ejecucion!.id).toBe(ultima);
    for (const id of ['no-es-uuid', '00000000-0000-4000-8000-000000000000']) {
      const r = await rutaAgencia.GET(new Request(`http://localhost/api/markana/agencia?ejecucion=${id}`), params({ marca: 'markana' }));
      expect(r.status).toBe(404);
      expect((await r.json()).error.codigo).toBe('EJECUCION_NO_EXISTE');
    }
  });

  it('CA2: el detalle del paso trae modelo, temperatura, tokens, costo, duración, resumen y error', async () => {
    const e = await ejecucion();
    const id = await paso(e, 'investigador', 'error', adminM, ", 'Encontré 3 tendencias.', 'El modelo no respondió a tiempo.', 900, 120, 0.0021, 4100");
    const r = await rutaPaso.GET(new Request('http://localhost/x'), params({ marca: 'markana', id }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({
      id,
      ejecucion_id: e,
      agente: 'investigador',
      agente_nombre: 'Investigador',
      modelo: 'glm-5.3',
      temperatura: 0.3,
      estado: 'error',
      tokens_entrada: 900,
      tokens_salida: 120,
      costo_usd: 0.0021,
      duracion_ms: 4100,
      resumen: 'Encontré 3 tendencias.',
      error: 'El modelo no respondió a tiempo.',
    });
    for (const malo of ['x', '00000000-0000-4000-8000-000000000000']) {
      await expect(detallePaso(db('markana'), malo)).rejects.toMatchObject({ estado: 404, codigo: 'PASO_NO_EXISTE' });
    }
  });

  it('un paso de la consultora no existe para Markana', async () => {
    const c = await ejecucion('en_curso', 'now()', adminC);
    const id = await paso(c, 'director', 'ok', adminC);
    const r = await rutaPaso.GET(new Request('http://localhost/x'), params({ marca: 'markana', id }));
    expect(r.status).toBe(404);
  });
});

// ---------- J2 (D162): medios en vivo ----------

/** Una pieza de la ejecución con un medio en `estado` (Gemini para imagen, Veo para video). */
async function piezaConMedio(ejecucionId: string, tipo: 'imagen' | 'video' | 'voz' | 'musica', estado = 'generando', pool = adminM) {
  await pool.query(
    `insert into cuentas_sociales (red, handle, publica_auto)
     select 'instagram', '@prueba', false where not exists (select 1 from cuentas_sociales)`,
  );
  const { rows: p } = await pool.query(
    `insert into piezas (ejecucion_id, cuenta_social_id, formato, idea, texto, estado)
     select $1, id, 'imagen', 'Café para tu reunión de fin de año', 'Reserva tu fecha.', 'borrador' from cuentas_sociales limit 1
     returning id`,
    [ejecucionId],
  );
  const { rows: m } = await pool.query(
    `insert into medios_generados (pieza_id, proveedor_id, tipo, rol, prompt, estado, costo_usd)
     select $1, id, $2, case $2 when 'video' then 'clip' else $2 end, 'Cup in a garden', $3, case when $3 = 'ok' then 0.039 end
       from proveedores_medios where tipo = $2 order by activo desc, clave limit 1
     returning id`,
    [p[0].id, tipo, estado],
  );
  return { piezaId: p[0].id as string, medioId: m[0].id as string };
}

describe('J2 · medios en vivo (019)', () => {
  it('avisa al crear un medio y al cambiar su estado, con la ejecución, la idea y el proveedor', async () => {
    const { lector } = await conectar();
    await lector!.esperar((e) => e.evento === 'hola');
    const e = await ejecucion();
    const inicio = Date.now();
    const { piezaId, medioId } = await piezaConMedio(e, 'imagen');
    const creado = await lector!.esperar((x) => x.evento === 'medio' && x.datos.id === medioId);
    expect(Date.now() - inicio).toBeLessThan(2000);
    expect(creado.datos).toMatchObject({
      id: medioId, pieza_id: piezaId, ejecucion_id: e, idea: 'Café para tu reunión de fin de año',
      tipo: 'imagen', rol: 'imagen', estado: 'generando', costo_usd: null, terminado_en: null,
    });
    expect(creado.datos.proveedor).toBeTruthy();

    await adminM.query(`update medios_generados set estado = 'ok', costo_usd = 0.039, archivo = 'medios/x.png' where id = $1`, [medioId]);
    const listo = await lector!.esperar((x) => x.evento === 'medio' && x.datos.id === medioId && x.datos.estado === 'ok');
    expect(listo.datos).toMatchObject({ costo_usd: 0.039 });
    expect(listo.datos.terminado_en).toBeTruthy();

    // Un cambio que no toca el estado no avisa ni mueve terminado_en.
    const { rows: antes } = await adminM.query(`select terminado_en from medios_generados where id = $1`, [medioId]);
    await adminM.query(`update medios_generados set archivo = 'medios/y.png' where id = $1`, [medioId]);
    const { rows: despues } = await adminM.query(`select terminado_en from medios_generados where id = $1`, [medioId]);
    expect(despues[0].terminado_en).toEqual(antes[0].terminado_en);
  });

  it('un error llega con su motivo y queda con la hora en que terminó', async () => {
    const { lector } = await conectar();
    await lector!.esperar((e) => e.evento === 'hola');
    const e = await ejecucion();
    const { medioId } = await piezaConMedio(e, 'video');
    await adminM.query(`update medios_generados set estado = 'error', error = 'Límite de gasto alcanzado' where id = $1`, [medioId]);
    const r = await lector!.esperar((x) => x.evento === 'medio' && x.datos.id === medioId && x.datos.estado === 'error');
    expect(r.datos).toMatchObject({ tipo: 'video', rol: 'clip', error: 'Límite de gasto alcanzado' });
    const { rows } = await adminM.query(`select terminado_en >= creado_en as bien from medios_generados where id = $1`, [medioId]);
    expect(rows[0].bien).toBe(true);
  });

  it('la foto de la Agencia trae los medios de la ejecución, con idea, proveedor, costo y horas', async () => {
    const e = await ejecucion();
    const otra = await ejecucion('ok', "now() - interval '1 day'");
    const a = await piezaConMedio(e, 'imagen', 'ok');
    const b = await piezaConMedio(e, 'musica', 'generando');
    await piezaConMedio(otra, 'voz', 'ok');
    const r = await rutaAgencia.GET(new Request('http://localhost/api/markana/agencia'), params({ marca: 'markana' }));
    const f = await r.json();
    expect(f.ejecucion.id).toBe(e);
    expect(f.medios.map((m: { id: string; tipo: string; estado: string }) => [m.id, m.tipo, m.estado])).toEqual([
      [a.medioId, 'imagen', 'ok'],
      [b.medioId, 'musica', 'generando'],
    ]);
    expect(f.medios[0]).toMatchObject({ pieza_id: a.piezaId, idea: 'Café para tu reunión de fin de año', costo_usd: 0.039 });
    expect(f.medios[0].terminado_en).toBeTruthy();
    expect(f.medios[1].terminado_en).toBeNull();
    expect((await fotoAgencia(db('markana'), otra)).medios).toHaveLength(1);
  });

  it('los medios de la consultora nunca llegan a Markana', async () => {
    const m = await conectar('markana');
    await m.lector!.esperar((e) => e.evento === 'hola');
    const c = await ejecucion('en_curso', 'now()', adminC);
    await piezaConMedio(c, 'imagen', 'generando', adminC);
    const propia = await piezaConMedio(await ejecucion(), 'imagen');
    await m.lector!.esperar((x) => x.evento === 'medio' && x.datos.id === propia.medioId);
    expect(m.lector!.eventos.filter((x) => x.evento === 'medio').map((x) => x.datos.id)).toEqual([propia.medioId]);
  });
});
