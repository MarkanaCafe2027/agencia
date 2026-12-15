// Prueba de aislamiento de la base (Paso 3.2 del plan) y de los datos de 001 a 004.
// Necesita la base local corriendo (la prueba la reinicia al empezar):
//   docker compose up -d db && npm run test:db
// Las claves se leen de .env (CLAVE_WORKER_MARKANA, CLAVE_PANEL_MARKANA, ...).

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const RAIZ = join(import.meta.dirname, '..', '..');
if (existsSync(join(RAIZ, '.env'))) process.loadEnvFile(join(RAIZ, '.env'));

// Empieza siempre desde las bases recién creadas.
beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
});

const HOST = process.env.DB_HOST_PRUEBAS ?? '127.0.0.1';
const PUERTO = Number(process.env.DB_PORT_PRUEBAS ?? 5432);

function clave(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta ${nombre} en .env`);
  return valor;
}

const abiertos: pg.Client[] = [];
async function conectar(usuario: string, base: string, claveEnv: string) {
  const cliente = new pg.Client({ host: HOST, port: PUERTO, user: usuario, database: base, password: clave(claveEnv) });
  await cliente.connect();
  abiertos.push(cliente);
  return cliente;
}
afterAll(async () => {
  await Promise.all(abiertos.map((c) => c.end()));
});

describe('aislamiento entre marcas', () => {
  it('worker_markana no puede conectarse a la base consultora', async () => {
    await expect(conectar('worker_markana', 'consultora', 'CLAVE_WORKER_MARKANA')).rejects.toThrow(
      /permission denied for database/,
    );
  });

  it('panel_markana no puede conectarse a la base consultora', async () => {
    await expect(conectar('panel_markana', 'consultora', 'CLAVE_PANEL_MARKANA')).rejects.toThrow(
      /permission denied for database/,
    );
  });

  it('worker_consultora no puede conectarse a la base markana', async () => {
    await expect(conectar('worker_consultora', 'markana', 'CLAVE_WORKER_CONSULTORA')).rejects.toThrow(
      /permission denied for database/,
    );
  });

  it('panel_markana no puede hacer drop table piezas', async () => {
    const panel = await conectar('panel_markana', 'markana', 'CLAVE_PANEL_MARKANA');
    await expect(panel.query('drop table piezas')).rejects.toThrow(/must be owner/);
  });

  it('worker_markana no puede cambiar la configuración de los agentes', async () => {
    const worker = await conectar('worker_markana', 'markana', 'CLAVE_WORKER_MARKANA');
    await expect(worker.query('update agente_config set temperatura = 1')).rejects.toThrow(/permission denied/);
  });
});

describe('configuración de agentes', () => {
  async function config(base: 'markana' | 'consultora') {
    const usuario = `worker_${base}`;
    const cliente = await conectar(usuario, base, `CLAVE_WORKER_${base.toUpperCase()}`);
    const { rows } = await cliente.query<{ agente: string; modelo: string; modelo_respaldo: string }>(
      'select agente, modelo, modelo_respaldo from v_config_agentes order by agente',
    );
    return rows;
  }

  it('v_config_agentes devuelve 10 filas en cada base', async () => {
    expect(await config('markana')).toHaveLength(10);
    expect(await config('consultora')).toHaveLength(10);
  });

  it('todos los agentes tienen modelo de respaldo', async () => {
    for (const fila of [...(await config('markana')), ...(await config('consultora'))]) {
      expect(fila.modelo_respaldo, fila.agente).toBeTruthy();
    }
  });

  it('el Copywriter tiene distinto modelo en cada marca', async () => {
    const copyMarkana = (await config('markana')).find((f) => f.agente === 'copywriter');
    const copyConsultora = (await config('consultora')).find((f) => f.agente === 'copywriter');
    expect(copyMarkana?.modelo).toBe('claude-haiku-5.5');
    expect(copyConsultora?.modelo).toBe('kimi-k3.1-pro');
  });
});

describe('marca Markana desde el libro de marca', () => {
  it('usa el verde #34C29A, las claves de Figma y los colores y letras de tokens.json', async () => {
    const tokens = JSON.parse(readFileSync(join(RAIZ, 'markana_marca', 'tokens.json'), 'utf8'));
    const panel = await conectar('panel_markana', 'markana', 'CLAVE_PANEL_MARKANA');
    const { rows } = await panel.query('select * from marca');
    expect(rows).toHaveLength(1);
    const marca = rows[0];
    expect(marca.color_hex).toBe('#34C29A');
    expect(marca.figma_file_key).toBe('g9NFf0yzmwERBWEDKtWcGh');
    expect(marca.figma_node_id).toBe('147:632');
    expect(marca.colores).toEqual(tokens.colores);
    expect(marca.tipografias).toEqual(tokens.tipografia);
    // D138: la cuenta de Instagram es la del libro de marca (008 corrige la de 003).
    expect(marca.reglas.redes.instagram).toBe(tokens.marca.instagram);
    expect(marca.reglas.redes.instagram).toBe('@markana_cafe');
  });

  it('ningún producto tiene precio todavía', async () => {
    const panel = await conectar('panel_markana', 'markana', 'CLAVE_PANEL_MARKANA');
    const { rows } = await panel.query('select productos from marca');
    for (const p of rows[0].productos) expect(p.precio).toBeNull();
  });

  it('cuentas_sociales admite linkedin', async () => {
    const panel = await conectar('panel_markana', 'markana', 'CLAVE_PANEL_MARKANA');
    const { rows } = await panel.query(
      `select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'cuentas_sociales_red_check'`,
    );
    expect(rows[0].def).toContain("'linkedin'");
  });
});
