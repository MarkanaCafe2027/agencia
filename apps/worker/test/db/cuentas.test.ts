// D156: 017_cuentas_sociales_markana.sql registra Instagram y Facebook solo en la base markana,
// sin duplicar ni pisar lo que ya exista. Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RAIZ, clave, poolAdmin } from '../ayuda.ts';

const admin = poolAdmin();
const conexion = { host: process.env.DB_HOST_PRUEBAS ?? '127.0.0.1', port: Number(process.env.DB_PORT_PRUEBAS ?? 5432) };
const adminConsultora = new pg.Pool({ ...conexion, database: 'consultora', user: 'postgres', password: clave('POSTGRES_PASSWORD') });
const SQL = readFileSync(join(RAIZ, 'db/sql/017_cuentas_sociales_markana.sql'), 'utf8');

beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
}, 120_000);
afterAll(async () => {
  await admin.end();
  await adminConsultora.end();
});

const cuentas = async (db: pg.Pool) =>
  (await db.query('select red, handle, secreto, publica_auto, activa from cuentas_sociales order by red')).rows;

describe('017_cuentas_sociales_markana.sql', () => {
  it('Markana nace con Instagram (@markana_cafe) y Facebook, que publican solas al aprobar; la consultora, sin redes', async () => {
    expect(await cuentas(admin)).toEqual([
      { red: 'facebook', handle: 'Markana Café', secreto: 'markana-facebook', publica_auto: true, activa: true },
      { red: 'instagram', handle: '@markana_cafe', secreto: 'markana-instagram', publica_auto: true, activa: true },
    ]);
    expect(await cuentas(adminConsultora)).toEqual([]);
  });

  it('correrlo otra vez no duplica ni pisa una cuenta que ya cargaste', async () => {
    await admin.query(`update cuentas_sociales set handle = 'Markana Café Lima', publica_auto = false where red = 'facebook'`);
    await admin.query(SQL);
    expect(await cuentas(admin)).toEqual([
      { red: 'facebook', handle: 'Markana Café Lima', secreto: 'markana-facebook', publica_auto: false, activa: true },
      { red: 'instagram', handle: '@markana_cafe', secreto: 'markana-instagram', publica_auto: true, activa: true },
    ]);
  });
});
