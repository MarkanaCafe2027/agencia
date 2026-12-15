// F4 (HU-18, D145): Semana › Tendencias contra la base local: listar por fuente, apagar o encender
// y Actualizar ahora. El worker no corre aquí: se simula el lanzamiento.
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

const T = await import('../../lib/tendencias');
const { db, cerrarPools } = await import('../../lib/db');
const rutaTendencias = await import('../../app/api/[marca]/tendencias/route');
const rutaTendencia = await import('../../app/api/[marca]/tendencias/[id]/route');
const rutaEjecuciones = await import('../../app/api/[marca]/ejecuciones/route');
const { fechaLima } = await import('../../lib/hora');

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
beforeEach(async () => {
  await adminM.query(`truncate tendencias, avisos, pasos_ejecucion, ejecuciones cascade`);
});

const SEMANA = T.semanaDeTendencias(fechaLima(new Date()));
const params = <X extends Record<string, string>>(p: X) => ({ params: Promise.resolve(p) });

async function tendencia(fuente: string, tema: string, cambios: Record<string, unknown> = {}, semana = SEMANA): Promise<string> {
  const c = { relevancia: 4, usar: true, motivo: 'Le importa a las familias.', ...cambios };
  return (
    await filas(
      `insert into tendencias (semana, fuente, tema, relevancia, usar, motivo, enlace) values ($1, $2, $3, $4, $5, $6, 'https://ejemplo.pe') returning id`,
      [semana, fuente, tema, c.relevancia, c.usar, c.motivo],
    )
  )[0].id;
}

const lanzados: { tarea: string; variables: Record<string, string> }[] = [];
const lanzar = async (_m: string, tarea: string, variables: Record<string, string>) => {
  lanzados.push({ tarea, variables });
};

describe('HU-18: Semana › Tendencias', () => {
  it('lista la semana agrupada por fuente, de la más a la menos relevante, con la última corrida y el estado de cada fuente', async () => {
    await tendencia('noticias', 'Feriado largo', { relevancia: 3 });
    await tendencia('google_trends', 'Teletón 2026', { relevancia: 2 });
    await tendencia('google_trends', 'Navidad en Lima', { relevancia: 5 });
    await tendencia('tiktok', '#otrasemana', {}, '2026-01-05');
    const fuentes = [{ fuente: 'google_trends', estado: 'ok', filas: 2 }, { fuente: 'tiktok', estado: 'fallo', error: 'Apify respondió 502. (2 intentos)' }];
    await filas(`insert into ejecuciones (tipo, estado, terminada_en, fuentes) values ('tendencias', 'ok', now(), $1)`, [JSON.stringify(fuentes)]);

    const res = await rutaTendencias.GET(new Request('http://x/api/markana/tendencias'), params({ marca: 'markana' }));
    const r = await res.json();
    expect(r.semana).toBe(SEMANA);
    expect(r.en_curso).toBe(false);
    expect(r.ultima).toMatchObject({ estado: 'ok', fuentes });
    expect(r.grupos.map((g: { fuente: string }) => g.fuente)).toEqual(['google_trends', 'noticias']);
    expect(r.grupos[0].tendencias.map((t: { tema: string }) => t.tema)).toEqual(['Navidad en Lima', 'Teletón 2026']);
    expect((await T.listarTendencias(pool(), '2026-01-07')).grupos[0].tendencias[0].tema).toBe('#otrasemana');
    await expect(T.listarTendencias(pool(), '7 de enero')).rejects.toMatchObject({ estado: 400, codigo: 'SEMANA_INVALIDA' });
  });

  it('CA4: apagar una tendencia la marca como ajustada; un tema vetado no se puede encender (409)', async () => {
    const id = await tendencia('google_trends', 'Teletón 2026');
    const res = await rutaTendencia.PATCH(
      new Request(`http://x/api/markana/tendencias/${id}`, { method: 'PATCH', body: JSON.stringify({ usar: false }) }),
      params({ marca: 'markana', id }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id, usar: false, ajustada: true });

    const vetada = await tendencia('noticias', 'Debate de candidatos a las elecciones', { usar: false, motivo: 'Toca un tema vetado: política y elecciones.' });
    await expect(T.cambiarUsar(pool(), vetada, { usar: true })).rejects.toMatchObject({ estado: 409, codigo: 'TEMA_VETADO', message: expect.stringContaining('política y elecciones') });
    expect(await filas(`select usar from tendencias where id = $1`, [vetada])).toEqual([{ usar: false }]);
    await expect(T.cambiarUsar(pool(), id, { usar: 'si' })).rejects.toMatchObject({ estado: 400 });
    await expect(T.cambiarUsar(pool(), '00000000-0000-0000-0000-000000000000', { usar: true })).rejects.toMatchObject({ estado: 404, codigo: 'TENDENCIA_NO_EXISTE' });
  });

  it('Actualizar ahora crea la ejecución y lanza tendencias; dos seguidas → 409; si el worker no responde → 500', async () => {
    lanzados.length = 0;
    const id = await T.actualizarTendencias(pool(), 'markana', lanzar);
    expect(lanzados).toEqual([{ tarea: 'tendencias', variables: { EJECUCION_ID: id } }]);
    expect(await filas(`select tipo, estado from ejecuciones`)).toEqual([{ tipo: 'tendencias', estado: 'en_curso' }]);
    expect((await T.listarTendencias(pool())).en_curso).toBe(true);
    await expect(T.actualizarTendencias(pool(), 'markana', lanzar)).rejects.toMatchObject({ estado: 409, codigo: 'EJECUCION_EN_CURSO' });

    await adminM.query(`truncate ejecuciones cascade`);
    const falla = async () => {
      throw new Error('sin worker');
    };
    await expect(T.actualizarTendencias(pool(), 'markana', falla)).rejects.toMatchObject({ estado: 500, codigo: 'LANZAMIENTO_FALLIDO' });
    expect(await filas(`select estado from ejecuciones`)).toEqual([{ estado: 'error' }]);
    // Una caída de más de 20 minutos no bloquea.
    await adminM.query(`update ejecuciones set estado = 'en_curso', iniciada_en = now() - interval '30 minutes'`);
    await expect(T.actualizarTendencias(pool(), 'markana', lanzar)).resolves.toMatch(/^[0-9a-f-]{36}$/);

    const res = await rutaEjecuciones.POST(
      new Request('http://x/api/markana/ejecuciones', { method: 'POST', body: JSON.stringify({ tipo: 'otra' }) }),
      params({ marca: 'markana' }),
    );
    expect(res.status).toBe(400);
  });
});
