// F3c (D143): Pedir alternativas (HU-12) y Elegir entre alternativas (HU-13) contra la base local,
// con sus criterios de aceptación. El worker no corre aquí: sus alternativas se insertan a mano
// como las deja la tarea rehacer. Necesita: docker compose up -d db && npm run test:db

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

const A = await import('../../lib/alternativas');
const P = await import('../../lib/piezas');
const { datosInicio } = await import('../../lib/inicio');
const { db, cerrarPools } = await import('../../lib/db');
const rutaFeedback = await import('../../app/api/[marca]/piezas/[id]/feedback/route');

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

const AHORA = new Date('2026-12-14T12:00:00Z');
const MANANA = '2026-12-15T17:30:00Z';
let cuenta: string;

beforeEach(async () => {
  await adminM.query(`truncate montajes, medios_generados, aprobaciones, feedback, piezas, avisos, pasos_ejecucion, ejecuciones cascade`);
  await adminM.query(`update medios_config set limite_mensual_usd = 10`);
  const { rows } = await adminM.query(`select id from cuentas_sociales where red = 'instagram' limit 1`);
  cuenta = rows[0]?.id ?? (await adminM.query(`insert into cuentas_sociales (red, handle) values ('instagram', '@markana_cafe') returning id`)).rows[0].id;
});

async function nuevaPieza(cambios: Record<string, unknown> = {}): Promise<string> {
  const c = { combinacion: 'texto_imagen', estado: 'borrador', texto: 'Tu reunión merece un buen café. Reserva tu fecha.', version: 1, pieza_padre_id: null, vigente: true, ...cambios };
  const { rows } = await adminM.query(
    `insert into piezas (cuenta_social_id, formato, idea, texto, programada_para, combinacion, estado, version, pieza_padre_id, vigente, cambio, motivo)
     values ($1, 'imagen', 'Idea', $2, $3, $4, $5, $6, $7, $8, $9, 'Una sola idea que se entiende de un vistazo.') returning id`,
    [cuenta, c.texto, MANANA, c.combinacion, c.estado, c.version, c.pieza_padre_id, c.vigente, (c as any).cambio ?? null],
  );
  return rows[0].id;
}

/** Una ronda ya procesada: el feedback y sus alternativas como las deja el worker. */
async function rondaHecha(originalId: string, texto: string, n = 2, ronda = 1, version = 2) {
  const [e] = await filas(`insert into ejecuciones (tipo, estado) values ('rehacer', 'ok') returning id`);
  await adminM.query(
    `insert into feedback (pieza_id, ejecucion_id, texto, cambiar, alternativas, ronda, estado) values ($1, $2, $3, '{texto}', $4, $5, 'listo')`,
    [originalId, e.id, texto, n, ronda],
  );
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const id = await nuevaPieza({ texto: `Alternativa ${i + 1}. Reserva tu fecha.`, version, pieza_padre_id: originalId, vigente: false, cambio: `Cambio ${i + 1}` });
    await adminM.query(`update piezas set ejecucion_id = $2 where id = $1`, [id, e.id]);
    ids.push(id);
  }
  return ids;
}

const lanzados: { tarea: string; variables: Record<string, string> }[] = [];
const lanzar = async (_m: string, tarea: string, variables: Record<string, string>) => {
  lanzados.push({ tarea, variables });
};
const pedir = (id: string, cuerpo: Record<string, unknown>, l = lanzar) => A.pedirAlternativas(pool(), 'markana', id, cuerpo, l);

describe('HU-12: Pedir alternativas', () => {
  it('guarda el feedback, deja la pieza en rehaciendo y lanza rehacer con FEEDBACK_ID y MODO', async () => {
    lanzados.length = 0;
    const id = await nuevaPieza();
    const r = await pedir(id, { texto: 'Muy formal. Más cercano y sin voz, solo música.', cambiar: ['texto'], alternativas: 2 });
    expect(r.ronda).toBe(1);
    expect(lanzados).toEqual([{ tarea: 'rehacer', variables: { FEEDBACK_ID: r.feedback_id, MODO: 'rehacer' } }]);
    expect(await filas(`select pieza_id, ejecucion_id, cambiar, alternativas, ronda, estado from feedback`)).toEqual([
      { pieza_id: id, ejecucion_id: r.ejecucion_id, cambiar: ['texto'], alternativas: 2, ronda: 1, estado: 'pendiente' },
    ]);
    expect(await filas(`select tipo, estado from ejecuciones`)).toEqual([{ tipo: 'rehacer', estado: 'en_curso' }]);
    expect(await filas(`select estado from piezas where id = $1`, [id])).toEqual([{ estado: 'rehaciendo' }]);
    expect(await filas(`select accion, comentario from aprobaciones`)).toEqual([
      { accion: 'pedir_version', comentario: 'Muy formal. Más cercano y sin voz, solo música.' },
    ]);
    // Sin casillas marcadas se guarda «todo».
    const otra = await nuevaPieza();
    await pedir(otra, { texto: 'No me convence nada de esto.' });
    expect(await filas(`select cambiar, alternativas from feedback where pieza_id = $1`, [otra])).toEqual([{ cambiar: ['todo'], alternativas: 2 }]);
  });

  it('CA1 y validaciones: comentario corto, casillas que no aplican y cantidad fuera de rango → 400', async () => {
    const id = await nuevaPieza();
    const res = await rutaFeedback.POST(
      new Request(`http://x/api/markana/piezas/${id}/feedback`, { method: 'POST', body: JSON.stringify({ texto: 'corto' }) }),
      { params: Promise.resolve({ marca: 'markana', id }) },
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.codigo).toBe('TEXTO_INVALIDO');
    await expect(pedir(id, { texto: 'Más cercano, por favor.', cambiar: ['audio'] })).rejects.toMatchObject({ estado: 400, codigo: 'CAMBIAR_INVALIDO' });
    await expect(pedir(id, { texto: 'Más cercano, por favor.', cambiar: ['logo'] })).rejects.toMatchObject({ codigo: 'CAMBIAR_INVALIDO' });
    await expect(pedir(id, { texto: 'Más cercano, por favor.', alternativas: 4 })).rejects.toMatchObject({ codigo: 'ALTERNATIVAS_INVALIDAS' });
    expect(await filas(`select count(*)::int as n from feedback`)).toEqual([{ n: 0 }]);
  });

  it('solo aplican las casillas de la combinación', async () => {
    expect((await A.datosFeedback(pool(), await nuevaPieza())).costo.cambiables).toEqual(['texto', 'imagen', 'formato', 'red', 'horario']);
    const video = await A.datosFeedback(pool(), await nuevaPieza({ combinacion: 'texto_video' }));
    expect(video.costo.cambiables).toEqual(['texto', 'video', 'audio', 'formato', 'red', 'horario']);
    expect(video).toMatchObject({ ronda: 1, max_rondas: 3, bloqueo: null });
  });

  it('otros estados, alternativas sin elegir y una versión no vigente → 409', async () => {
    const aprobada = await nuevaPieza({ estado: 'aprobada' });
    await expect(pedir(aprobada, { texto: 'Más cercano, por favor.' })).rejects.toMatchObject({ estado: 409, codigo: 'ESTADO_INVALIDO' });
    const original = await nuevaPieza();
    const [alt] = await rondaHecha(original, 'Más cercano.');
    await expect(pedir(original, { texto: 'Otra ronda, por favor.' })).rejects.toMatchObject({ codigo: 'ALTERNATIVAS_PENDIENTES' });
    await expect(pedir(alt, { texto: 'Otra ronda, por favor.' })).rejects.toMatchObject({ codigo: 'NO_VIGENTE' });
  });

  it('CA5: en la ronda 4 responde MAX_RONDAS con el mensaje de editar a mano', async () => {
    const v1 = await nuevaPieza();
    const [v2] = await rondaHecha(v1, 'Ronda uno.', 1, 1, 2);
    await A.elegir(pool(), v1, { alternativa_id: v2 });
    const [v3] = await rondaHecha(v2, 'Ronda dos.', 1, 2, 3);
    await A.elegir(pool(), v2, { alternativa_id: v3 });
    expect((await A.datosFeedback(pool(), v3)).ronda).toBe(3);
    const [v4] = await rondaHecha(v3, 'Ronda tres.', 1, 3, 4);
    await A.elegir(pool(), v3, { alternativa_id: v4 });
    const datos = await A.datosFeedback(pool(), v4);
    expect(datos.bloqueo).toEqual({ codigo: 'MAX_RONDAS', mensaje: 'Ya pediste 3 rondas. Edítala a mano o descártala' });
    await expect(pedir(v4, { texto: 'Una cuarta ronda, por favor.' })).rejects.toMatchObject({ estado: 409, codigo: 'MAX_RONDAS' });
    // El motivo de Descartar también va a feedback, pero no cuenta como ronda.
    const otra = await nuevaPieza();
    await P.descartar(pool(), otra, { motivo: 'No me gusta este enfoque.' });
    await P.recuperar(pool(), otra);
    expect((await A.datosFeedback(pool(), otra)).ronda).toBe(1);
  });

  it('con el límite de gasto alcanzado no se pide imagen (409 LIMITE_GASTO), pero sí texto', async () => {
    await adminM.query(`update medios_config set limite_mensual_usd = 0`);
    const id = await nuevaPieza();
    await expect(pedir(id, { texto: 'Otra imagen, más luminosa.', cambiar: ['imagen'] })).rejects.toMatchObject({ estado: 409, codigo: 'LIMITE_GASTO' });
    await expect(pedir(id, { texto: 'Otra imagen, más luminosa.' })).rejects.toMatchObject({ codigo: 'LIMITE_GASTO' });
    expect((await pedir(id, { texto: 'Solo el texto, más cercano.', cambiar: ['texto'] })).ronda).toBe(1);
  });

  it('si el worker no responde, deshace: pieza en borrador, feedback y ejecución en error (500)', async () => {
    const id = await nuevaPieza();
    const falla = async () => {
      throw new Error('ECONNREFUSED');
    };
    await expect(pedir(id, { texto: 'Más cercano, por favor.' }, falla)).rejects.toMatchObject({ estado: 500, codigo: 'LANZAMIENTO_FALLIDO' });
    expect(await filas(`select estado from piezas where id = $1`, [id])).toEqual([{ estado: 'borrador' }]);
    expect(await filas(`select estado from feedback`)).toEqual([{ estado: 'error' }]);
    expect(await filas(`select estado from ejecuciones`)).toEqual([{ estado: 'error' }]);
  });
});

describe('HU-13: Elegir entre alternativas', () => {
  it('CA1: Usar esta en la segunda → queda en borrador y vigente; la original y la otra, descartadas', async () => {
    const original = await nuevaPieza();
    const [a1, a2] = await rondaHecha(original, 'Más cercano.');
    const r = await A.elegir(pool(), original, { alternativa_id: a2 });
    expect(r).toMatchObject({ elegida: a2, estado: 'borrador' });
    const estados = await filas(`select id, estado, vigente from piezas order by version, creada_en`);
    expect(estados).toEqual([
      { id: original, estado: 'descartada', vigente: false },
      { id: a1, estado: 'descartada', vigente: false },
      { id: a2, estado: 'borrador', vigente: true },
    ]);
    expect(await filas(`select count(*)::int as n from aprobaciones where accion = 'descartar' and comentario = 'Elegiste otra versión'`)).toEqual([{ n: 2 }]);
    // Ya no hay nada que elegir.
    await expect(A.elegir(pool(), original, { alternativa_id: a1 })).rejects.toMatchObject({ estado: 409 });
  });

  it('CA2: Usar y aprobar → aprobada con su fila en aprobaciones; elegir la original también vale', async () => {
    const original = await nuevaPieza();
    const [a1] = await rondaHecha(original, 'Más cercano.');
    await A.elegir(pool(), original, { alternativa_id: a1, aprobar: true }, AHORA);
    expect(await filas(`select estado, vigente from piezas where id = $1`, [a1])).toEqual([{ estado: 'aprobada', vigente: true }]);
    expect(await filas(`select accion, comentario from aprobaciones where pieza_id = $1`, [a1])).toEqual([
      { accion: 'aprobar', comentario: 'Elegida entre alternativas' },
    ]);

    const otra = await nuevaPieza();
    const alts = await rondaHecha(otra, 'Más corto.');
    await A.elegir(pool(), otra, { alternativa_id: otra });
    expect(await filas(`select estado, vigente from piezas where id = $1`, [otra])).toEqual([{ estado: 'borrador', vigente: true }]);
    expect(await filas(`select distinct estado, vigente from piezas where id = any($1::uuid[])`, [alts])).toEqual([{ estado: 'descartada', vigente: false }]);
    await expect(A.elegir(pool(), otra, { alternativa_id: 'nada' })).rejects.toMatchObject({ estado: 400 });
  });

  it('CA3: el historial con 2 rondas muestra las 2 con sus comentarios en orden', async () => {
    const v1 = await nuevaPieza();
    const [v2] = await rondaHecha(v1, 'Sin emojis.', 2, 1, 2);
    await A.elegir(pool(), v1, { alternativa_id: v2 });
    const ronda2 = await rondaHecha(v2, 'Más corto.', 1, 2, 3);
    const datos = await A.versiones(pool(), ronda2[0]);
    expect(datos.raiz_id).toBe(v1);
    expect(datos.vigente_id).toBe(v2);
    expect(datos.rondas.map((r) => [r.ronda, r.texto, r.original_id, r.alternativas.length])).toEqual([
      [1, 'Sin emojis.', v1, 2],
      [2, 'Más corto.', v2, 1],
    ]);
    expect(datos.pendiente).toEqual({ original_id: v2, alternativas: ronda2, ronda: 2 });
    expect(datos.piezas.map((p) => p.version)).toEqual([1, 2, 2, 3]);
  });

  it('CA4: Semana, Aprobar todo e Inicio solo ven la versión vigente; una alternativa sin elegir no se aprueba sola', async () => {
    const original = await nuevaPieza();
    const [a1] = await rondaHecha(original, 'Más cercano.');
    const sem = await P.semana(pool(), '2026-12-14');
    expect(sem.dias.flatMap((d) => d.piezas).map((p) => p.id)).toEqual([original]);
    await expect(P.aprobar(pool(), a1, {}, AHORA)).rejects.toMatchObject({ estado: 409, codigo: 'NO_VIGENTE' });
    const detalle = await P.detallePieza(pool(), a1, AHORA);
    expect(detalle).toMatchObject({ vigente: false, version: 2, cambio: 'Cambio 1', comparar_con: original });
    expect(Object.values(detalle.acciones).some(Boolean)).toBe(false);
    expect(await P.detallePieza(pool(), original, AHORA)).toMatchObject({ alternativas_pendientes: 2, acciones: { pedir_alternativas: false } });

    expect((await datosInicio(pool(), 'markana', AHORA)).por_revisar).toBe(1);
    const lote = await P.aprobarLote(pool(), { desde: '2026-12-14', hasta: '2026-12-20' }, AHORA);
    expect(lote.aprobadas).toBe(1);
    expect(await filas(`select estado from piezas where id = $1`, [a1])).toEqual([{ estado: 'borrador' }]);
  });
});
