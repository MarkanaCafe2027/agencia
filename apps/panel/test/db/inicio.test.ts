// HU-02 y HU-03 contra la base local: datos de Inicio y rutas /api/{marca}/...
// Necesita la base local corriendo (la prueba la reinicia al empezar):
//   docker compose up -d db && npm run test:db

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

// El panel lee su configuración de las variables de entorno, como en Docker.
Object.assign(process.env, {
  AUTH_MODO: 'local',
  CORREO_DUENO: 'dueno@ejemplo.com',
  DB_HOST: process.env.DB_HOST_PRUEBAS ?? '127.0.0.1',
  DB_PORT: process.env.DB_PORT_PRUEBAS ?? '5432',
  DB_PASS_PANEL_MARKANA: clave('CLAVE_PANEL_MARKANA'),
  DB_PASS_PANEL_CONSULTORA: clave('CLAVE_PANEL_CONSULTORA'),
});

const { datosInicio, MENSAJE_SIN_PLAN } = await import('../../lib/inicio');
const { db, cerrarPools } = await import('../../lib/db');
const rutaInicio = await import('../../app/api/[marca]/inicio/route');
const rutaSesion = await import('../../app/api/sesion/route');
const resto = await import('../../app/api/[marca]/[...resto]/route');

/** Lunes 14 de diciembre de 2026, 7:00 en Lima. */
const AHORA = new Date('2026-12-14T12:00:00Z');

const admin = new pg.Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: 'markana',
  user: 'postgres',
  password: clave('POSTGRES_PASSWORD'),
});

beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
});
afterAll(async () => {
  await admin.end();
  await cerrarPools();
});

let ig: string;
let linkedin: string;

beforeEach(async () => {
  await admin.query('truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos, cuentas_sociales cascade');
  const { rows } = await admin.query(
    `insert into cuentas_sociales (red, handle, publica_auto) values
       ('instagram', '@markana_cafe', true), ('linkedin', 'Markana Café', false) returning id`,
  );
  [ig, linkedin] = rows.map((r) => r.id);
});

async function pieza(estado: string, programada: string | null, cuenta = ig): Promise<string> {
  const { rows } = await admin.query(
    `insert into piezas (cuenta_social_id, formato, estado, programada_para) values ($1, 'post', $2, $3) returning id`,
    [cuenta, estado, programada],
  );
  return rows[0].id;
}

async function gastoModelos(...montos: number[]) {
  const { rows } = await admin.query(`insert into ejecuciones (tipo, estado) values ('plan_semanal', 'ok') returning id`);
  for (const m of montos) {
    await admin.query(
      `insert into pasos_ejecucion (ejecucion_id, agente_id, modelo_id, estado, costo_usd, creado_en)
       select $1, (select id from agentes where clave = 'director'), (select id from modelos_ia limit 1), 'ok', $2,
              '2026-12-10T15:00:00Z'`,
      [rows[0].id, m],
    );
  }
}

const pedir = (marca: string, encabezados: Record<string, string> = {}) =>
  rutaInicio.GET(new Request(`http://panel/api/${marca}/inicio`, { headers: encabezados }), {
    params: Promise.resolve({ marca }),
  });

describe('Inicio (HU-03)', () => {
  it('sin piezas avisa que todavía no hay plan', async () => {
    const d = await datosInicio(db('markana'), 'markana', AHORA);
    expect(d.hay_plan).toBe(false);
    expect(d.por_revisar).toBe(0);
    expect(MENSAJE_SIN_PLAN).toBe('Todavía no hay plan. Se genera el lunes a las 7 a.m. o con Generar plan ahora');
  });

  it('CA1: 3 borradores y 2 aprobadas → Por revisar 3 y las 2 próximas ordenadas por hora', async () => {
    await pieza('borrador', '2026-12-15T15:00:00Z');
    await pieza('borrador', '2026-12-17T15:00:00Z');
    await pieza('borrador', '2026-12-22T15:00:00Z'); // semana siguiente: cuenta
    await pieza('borrador', '2026-12-29T15:00:00Z'); // dentro de dos semanas: no cuenta
    await pieza('aprobada', '2026-12-18T23:00:00Z', linkedin);
    await pieza('aprobada', '2026-12-16T14:00:00Z');
    await pieza('descartada', '2026-12-16T15:00:00Z');

    const d = await datosInicio(db('markana'), 'markana', AHORA);
    expect(d.hay_plan).toBe(true);
    expect(d.por_revisar).toBe(3);
    expect(d.proximas.map((p) => [p.programada_para, p.red, p.handle])).toEqual([
      ['2026-12-16T14:00:00.000Z', 'instagram', '@markana_cafe'],
      ['2026-12-18T23:00:00.000Z', 'linkedin', 'Markana Café'],
    ]);
  });

  it('Próximas muestra como máximo 5', async () => {
    for (let i = 0; i < 7; i++) await pieza('aprobada', `2026-12-${15 + i}T15:00:00Z`);
    const d = await datosInicio(db('markana'), 'markana', AHORA);
    expect(d.proximas).toHaveLength(5);
  });

  it('Paquetes pendientes: aprobadas de publicación manual cuya hora ya llegó', async () => {
    await pieza('aprobada', '2026-12-14T11:00:00Z', linkedin); // manual y ya es la hora
    await pieza('aprobada', '2026-12-20T11:00:00Z', linkedin); // manual, todavía no
    await pieza('aprobada', '2026-12-14T11:00:00Z'); // automática
    const d = await datosInicio(db('markana'), 'markana', AHORA);
    expect(d.paquetes_pendientes).toBe(1);
  });

  it('CA2: US$1.20 en modelos y US$0.80 en medios, por separado y con el límite de medios', async () => {
    await gastoModelos(0.7, 0.5);
    // Tablas reales de 005_medios.sql (E2a): un límite por tipo; Inicio muestra la suma (D106).
    await admin.query(`update medios_config set limite_mensual_usd = case tipo when 'imagen' then 6 when 'video' then 4 else 0 end`);
    const id = await pieza('borrador', '2026-12-15T15:00:00Z');
    await admin.query(
      `insert into medios_generados (pieza_id, proveedor_id, tipo, prompt, estado, costo_usd, creado_en)
       select $1, p.id, p.tipo, 'prueba', 'ok', v.costo, v.creado::timestamptz
         from (values (0.5, '2026-12-05T12:00:00Z'), (0.3, '2026-12-12T12:00:00Z'), (9, '2026-11-20T12:00:00Z')) as v(costo, creado),
              proveedores_medios p where p.clave = 'flux'`,
      [id],
    );
    const d = await datosInicio(db('markana'), 'markana', AHORA);
    expect(d.gasto_mes).toEqual({ modelos_usd: 1.2, medios_usd: 0.8, limite_medios_usd: 10 });
    await admin.query(`update medios_config set limite_mensual_usd = 10`);
  });

  it('sin medios generados en el mes, el gasto de medios es 0 y el límite es la suma por tipo', async () => {
    await gastoModelos(1.2);
    const d = await datosInicio(db('markana'), 'markana', AHORA);
    // Imagen, video, voz y música (006_audio.sql), con US$10 cada uno.
    expect(d.gasto_mes).toEqual({ modelos_usd: 1.2, medios_usd: 0, limite_medios_usd: 40 });
  });

  it('avisos: ejecuciones con error de los últimos 7 días y piezas en error', async () => {
    await admin.query(`insert into ejecuciones (tipo, estado, iniciada_en) values
      ('plan_semanal', 'error', '2026-12-13T12:00:00Z'), ('metricas', 'error', '2026-12-01T12:00:00Z')`);
    await pieza('error', '2026-12-15T15:00:00Z');
    const d = await datosInicio(db('markana'), 'markana', AHORA);
    expect(d.avisos.map((a) => a.tipo).sort()).toEqual(['ejecucion_error', 'pieza_error']);
    expect(d.avisos.find((a) => a.tipo === 'ejecucion_error')!.enlace).toMatch(/^\/markana\/registro\?ejecucion=[0-9a-f-]{36}$/);
  });
});

describe('GET /api/{marca}/inicio', () => {
  it('responde todo en una sola respuesta', async () => {
    const r = await pedir('markana');
    expect(r.status).toBe(200);
    expect(Object.keys(await r.json()).sort()).toEqual(
      ['alternativas_en_curso', 'avisos', 'gasto_mes', 'hay_plan', 'paquetes_pendientes', 'por_revisar', 'proximas'].sort(),
    );
  });

  it('CA4: tarda menos de 800 ms con 500 piezas', async () => {
    await admin.query(
      `insert into piezas (cuenta_social_id, formato, estado, programada_para, texto)
       select $1, 'post', (array['borrador','aprobada','publicada','descartada'])[1 + i % 4],
              now() + (i % 30 - 10) * interval '1 day', repeat('texto ', 40)
         from generate_series(1, 500) i`,
      [ig],
    );
    await pedir('markana'); // calienta la conexión
    const inicio = performance.now();
    const r = await pedir('markana');
    const ms = performance.now() - inicio;
    expect(r.status).toBe(200);
    expect(ms).toBeLessThan(800);
  });

  it('una marca desconocida responde 404 MARCA_DESCONOCIDA', async () => {
    const r = await pedir('otra');
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: { codigo: 'MARCA_DESCONOCIDA', mensaje: 'No existe la marca "otra".' } });
  });

  it('la consultora está apagada: 423 MARCA_APAGADA', async () => {
    const r = await pedir('consultora');
    expect(r.status).toBe(423);
    expect((await r.json()).error.codigo).toBe('MARCA_APAGADA');
  });

  it('con AUTH_MODO=iap y sin JWT responde 403 SIN_ACCESO', async () => {
    process.env.AUTH_MODO = 'iap';
    process.env.IAP_AUDIENCE = '/projects/1/locations/x/services/panel';
    try {
      const r = await pedir('markana', { [`x-goog-iap-jwt-assertion`]: 'falso' });
      expect(r.status).toBe(403);
      expect((await r.json()).error.codigo).toBe('SIN_ACCESO');
    } finally {
      process.env.AUTH_MODO = 'local';
    }
  });
});

describe('rutas /api/{marca}/... que todavía no existen', () => {
  const pedirResto = (marca: string, ruta: string) =>
    resto.GET(new Request(`http://panel/api/${marca}/${ruta}`), {
      params: Promise.resolve({ marca, resto: ruta.split('/') }),
    });

  it('HU-02 CA3: /api/otra/semana responde 404 MARCA_DESCONOCIDA', async () => {
    const r = await pedirResto('otra', 'semana');
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe('MARCA_DESCONOCIDA');
  });
  it('HU-02 CA4: /api/consultora/semana responde 423', async () => {
    expect((await pedirResto('consultora', 'semana')).status).toBe(423);
  });
  it('/api/markana/nada responde 404 NO_EXISTE', async () => {
    const r = await pedirResto('markana', 'nada');
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe('NO_EXISTE');
  });
});

describe('GET /api/sesion', () => {
  it('devuelve el correo y las dos marcas, con la consultora apagada', async () => {
    const r = await rutaSesion.GET(new Request('http://panel/api/sesion'));
    expect(await r.json()).toEqual({
      correo: 'dueno@ejemplo.com',
      marcas: [
        { slug: 'markana', nombre: 'Markana Café', color: '#34C29A', activa: true },
        { slug: 'consultora', nombre: 'Consultora de TI', color: '#1F4E79', activa: false },
      ],
    });
  });

  it('el panel de Markana solo ve la base markana', async () => {
    const { rows } = await db('markana').query('select current_database() as base, current_user as usuario');
    expect(rows[0]).toEqual({ base: 'markana', usuario: 'panel_markana' });
    const otra = await db('consultora').query('select current_database() as base, current_user as usuario');
    expect(otra.rows[0]).toEqual({ base: 'consultora', usuario: 'panel_consultora' });
  });
});
