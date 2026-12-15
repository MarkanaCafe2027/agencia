// D157: en la nube los skills llegan con `cargar-skills.mjs --sql` (infra/08_db_scripts.sh). El
// mismo SQL carga los 10 en una base sin skills y, repetido, no crea versiones. Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RAIZ, poolAdmin } from '../ayuda.ts';

const admin = poolAdmin();
let sql = '';

beforeAll(() => {
  const reset = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (reset.status !== 0) throw new Error(reset.stderr);
  const r = spawnSync('node', ['scripts/cargar-skills.mjs', '--sql'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  sql = r.stdout;
}, 120_000);
afterAll(() => admin.end());

describe('cargar-skills.mjs --sql (D157)', () => {
  it('sin skills (como Cloud SQL), carga los 10 en v1; repetido, no crea versiones', async () => {
    const c = await admin.connect();
    try {
      await c.query('begin');
      await c.query('update agente_config set skill_version_id = null');
      await c.query('delete from skill_versiones');
      const nuevas = (await c.query(sql)) as unknown as { rows: { '?column?': string }[] }[];
      const lineas = nuevas.flatMap((x) => x.rows ?? []).map((f) => Object.values(f)[0]);
      expect(lineas.sort()).toEqual([
        'analista v1', 'community v1', 'copywriter v1', 'director v1', 'director_arte v1',
        'editor_video v1', 'estratega v1', 'investigador v1', 'productor_audio v1', 'productor_video v1',
      ]);
      const otra = (await c.query(sql)) as unknown as { rows: unknown[] }[];
      expect(otra.flatMap((x) => x.rows ?? [])).toEqual([]);
      // El worker ya encuentra el skill del Director (antes: «El agente director no tiene skill»).
      const { rows } = await c.query(`select count(*)::int as n from v_config_agentes where skill is not null and skill <> ''`);
      expect(rows[0].n).toBe(10);
    } finally {
      await c.query('rollback');
      c.release();
    }
  });
});
