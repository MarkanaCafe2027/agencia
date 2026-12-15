// F3d (D144): Comentar el plan (HU-14) y Ajustes › Preferencias (HU-15) contra la base local, con sus
// criterios de aceptación. El worker no corre aquí: se simula el lanzamiento.
// Necesita: docker compose up -d db && npm run test:db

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
  LANZADOR: 'local',
});

const C = await import('../../lib/comentar-plan');
const Pr = await import('../../lib/preferencias');
const { db, cerrarPools } = await import('../../lib/db');
const rutaPlan = await import('../../app/api/[marca]/ejecuciones/[id]/feedback/route');
const rutaPrefs = await import('../../app/api/[marca]/preferencias/route');
const rutaPref = await import('../../app/api/[marca]/preferencias/[id]/route');

const adminM = new pg.Pool({
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT), database: 'markana', user: 'postgres', password: clave('POSTGRES_PASSWORD'),
});
const pool = () => db('markana');
const filas = async (sql: string, params: unknown[] = []) => (await adminM.query(sql, params)).rows;

beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
});
afterAll(async () => {
  await adminM.end();
  await cerrarPools();
});

let cuenta: string;
beforeEach(async () => {
  await adminM.query(`truncate montajes, medios_generados, aprobaciones, feedback, piezas, avisos, pasos_ejecucion, ejecuciones, preferencias_marca cascade`);
  const { rows } = await adminM.query(`select id from cuentas_sociales where red = 'instagram' limit 1`);
  cuenta = rows[0]?.id ?? (await adminM.query(`insert into cuentas_sociales (red, handle) values ('instagram', '@markana_cafe') returning id`)).rows[0].id;
});

async function ejecucion(tipo = 'plan_semanal'): Promise<string> {
  return (await filas(`insert into ejecuciones (tipo, estado) values ($1, 'ok') returning id`, [tipo]))[0].id;
}

/** Una pieza del plan para el martes 15 a las 12:30 + n horas. */
async function nuevaPieza(ejecucionId: string, n: number, cambios: Record<string, unknown> = {}): Promise<string> {
  const c = { estado: 'borrador', vigente: true, version: 1, pieza_padre_id: null, ...cambios };
  const { rows } = await adminM.query(
    `insert into piezas (ejecucion_id, cuenta_social_id, formato, idea, texto, programada_para, combinacion, estado, version, pieza_padre_id, vigente, motivo)
     values ($1, $2, 'imagen', $3, $4, timestamptz '2026-12-15T17:30:00Z' + make_interval(hours => $5), 'texto_imagen', $6, $7, $8, $9,
             'Una sola idea que se entiende de un vistazo.') returning id`,
    [ejecucionId, cuenta, `Idea ${n}`, `Texto ${n}. Reserva tu fecha.`, n, c.estado, c.version, c.pieza_padre_id, c.vigente],
  );
  return rows[0].id;
}

/** Un plan con 4 borradores, 1 aprobada y una alternativa ya elegida (versión 2 vigente). */
async function unPlan() {
  const plan = await ejecucion();
  const ids = [];
  for (let n = 0; n < 4; n++) ids.push(await nuevaPieza(plan, n));
  const aprobada = await nuevaPieza(plan, 4, { estado: 'aprobada' });
  const original = await nuevaPieza(plan, 5, { estado: 'descartada', vigente: false });
  const elegida = await nuevaPieza(await ejecucion('rehacer'), 5, { version: 2, pieza_padre_id: original });
  return { plan, borradores: [...ids, elegida], aprobada, original };
}

const lanzados: { tarea: string; variables: Record<string, string> }[] = [];
const lanzar = async (_m: string, tarea: string, variables: Record<string, string>) => {
  lanzados.push({ tarea, variables });
};
const comentar = (id: string, cuerpo: Record<string, unknown>, l = lanzar) => C.comentarPlan(pool(), 'markana', id, cuerpo, l);
const params = <T extends Record<string, string>>(p: T) => ({ params: Promise.resolve(p) });

describe('HU-14: Comentar el plan completo', () => {
  it('la semana encuentra el plan con sus borradores vigentes, también las alternativas elegidas', async () => {
    const { plan, borradores, aprobada, original } = await unPlan();
    const r = await C.planParaComentar(pool(), '2026-12-14');
    expect(r?.ejecucion_id).toBe(plan);
    expect(r!.piezas.map((p) => p.id)).toEqual(borradores);
    expect(r!.piezas[0]).toMatchObject({ red: 'instagram', fecha: '2026-12-15', hora: '12:30', resumen: expect.stringContaining('Texto 0') });
    expect(r!.piezas.map((p) => p.id)).not.toContain(aprobada);
    expect(r!.piezas.map((p) => p.id)).not.toContain(original);
    expect(await C.planParaComentar(pool(), '2026-12-21')).toBeNull();
    const res = await rutaPlan.GET(new Request(`http://x/api/markana/ejecuciones/${plan}/feedback`), params({ marca: 'markana', id: plan }));
    expect((await res.json()).piezas).toHaveLength(5);
  });

  it('CA1 y CA2: guarda el comentario sin pieza, deja en rehaciendo lo no excluido y lanza rehacer en modo plan', async () => {
    lanzados.length = 0;
    const { plan, borradores, aprobada } = await unPlan();
    const excluida = borradores[1];
    // La ruta lanza con el lanzador real; aquí se simula (la ruta se prueba con un 400 abajo).
    const r = await comentar(plan, { texto: 'Más videos y nada de carruseles.', excluir: [excluida] });
    expect(r.piezas).toBe(4);
    expect(lanzados).toEqual([{ tarea: 'rehacer', variables: { FEEDBACK_ID: r.feedback_id, MODO: 'plan', EJECUCION_ID: r.ejecucion_id } }]);
    expect(await filas(`select pieza_id, ejecucion_id, cambiar, alternativas, excluir, estado from feedback`)).toEqual([
      { pieza_id: null, ejecucion_id: plan, cambiar: ['todo'], alternativas: 1, excluir: [excluida], estado: 'pendiente' },
    ]);
    expect(await filas(`select tipo, estado from ejecuciones where id = $1`, [r.ejecucion_id])).toEqual([{ tipo: 'rehacer', estado: 'en_curso' }]);
    const estados = Object.fromEntries((await filas(`select id, estado from piezas`)).map((p) => [p.id, p.estado]));
    for (const id of borradores) expect(estados[id]).toBe(id === excluida ? 'borrador' : 'rehaciendo');
    expect(estados[aprobada]).toBe('aprobada');
    expect(await filas(`select count(*)::int as n from aprobaciones where accion = 'pedir_version'`)).toEqual([{ n: 4 }]);
    // Mientras se rehace no se puede volver a comentar.
    await expect(comentar(plan, { texto: 'Otra cosa distinta, por favor.' })).rejects.toMatchObject({ estado: 409, codigo: 'EN_CURSO' });
  });

  it('validaciones: texto, excluir, plan que no existe o no es plan, y sin piezas', async () => {
    const { plan, borradores } = await unPlan();
    const res = await rutaPlan.POST(
      new Request(`http://x/api/markana/ejecuciones/${plan}/feedback`, { method: 'POST', body: JSON.stringify({ texto: 'corto' }) }),
      params({ marca: 'markana', id: plan }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.codigo).toBe('TEXTO_INVALIDO');
    await expect(comentar(plan, { texto: 'Más videos, por favor.', excluir: ['no-es-id'] })).rejects.toMatchObject({ estado: 400, codigo: 'EXCLUIR_INVALIDO' });
    await expect(comentar('00000000-0000-0000-0000-000000000000', { texto: 'Más videos, por favor.' })).rejects.toMatchObject({ estado: 404, codigo: 'EJECUCION_NO_EXISTE' });
    await expect(comentar('x', { texto: 'Más videos, por favor.' })).rejects.toMatchObject({ estado: 404 });
    await expect(comentar(await ejecucion('rehacer'), { texto: 'Más videos, por favor.' })).rejects.toMatchObject({ estado: 409, codigo: 'NO_ES_PLAN' });
    await expect(comentar(plan, { texto: 'Más videos, por favor.', excluir: borradores })).rejects.toMatchObject({ estado: 409, codigo: 'SIN_PIEZAS' });
    expect(await filas(`select count(*)::int as n from feedback`)).toEqual([{ n: 0 }]);
    expect(await filas(`select count(*)::int as n from piezas where estado = 'rehaciendo'`)).toEqual([{ n: 0 }]);
  });

  it('si no se puede lanzar el worker, todo vuelve atrás y responde 500', async () => {
    const { plan } = await unPlan();
    const falla = async () => {
      throw new Error('sin worker');
    };
    await expect(comentar(plan, { texto: 'Más videos, por favor.' }, falla)).rejects.toMatchObject({ estado: 500, codigo: 'LANZAMIENTO_FALLIDO' });
    expect(await filas(`select count(*)::int as n from piezas where estado = 'rehaciendo'`)).toEqual([{ n: 0 }]);
    expect(await filas(`select estado from feedback`)).toEqual([{ estado: 'error' }]);
    // Con el feedback en error se puede volver a comentar.
    await expect(comentar(plan, { texto: 'Más videos, por favor.' })).resolves.toMatchObject({ piezas: 5 });
  });
});

describe('HU-15: Preferencias', () => {
  async function propuesta(regla: string, veces: number) {
    const ids: string[] = [];
    for (let i = 0; i < veces; i++) {
      ids.push((await filas(`insert into feedback (texto, estado) values ($1, 'listo') returning id`, [`Comentario ${i + 1} sobre emojis.`]))[0].id);
    }
    return (await filas(`insert into preferencias_marca (regla, veces, feedback_ids) values ($1, $2, $3) returning id`, [regla, veces, ids]))[0].id as string;
  }

  it('CA1: la propuesta aparece con cuántas veces se pidió y sus comentarios de origen; al activarla pasa a activas', async () => {
    const id = await propuesta('Usar menos emojis', 3);
    const res = await rutaPrefs.GET(new Request('http://x/api/markana/preferencias'), params({ marca: 'markana' }));
    const l = await res.json();
    expect(l.activas).toEqual([]);
    expect(l.max_activas).toBe(20);
    expect(l.propuestas).toHaveLength(1);
    expect(l.propuestas[0]).toMatchObject({ id, regla: 'Usar menos emojis', origen: 'feedback', veces: 3, activa: false });
    expect(l.propuestas[0].comentarios.map((c: { texto: string }) => c.texto)).toEqual([
      'Comentario 1 sobre emojis.', 'Comentario 2 sobre emojis.', 'Comentario 3 sobre emojis.',
    ]);

    const patch = await rutaPref.PATCH(
      new Request(`http://x/api/markana/preferencias/${id}`, { method: 'PATCH', body: JSON.stringify({ activa: true }) }),
      params({ marca: 'markana', id }),
    );
    expect(patch.status).toBe(200);
    expect(await patch.json()).toMatchObject({ id, activa: true });
    expect((await Pr.listarPreferencias(pool())).activas.map((p) => p.id)).toEqual([id]);
    // CA3: desactivar.
    await Pr.cambiarPreferencia(pool(), id, { activa: false });
    expect((await Pr.listarPreferencias(pool())).activas).toEqual([]);
  });

  it('agregar a mano, editar el texto y borrar; repetidas y reglas cortas no', async () => {
    const res = await rutaPrefs.POST(
      new Request('http://x/api/markana/preferencias', { method: 'POST', body: JSON.stringify({ regla: '  Nunca fondos oscuros ' }) }),
      params({ marca: 'markana' }),
    );
    expect(res.status).toBe(201);
    const nueva = await res.json();
    expect(nueva).toMatchObject({ regla: 'Nunca fondos oscuros', origen: 'manual', activa: true, veces: 1, comentarios: [] });
    await expect(Pr.crearPreferencia(pool(), { regla: 'nunca fondos oscuros' })).rejects.toMatchObject({ estado: 409, codigo: 'PREFERENCIA_REPETIDA' });
    await expect(Pr.crearPreferencia(pool(), { regla: 'Ok' })).rejects.toMatchObject({ estado: 400, codigo: 'REGLA_INVALIDA' });
    expect(await Pr.cambiarPreferencia(pool(), nueva.id, { regla: 'Nunca fondos oscuros ni de noche' })).toMatchObject({ regla: 'Nunca fondos oscuros ni de noche' });
    await expect(Pr.cambiarPreferencia(pool(), nueva.id, {})).rejects.toMatchObject({ estado: 400, codigo: 'DATOS_INVALIDOS' });
    await expect(Pr.cambiarPreferencia(pool(), nueva.id, { activa: 'si' })).rejects.toMatchObject({ estado: 400 });
    const del = await rutaPref.DELETE(new Request(`http://x/api/markana/preferencias/${nueva.id}`, { method: 'DELETE' }), params({ marca: 'markana', id: nueva.id }));
    expect(await del.json()).toEqual({ borrada: nueva.id });
    await expect(Pr.borrarPreferencia(pool(), nueva.id)).rejects.toMatchObject({ estado: 404, codigo: 'PREFERENCIA_NO_EXISTE' });
    await expect(Pr.cambiarPreferencia(pool(), 'x', { activa: true })).rejects.toMatchObject({ estado: 404 });
  });

  it('CA4: con 20 activas no se activa ni se agrega otra (409 MAX_PREFERENCIAS)', async () => {
    for (let i = 1; i <= 20; i++) await Pr.crearPreferencia(pool(), { regla: `Regla número ${i}` });
    const id = await propuesta('Usar menos emojis', 3);
    await expect(Pr.cambiarPreferencia(pool(), id, { activa: true })).rejects.toMatchObject({ estado: 409, codigo: 'MAX_PREFERENCIAS' });
    await expect(Pr.crearPreferencia(pool(), { regla: 'Una más, la 21' })).rejects.toMatchObject({ estado: 409, codigo: 'MAX_PREFERENCIAS' });
    // Una ya activa sí se puede editar.
    const [activa] = (await Pr.listarPreferencias(pool())).activas;
    await expect(Pr.cambiarPreferencia(pool(), activa.id, { regla: 'Regla editada', activa: true })).resolves.toMatchObject({ regla: 'Regla editada' });
    await Pr.cambiarPreferencia(pool(), activa.id, { activa: false });
    await expect(Pr.cambiarPreferencia(pool(), id, { activa: true })).resolves.toMatchObject({ activa: true });
  });
});
