// E2a (D103): la alerta que deja el generador de medios en una pieza se ve en Semana y en el
// detalle, y «Aprobar todo» la salta. Necesita: docker compose up -d db && npm run test:db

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

const P = await import('../../lib/piezas');
const { db, cerrarPools } = await import('../../lib/db');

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

let conAlerta: string;
let limpia: string;
beforeEach(async () => {
  await admin.query('truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos, cuentas_sociales cascade');
  const { rows } = await admin.query(`insert into cuentas_sociales (red, handle, publica_auto) values ('instagram', '@markana_cafe', true) returning id`);
  const insertar = async (alerta: string | null) =>
    (
      await admin.query(
        `insert into piezas (cuenta_social_id, formato, idea, texto, programada_para, alerta)
         values ($1, 'imagen', 'Idea', 'Tu evento merece un buen café. Reserva tu fecha.', '2026-12-16 12:30-05', $2) returning id`,
        [rows[0].id, alerta],
      )
    ).rows[0].id as string;
  conAlerta = await insertar('Límite de gasto alcanzado');
  limpia = await insertar(null);
});

describe('alerta de medios (D103)', () => {
  it('Semana muestra la alerta de la pieza', async () => {
    const s = await P.semana(panel(), LUNES);
    const piezas = s.dias.flatMap((d) => d.piezas);
    expect(piezas.find((p) => p.id === conAlerta)?.alerta).toBe('Límite de gasto alcanzado');
    expect(piezas.find((p) => p.id === limpia)?.alerta).toBeNull();
  });

  it('el detalle la suma a las alertas del texto', async () => {
    expect((await P.detallePieza(panel(), conAlerta, AHORA)).alertas).toEqual(['Límite de gasto alcanzado']);
  });

  it('Aprobar todo salta la pieza con alerta', async () => {
    const r = await P.aprobarLote(panel(), { desde: LUNES, hasta: '2026-12-20' }, AHORA);
    expect(r.aprobadas).toBe(1);
    expect(r.omitidas).toEqual([{ id: conAlerta, motivo: 'alerta: Límite de gasto alcanzado' }]);
  });
});
