// skills:cargar crea una versión por agente y no duplica si nada cambió.
// Necesita la base local recién reiniciada (npm run db:reset:local).

import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = join(import.meta.dirname, '..', '..');
const cargar = () => {
  const r = spawnSync('node', ['scripts/cargar-skills.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  expect(r.status, r.stderr).toBe(0);
  return r.stdout;
};

describe('skills:cargar', () => {
  it('la primera vez carga los 10 skills y la segunda no crea versiones', () => {
    const reset = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
    expect(reset.status, reset.stderr).toBe(0);
    const primera = cargar();
    expect(primera).toMatch(/markana: 10 versiones nuevas/);
    expect(primera).toMatch(/consultora: 10 versiones nuevas/);
    const segunda = cargar();
    expect(segunda).toMatch(/markana: 0 versiones nuevas, 10 sin cambios/);
    expect(segunda).toMatch(/consultora: 0 versiones nuevas, 10 sin cambios/);
  }, 30_000); // reinicia la base entera: con 7 scripts pasa de los 5 s por defecto
});
