// HU-05, HU-06, HU-08, HU-09, HU-10 y HU-11 contra la base local, con sus criterios de aceptación.
// Necesita la base local corriendo (la prueba la reinicia al empezar):
//   docker compose up -d db && npm run test:db

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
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

const P = await import('../../lib/piezas');
const { mensajeLote } = await import('../../lib/lote');
const { generarPlan, hayPlanEnCurso } = await import('../../lib/ejecuciones');
const { db, cerrarPools } = await import('../../lib/db');
const rutaPieza = await import('../../app/api/[marca]/piezas/[id]/route');
const rutaAccion = await import('../../app/api/[marca]/piezas/[id]/[accion]/route');
const rutaEjecuciones = await import('../../app/api/[marca]/ejecuciones/route');
const { redesParaPlan } = await import('../../lib/redes-plan');
const rutaSemana = await import('../../app/api/[marca]/semana/route');

/** Lunes 14 de diciembre de 2026, 7:00 en Lima. */
const AHORA = new Date('2026-12-14T12:00:00Z');
const LUNES = '2026-12-14';

const admin = new pg.Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: 'markana',
  user: 'postgres',
  password: clave('POSTGRES_PASSWORD'),
});
const panel = () => db('markana');

beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
});
afterAll(async () => {
  await admin.end();
  await cerrarPools();
});

let ig: string;
beforeEach(async () => {
  await admin.query('drop table if exists reglas_estilo, feedback, fechas_clave');
  await admin.query('drop trigger if exists falla_aprobacion on aprobaciones');
  await admin.query('truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos, cuentas_sociales cascade');
  const { rows } = await admin.query(
    `insert into cuentas_sociales (red, handle, publica_auto) values
       ('instagram', '@markana_cafe', true), ('facebook', 'Markana Café', true),
       ('google_business', 'Markana Café', false), ('tiktok', '@markana_cafe', true)
     returning id, red`,
  );
  ig = rows.find((r) => r.red === 'instagram').id;
  await admin.query(`update cuentas_sociales set activa = false where red = 'tiktok'`);
});

const TEXTO = 'Un buen café donde estés. Arma tu evento con nosotros.\n\n#MarkanaCafe #CoffeeCart';

async function pieza(estado: string, programada: string, texto: string = TEXTO, cuenta = ig): Promise<string> {
  const { rows } = await admin.query(
    `insert into piezas (cuenta_social_id, formato, estado, programada_para, texto) values ($1, 'post', $2, $3, $4) returning id`,
    [cuenta, estado, programada, texto],
  );
  return rows[0].id;
}

const estadoDe = async (id: string) => (await admin.query('select estado from piezas where id = $1', [id])).rows[0].estado;
const acciones = async (id: string) =>
  (await admin.query('select accion, comentario from aprobaciones where pieza_id = $1 order by creada_en', [id])).rows;
const rechaza = (p: Promise<unknown>, estado: number, codigo: string) => expect(p).rejects.toMatchObject({ estado, codigo });

/** Reglas de estilo de prueba, como las dejará 005_medios.sql (Paso 8). */
async function reglasDePrueba(maxEmojis = 3) {
  await admin.query(`create table reglas_estilo (tipo text, valor text, activa boolean default true)`);
  await admin.query(
    `insert into reglas_estilo (tipo, valor) values ('max_emojis', $1), ('max_hashtags', '3'), ('max_exclamaciones', '1'),
       ('frase_prohibida', 'descubre'), ('frase_prohibida', 'súper promo')`,
    [String(maxEmojis)],
  );
  await admin.query('grant select on reglas_estilo to panel_markana');
}

describe('HU-06 · Semana', () => {
  it('CA1: 8 piezas, cada una en su día y ordenadas por hora', async () => {
    const horas = [
      '2026-12-15T23:00:00Z', '2026-12-15T14:00:00Z', '2026-12-16T15:00:00Z', '2026-12-17T15:00:00Z',
      '2026-12-18T15:00:00Z', '2026-12-19T22:00:00Z', '2026-12-19T13:00:00Z', '2026-12-20T15:00:00Z',
    ];
    for (const h of horas) await pieza('borrador', h);
    const s = await P.semana(panel(), LUNES);
    expect(s.dias.map((d) => d.fecha)).toEqual([
      '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20',
    ]);
    expect(s.dias.map((d) => d.piezas.length)).toEqual([0, 2, 1, 1, 1, 2, 1]);
    expect(s.dias[1].piezas.map((p) => p.hora)).toEqual(['09:00', '18:00']);
    expect(s.dias[5].piezas.map((p) => p.hora)).toEqual(['08:00', '17:00']);
    expect(s.dias[1].piezas[0]).toMatchObject({ red: 'instagram', estado: 'borrador', alerta: null, combinacion: null });
    expect(s.dias[1].piezas[0].resumen.length).toBeLessThanOrEqual(40);
  });

  it('CA2: el filtro estado=borrador deja solo borradores', async () => {
    await pieza('borrador', '2026-12-15T15:00:00Z');
    await pieza('aprobada', '2026-12-16T15:00:00Z');
    const s = await P.semana(panel(), LUNES, P.leerFiltros(new URLSearchParams('estado=borrador')));
    expect(s.dias.flatMap((d) => d.piezas.map((p) => p.estado))).toEqual(['borrador']);
    expect(() => P.leerFiltros(new URLSearchParams('estado=otro'))).toThrow(/no existe/);
  });

  it('CA3: una pieza a las 23:30 de Lima queda en ese día y no en el siguiente', async () => {
    await pieza('borrador', '2026-12-17T04:30:00Z'); // miércoles 16, 23:30 en Lima
    const s = await P.semana(panel(), LUNES);
    expect(s.dias.find((d) => d.fecha === '2026-12-16')!.piezas.map((p) => p.hora)).toEqual(['23:30']);
    expect(s.dias.find((d) => d.fecha === '2026-12-17')!.piezas).toHaveLength(0);
  });

  it('marca la alerta de estilo y muestra las fechas clave del período', async () => {
    await reglasDePrueba();
    await pieza('borrador', '2026-12-15T15:00:00Z', 'Descubre nuestro café.');
    await admin.query(`create table fechas_clave (fecha date, nombre text, relevancia int default 3)`);
    await admin.query(`insert into fechas_clave values ('2026-12-25', 'Navidad', 5), ('2026-12-15', 'Día de prueba', 3)`);
    await admin.query('grant select on fechas_clave to panel_markana');
    const s = await P.semana(panel(), LUNES);
    expect(s.dias[1].piezas[0].alerta).toBe('Usa la frase prohibida "descubre".');
    expect(s.dias[1].fechas_clave).toEqual(['Día de prueba']);
  });

  it('GET /api/markana/semana con una fecha inválida responde 400', async () => {
    const r = await rutaSemana.GET(new Request('http://panel/api/markana/semana?desde=2026-13-01'), {
      params: Promise.resolve({ marca: 'markana' }),
    });
    expect(r.status).toBe(400);
    expect((await r.json()).error.codigo).toBe('FECHA_INVALIDA');
  });
});

describe('HU-07 · Combinación, red y motivo', () => {
  async function conContexto(id: string, cambios: Record<string, unknown> = {}) {
    const v = {
      combinacion: 'texto_imagen',
      formato: 'imagen',
      motivo: 'Una imagen clara para familias que celebran en casa.',
      contexto: { tipo: 'distrito', referencia: 'Miraflores', distritos: ['Miraflores', 'Surco'] },
      objetivo: 'reservas',
      redes_extra: [{ red: 'facebook', formato: 'imagen', texto: 'Tu reunión en casa, con café al momento.' }],
      ...cambios,
    };
    await admin.query(
      `update piezas set combinacion = $2, formato = $3, motivo = $4, contexto = $5, objetivo = $6, redes_extra = $7 where id = $1`,
      [id, v.combinacion, v.formato, v.motivo, JSON.stringify(v.contexto), v.objetivo, JSON.stringify(v.redes_extra)],
    );
  }

  it('la semana trae la combinación de cada pieza', async () => {
    const id = await pieza('borrador', '2026-12-15T15:00:00Z');
    await conContexto(id, { combinacion: 'texto_carrusel', formato: 'carrusel' });
    const s = await P.semana(panel(), LUNES);
    expect(s.dias[1].piezas[0].combinacion).toBe('texto_carrusel');
  });

  it('CA1 y CA3: el detalle trae combinación, motivo, contexto, objetivo y una entrada por red extra', async () => {
    const id = await pieza('borrador', '2026-12-15T15:00:00Z');
    await conContexto(id);
    const d = await P.detallePieza(panel(), id, AHORA);
    expect(d).toMatchObject({
      combinacion: 'texto_imagen',
      red: 'instagram',
      motivo: 'Una imagen clara para familias que celebran en casa.',
      contexto: { tipo: 'distrito', referencia: 'Miraflores', distritos: ['Miraflores', 'Surco'] },
      objetivo: 'reservas',
      redes_extra: [{ red: 'facebook', formato: 'imagen', texto: 'Tu reunión en casa, con café al momento.' }],
      aviso_formato: null,
    });
  });

  it('CA5: pasar una imagen 4:5 a TikTok guarda la red nueva y el detalle avisa del formato', async () => {
    await admin.query(`update cuentas_sociales set activa = true where red = 'tiktok'`);
    const id = await pieza('borrador', '2026-12-15T15:00:00Z');
    await conContexto(id);
    await P.editar(panel(), id, { red: 'tiktok' }, AHORA);
    const d = await P.detallePieza(panel(), id, AHORA);
    expect(d.red).toBe('tiktok');
    expect(d.aviso_formato).toMatch(/^TikTok pide un medio vertical 9:16 y esta pieza es imagen 4:5\..*pide alternativas/);
  });
});

describe('HU-08 · Aprobar', () => {
  it('CA1: un borrador con hora futura pasa a aprobada y deja una fila en aprobaciones', async () => {
    const id = await pieza('borrador', '2026-12-16T15:00:00Z');
    const d = await P.aprobar(panel(), id, {}, AHORA);
    expect(d.estado).toBe('aprobada');
    expect(await acciones(id)).toEqual([{ accion: 'aprobar', comentario: null }]);
  });

  it('CA2: con la hora vencida pide una hora nueva; con la hora nueva, aprueba', async () => {
    const id = await pieza('borrador', '2026-12-14T11:00:00Z');
    await rechaza(P.aprobar(panel(), id, {}, AHORA), 400, 'HORA_VENCIDA');
    expect(await estadoDe(id)).toBe('borrador');
    await rechaza(P.aprobar(panel(), id, { programada_para: '2026-12-14T11:30:00Z' }, AHORA), 400, 'HORA_PASADA');
    const d = await P.aprobar(panel(), id, { programada_para: '2026-12-14T12:30:00Z' }, AHORA);
    expect(d).toMatchObject({ estado: 'aprobada', programada_para: '2026-12-14T12:30:00.000Z' });
  });

  it('CA3: aprobar una publicada responde 409 ESTADO_INVALIDO', async () => {
    const id = await pieza('publicada', '2026-12-13T15:00:00Z');
    await rechaza(P.aprobar(panel(), id, {}, AHORA), 409, 'ESTADO_INVALIDO');
    expect(await acciones(id)).toEqual([]);
  });

  it('CA4: una aprobada para dentro de 1 hora vuelve a borrador; a menos de 5 minutos, no', async () => {
    const id = await pieza('aprobada', '2026-12-14T13:00:00Z');
    expect((await P.volverABorrador(panel(), id, AHORA)).estado).toBe('borrador');
    expect(await acciones(id)).toEqual([{ accion: 'volver_a_borrador', comentario: null }]);
    const tarde = await pieza('aprobada', '2026-12-14T12:04:00Z');
    await rechaza(P.volverABorrador(panel(), tarde, AHORA), 409, 'ESTADO_INVALIDO');
  });

  it('una pieza que no existe responde 404 y una acción que no existe también', async () => {
    await rechaza(P.aprobar(panel(), '00000000-0000-0000-0000-000000000000', {}, AHORA), 404, 'PIEZA_NO_EXISTE');
    await rechaza(P.aprobar(panel(), 'no-es-un-id', {}, AHORA), 404, 'PIEZA_NO_EXISTE');
    const id = await pieza('borrador', '2030-01-01T15:00:00Z');
    const r = await rutaAccion.POST(new Request('http://panel/x', { method: 'POST' }), {
      params: Promise.resolve({ marca: 'markana', id, accion: 'borrar' }),
    });
    expect(r.status).toBe(404);
  });

  it('POST /api/markana/piezas/{id}/aprobar responde 200 con la pieza', async () => {
    const id = await pieza('borrador', '2030-01-01T15:00:00Z');
    const r = await rutaAccion.POST(new Request('http://panel/x', { method: 'POST' }), {
      params: Promise.resolve({ marca: 'markana', id, accion: 'aprobar' }),
    });
    expect(r.status).toBe(200);
    expect((await r.json()).estado).toBe('aprobada');
  });
});

describe('HU-09 · Aprobar todo', () => {
  it('CA1: de 6 borradores, 2 con alerta, se aprueban 4', async () => {
    await reglasDePrueba();
    for (let i = 0; i < 4; i++) await pieza('borrador', `2026-12-1${5 + i}T15:00:00Z`);
    await pieza('borrador', '2026-12-19T15:00:00Z', 'Súper promo de café.');
    await pieza('borrador', '2026-12-20T15:00:00Z', 'Hola!! Qué tal!');
    const r = await P.aprobarLote(panel(), { desde: LUNES, hasta: '2026-12-20' }, AHORA);
    expect(r.aprobadas).toBe(4);
    expect(r.omitidas).toHaveLength(2);
    expect(mensajeLote(r)).toBe('4 aprobadas, 2 con alertas por revisar');
    expect((await admin.query(`select count(*)::int as n from aprobaciones where accion = 'aprobar'`)).rows[0].n).toBe(4);
  });

  it('CA2: una pieza con la hora pasada queda omitida con motivo "hora vencida"', async () => {
    const vencida = await pieza('borrador', '2026-12-14T11:00:00Z');
    await pieza('borrador', '2026-12-15T15:00:00Z');
    const r = await P.aprobarLote(panel(), { desde: LUNES, hasta: '2026-12-20' }, AHORA);
    expect(r).toEqual({ aprobadas: 1, omitidas: [{ id: vencida, motivo: 'hora vencida' }] });
  });

  it('CA3: si una aprobación falla, no se aprueba ninguna', async () => {
    const a = await pieza('borrador', '2026-12-15T15:00:00Z');
    const b = await pieza('borrador', '2026-12-16T15:00:00Z');
    await admin.query(`create or replace function fallar() returns trigger language plpgsql as $$
      begin if new.pieza_id = '${b}' then raise exception 'falla de prueba'; end if; return new; end $$`);
    await admin.query(`create trigger falla_aprobacion before insert on aprobaciones for each row execute function fallar()`);
    await expect(P.aprobarLote(panel(), { desde: LUNES, hasta: '2026-12-20' }, AHORA)).rejects.toThrow();
    expect([await estadoDe(a), await estadoDe(b)]).toEqual(['borrador', 'borrador']);
  });

  it('un rango inválido responde 400', async () => {
    await rechaza(P.aprobarLote(panel(), { desde: '2026-12-20', hasta: LUNES }, AHORA), 400, 'RANGO_INVALIDO');
  });
});

describe('HU-10 · Editar', () => {
  it('CA1: 4 emojis con máximo 3 responde 400 ESTILO y no guarda', async () => {
    await reglasDePrueba(3);
    const id = await pieza('borrador', '2026-12-16T15:00:00Z');
    const p = P.editar(panel(), id, { texto: 'Café ☕ frío 🧊 rico 😋 ya 🎉' }, AHORA);
    await expect(p).rejects.toMatchObject({ estado: 400, codigo: 'ESTILO' });
    await expect(p).rejects.toThrow('Tiene 4 emojis; el máximo es 3');
    expect((await admin.query('select texto from piezas where id = $1', [id])).rows[0].texto).toBe(TEXTO);
  });

  it('CA2: una frase prohibida aparece nombrada en el mensaje', async () => {
    const id = await pieza('borrador', '2026-12-16T15:00:00Z');
    await expect(P.editar(panel(), id, { texto: 'Descubre el café de tu evento.' }, AHORA)).rejects.toThrow('"descubre"');
  });

  it('CA3: una aprobada a la que solo le cambio la hora sigue aprobada', async () => {
    const id = await pieza('aprobada', '2026-12-16T15:00:00Z');
    const d = await P.editar(panel(), id, { programada_para: '2026-12-16T18:00:00Z' }, AHORA);
    expect(d).toMatchObject({ estado: 'aprobada', programada_para: '2026-12-16T18:00:00.000Z' });
  });

  it('CA4 y CA5: una aprobada a la que le cambio el texto vuelve a borrador, y cada edición deja una fila', async () => {
    const id = await pieza('aprobada', '2026-12-16T15:00:00Z');
    const d = await P.editar(panel(), id, { texto: 'Reserva tu fecha por WhatsApp.' }, AHORA);
    expect(d.estado).toBe('borrador');
    expect(d.texto).toBe('Reserva tu fecha por WhatsApp.\n\n#MarkanaCafe #CoffeeCart');
    await P.editar(panel(), id, { hashtags: ['#MarkanaCafe', '#Lima'] }, AHORA);
    expect(await acciones(id)).toEqual([
      { accion: 'editar', comentario: 'Cambió: texto' },
      { accion: 'editar', comentario: 'Cambió: texto' },
    ]);
  });

  it('valida hashtags, largo por red, hora futura, red activa y estado', async () => {
    const id = await pieza('borrador', '2026-12-16T15:00:00Z');
    await rechaza(P.editar(panel(), id, { hashtags: ['#a', '#b', '#c', '#d'] }, AHORA), 400, 'ESTILO');
    await rechaza(P.editar(panel(), id, { hashtags: ['#con espacio'] }, AHORA), 400, 'ESTILO');
    await rechaza(P.editar(panel(), id, { texto: 'a'.repeat(2201) }, AHORA), 400, 'TEXTO_LARGO');
    await rechaza(P.editar(panel(), id, { texto: 'a'.repeat(1600), red: 'google_business' }, AHORA), 400, 'TEXTO_LARGO');
    await rechaza(P.editar(panel(), id, { texto: '   ' }, AHORA), 400, 'TEXTO_VACIO');
    await rechaza(P.editar(panel(), id, { programada_para: '2026-12-14T11:00:00Z' }, AHORA), 400, 'HORA_PASADA');
    await rechaza(P.editar(panel(), id, { red: 'tiktok' }, AHORA), 400, 'RED_INACTIVA');
    await rechaza(P.editar(panel(), id, { otra: 1 }, AHORA), 400, 'DATOS_INVALIDOS');
    await rechaza(P.editar(panel(), id, {}, AHORA), 400, 'DATOS_INVALIDOS');
    const d = await P.editar(panel(), id, { red: 'facebook' }, AHORA);
    expect(d).toMatchObject({ red: 'facebook', handle: 'Markana Café' });
    const publicada = await pieza('publicada', '2026-12-13T15:00:00Z');
    await rechaza(P.editar(panel(), publicada, { texto: 'Hola.' }, AHORA), 409, 'ESTADO_INVALIDO');
  });

  it('PATCH /api/markana/piezas/{id} con JSON roto responde 400', async () => {
    const id = await pieza('borrador', '2030-01-01T15:00:00Z');
    const r = await rutaPieza.PATCH(new Request('http://panel/x', { method: 'PATCH', body: '{roto' }), {
      params: Promise.resolve({ marca: 'markana', id }),
    });
    expect(r.status).toBe(400);
    expect((await r.json()).error.codigo).toBe('JSON_INVALIDO');
  });
});

describe('HU-11 · Descartar y recuperar', () => {
  it('CA1: descartar con motivo deja la pieza descartada y el motivo en feedback', async () => {
    await admin.query(`create table feedback (id serial, pieza_id uuid, texto text, cambiar text[], estado text)`);
    await admin.query('grant select, insert on feedback to panel_markana; grant usage on sequence feedback_id_seq to panel_markana');
    const id = await pieza('borrador', '2026-12-16T15:00:00Z');
    const d = await P.descartar(panel(), id, { motivo: 'No usamos memes' }, AHORA);
    expect(d.estado).toBe('descartada');
    expect((await admin.query('select pieza_id, texto, cambiar, estado from feedback')).rows).toEqual([
      { pieza_id: id, texto: 'No usamos memes', cambiar: ['todo'], estado: 'listo' },
    ]);
    expect(await acciones(id)).toEqual([{ accion: 'descartar', comentario: 'No usamos memes' }]);
  });

  it('sin la tabla feedback (llega en el Paso 9), el motivo queda en aprobaciones', async () => {
    const id = await pieza('aprobada', '2026-12-16T15:00:00Z');
    await P.descartar(panel(), id, { motivo: 'No usamos memes' }, AHORA);
    expect(await acciones(id)).toEqual([{ accion: 'descartar', comentario: 'No usamos memes' }]);
  });

  it('CA2: una descartada vuelve a borrador con Recuperar', async () => {
    const id = await pieza('descartada', '2026-12-16T15:00:00Z');
    expect((await P.recuperar(panel(), id, AHORA)).estado).toBe('borrador');
    await rechaza(P.recuperar(panel(), id, AHORA), 409, 'ESTADO_INVALIDO');
  });

  it('CA3: descartar una publicada responde 409', async () => {
    const id = await pieza('publicada', '2026-12-13T15:00:00Z');
    await rechaza(P.descartar(panel(), id, {}, AHORA), 409, 'ESTADO_INVALIDO');
  });
});

describe('HU-24 · Reintentar y Pasar a paquete', () => {
  it('Reintentar: una pieza con error vuelve a aprobada con hora ahora y sin el error', async () => {
    const id = await pieza('error', '2026-12-13T15:00:00Z');
    await admin.query(`update piezas set error = 'token vencido' where id = $1`, [id]);
    expect((await P.detallePieza(panel(), id, AHORA)).acciones).toMatchObject({ reintentar: true, a_paquete: true, aprobar: false });
    const r = await rutaAccion.POST(new Request('http://panel/x', { method: 'POST' }), {
      params: Promise.resolve({ marca: 'markana', id, accion: 'reintentar' }),
    });
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d).toMatchObject({ estado: 'aprobada', error: null });
    expect(Math.abs(new Date(d.programada_para).getTime() - Date.now())).toBeLessThan(10_000);
    expect(await acciones(id)).toEqual([{ accion: 'reintentar', comentario: null }]);
    await rechaza(P.reintentar(panel(), id, AHORA), 409, 'ESTADO_INVALIDO');
  });

  it('Pasar a paquete: queda aprobada para publicar a mano, y ya no lo ofrece', async () => {
    const id = await pieza('error', '2026-12-13T15:00:00Z');
    await admin.query(`update piezas set error = 'archivo inválido', aviso_paquete_en = now() where id = $1`, [id]);
    const d = await P.aPaquete(panel(), id, AHORA);
    expect(d).toMatchObject({ estado: 'aprobada', manual: true, error: null, programada_para: AHORA.toISOString() });
    expect(d.acciones.a_paquete).toBe(false);
    expect((await admin.query('select aviso_paquete_en from piezas where id = $1', [id])).rows[0].aviso_paquete_en).toBeNull();
    expect(await acciones(id)).toEqual([{ accion: 'a_paquete', comentario: null }]);

    // Una aprobada con hora futura la conserva.
    const futura = await pieza('aprobada', '2026-12-16T15:00:00Z');
    expect((await P.aPaquete(panel(), futura, AHORA)).programada_para).toBe('2026-12-16T15:00:00.000Z');
    // Un borrador no se pasa a paquete.
    await rechaza(P.aPaquete(panel(), await pieza('borrador', '2026-12-16T15:00:00Z'), AHORA), 409, 'ESTADO_INVALIDO');
  });
});

describe('HU-05 · Generar plan ahora', () => {
  it('CA1 y CA3: crea la ejecución, lanza el trabajo con su id y no toca los borradores', async () => {
    const borrador = await pieza('borrador', '2026-12-16T15:00:00Z');
    const lanzados: unknown[] = [];
    const id = await generarPlan(panel(), 'markana', async (...args) => {
      lanzados.push(args);
    });
    expect(lanzados).toEqual([['markana', 'plan_semanal', { EJECUCION_ID: id }]]);
    expect((await admin.query('select tipo, estado from ejecuciones where id = $1', [id])).rows[0]).toEqual({
      tipo: 'plan_semanal',
      estado: 'en_curso',
    });
    expect(await hayPlanEnCurso(panel())).toBe(true);
    expect(await estadoDe(borrador)).toBe('borrador');
  });

  it('CA2: con una ejecución en curso responde 409 EJECUCION_EN_CURSO', async () => {
    await admin.query(`insert into ejecuciones (tipo, estado) values ('plan_semanal', 'en_curso')`);
    await rechaza(generarPlan(panel(), 'markana', async () => {}), 409, 'EJECUCION_EN_CURSO');
  });

  it('si el worker no responde, la ejecución queda en error y la API responde 500', async () => {
    await rechaza(
      generarPlan(panel(), 'markana', async () => {
        throw new Error('sin conexión');
      }),
      500,
      'LANZAMIENTO_FALLIDO',
    );
    expect((await admin.query('select estado from ejecuciones')).rows).toEqual([{ estado: 'error' }]);
    expect(await hayPlanEnCurso(panel())).toBe(false);
  });

  describe('E3c · elegir las redes del plan (D139)', () => {
    const redesDe = async (id: string) => (await admin.query('select redes from ejecuciones where id = $1', [id])).rows[0].redes;

    it('la sugerencia trae cada red activa con su nombre, si se sugiere y por qué', async () => {
      expect(await redesParaPlan(panel(), AHORA)).toEqual([
        { red: 'instagram', nombre: 'Instagram', handle: '@markana_cafe', publica_auto: true, sugerida: true, motivo: 'Todavía no hay métricas: empezamos por Instagram y Facebook.' },
        { red: 'facebook', nombre: 'Facebook', handle: 'Markana Café', publica_auto: true, sugerida: true, motivo: 'Todavía no hay métricas: empezamos por Instagram y Facebook.' },
        { red: 'google_business', nombre: 'Google Business', handle: 'Markana Café', publica_auto: false, sugerida: false, motivo: 'Todavía no hay métricas: por ahora el foco es Instagram y Facebook.' },
      ]);
    });

    it('guarda las redes elegidas en la ejecución, en el orden de la sugerencia', async () => {
      const id = await generarPlan(panel(), 'markana', async () => {}, ['google_business', 'instagram', 'instagram']);
      expect(await redesDe(id)).toEqual(['instagram', 'google_business']);
    });

    it('sin redes en el pedido usa las sugeridas', async () => {
      const id = await generarPlan(panel(), 'markana', async () => {});
      expect(await redesDe(id)).toEqual(['instagram', 'facebook']);
    });

    it('rechaza una lista vacía, una red sin cuenta activa o algo que no es lista, sin crear la ejecución', async () => {
      await rechaza(generarPlan(panel(), 'markana', async () => {}, []), 400, 'SIN_REDES');
      await rechaza(generarPlan(panel(), 'markana', async () => {}, ['tiktok']), 400, 'RED_NO_ACTIVA');
      await rechaza(generarPlan(panel(), 'markana', async () => {}, 'instagram'), 400, 'REDES_INVALIDAS');
      expect((await admin.query('select count(*)::int as n from ejecuciones')).rows[0].n).toBe(0);
      const r = await rutaEjecuciones.POST(
        new Request('http://panel/api', { method: 'POST', body: JSON.stringify({ tipo: 'plan_semanal', redes: ['linkedin'] }) }),
        { params: Promise.resolve({ marca: 'markana' }) },
      );
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ error: { codigo: 'RED_NO_ACTIVA', mensaje: 'Estas redes no tienen una cuenta activa: LinkedIn.' } });
    });

    it('D167: guarda el comentario del dueño, sin espacios de sobra; vacío queda en null', async () => {
      const comentarioDe = async (id: string) => (await admin.query('select comentario from ejecuciones where id = $1', [id])).rows[0].comentario;
      const id = await generarPlan(panel(), 'markana', async () => {}, undefined, '  Quiero mover los baby showers de enero.  ');
      expect(await comentarioDe(id)).toBe('Quiero mover los baby showers de enero.');
      await admin.query(`update ejecuciones set estado = 'ok'`);
      expect(await comentarioDe(await generarPlan(panel(), 'markana', async () => {}, undefined, '   '))).toBeNull();
    });

    it('D167: rechaza un comentario de más de 1000 caracteres o que no es texto, sin crear la ejecución', async () => {
      await rechaza(generarPlan(panel(), 'markana', async () => {}, undefined, 'a'.repeat(1001)), 400, 'COMENTARIO_INVALIDO');
      await rechaza(generarPlan(panel(), 'markana', async () => {}, undefined, 42), 400, 'COMENTARIO_INVALIDO');
      expect((await admin.query('select count(*)::int as n from ejecuciones')).rows[0].n).toBe(0);
    });
  });

  describe('POST /api/markana/ejecuciones con LANZADOR=local', () => {
    let worker: Server;
    const recibidos: unknown[] = [];
    beforeAll(async () => {
      worker = createServer((req, res) => {
        let cuerpo = '';
        req.on('data', (p) => (cuerpo += p));
        req.on('end', () => {
          recibidos.push({ ruta: req.url, cuerpo: JSON.parse(cuerpo) });
          res.writeHead(202).end('{"aceptada":true}');
        });
      });
      await new Promise<void>((ok) => worker.listen(0, '127.0.0.1', ok));
      const { port } = worker.address() as { port: number };
      process.env.WORKER_URL_MARKANA = `http://127.0.0.1:${port}`;
    });
    afterAll(() => worker.close());

    const pedir = (cuerpo: unknown) =>
      rutaEjecuciones.POST(
        new Request('http://panel/api/markana/ejecuciones', { method: 'POST', body: JSON.stringify(cuerpo) }),
        { params: Promise.resolve({ marca: 'markana' }) },
      );

    it('responde 202 con el id y el worker recibe EJECUCION_ID', async () => {
      const r = await pedir({ tipo: 'plan_semanal' });
      expect(r.status).toBe(202);
      const { ejecucion_id } = await r.json();
      expect(recibidos).toEqual([{ ruta: '/lanzar', cuerpo: { tarea: 'plan_semanal', variables: { EJECUCION_ID: ejecucion_id } } }]);
      const otra = await pedir({ tipo: 'plan_semanal' });
      expect(otra.status).toBe(409);
      expect((await otra.json()).error.codigo).toBe('EJECUCION_EN_CURSO');
    });

    it('otro tipo responde 400', async () => {
      expect((await pedir({ tipo: 'metricas' })).status).toBe(400);
    });
  });
});
