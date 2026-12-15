// HU-27 (D2c): Resultados y el último reporte del Analista, contra la base local.
// Necesita la base local: docker compose up -d db && npm run test:db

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

const R = await import('../../lib/resultados');
const { db, cerrarPools } = await import('../../lib/db');
const rutaResultados = await import('../../app/api/[marca]/resultados/route');
const rutaReporte = await import('../../app/api/[marca]/reportes/ultimo/route');

/** Lunes 14 de diciembre de 2026, 7:00 en Lima. */
const AHORA = new Date('2026-12-14T12:00:00Z');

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
  await admin.query('alter table piezas drop column if exists combinacion, drop column if exists contexto');
  await admin.end();
  await cerrarPools();
});

const cuenta: Record<string, string> = {};
beforeEach(async () => {
  await admin.query('alter table piezas drop column if exists combinacion, drop column if exists contexto');
  await admin.query('truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos, cuentas_sociales cascade');
  const { rows } = await admin.query(
    `insert into cuentas_sociales (red, handle, publica_auto) values
       ('instagram', '@markana_cafe', true), ('facebook', 'Markana Café', true), ('tiktok', '@markana_cafe', false)
     returning id, red`,
  );
  for (const r of rows) cuenta[r.red] = r.id;
});

/** Pieza publicada a esa hora (Lima) con sus filas de métricas [fecha, alcance, guardados]. */
async function publicada(red: string, lima: string, metricas: [string, number, number | null][] = [], texto = 'Un buen café donde estés.') {
  const cuando = new Date(`${lima}:00-05:00`);
  const { rows } = await admin.query(
    `insert into piezas (cuenta_social_id, formato, estado, programada_para, publicada_en, texto)
     values ($1, 'imagen', 'publicada', $2, $2, $3) returning id`,
    [cuenta[red], cuando, texto],
  );
  for (const [fecha, alcance, guardados] of metricas) {
    await admin.query(`insert into metricas (pieza_id, fecha, alcance, guardados) values ($1, $2, $3, $4)`, [rows[0].id, fecha, alcance, guardados]);
  }
  return rows[0].id as string;
}

const rango = R.rangoDePeriodo(7, AHORA); // 8 al 14 de diciembre

describe('HU-27 · Resultados', () => {
  it('períodos y rangos', () => {
    expect(R.rangoDePeriodo(7, AHORA)).toEqual({ desde: '2026-12-08', hasta: '2026-12-14' });
    expect(R.rangoDePeriodo(30, AHORA)).toEqual({ desde: '2026-11-15', hasta: '2026-12-14' });
    expect(R.rangoAnterior({ desde: '2026-12-08', hasta: '2026-12-14' })).toEqual({ desde: '2026-12-01', hasta: '2026-12-07' });
    expect(R.leerRango(new URLSearchParams('periodo=90'), AHORA)).toEqual({ desde: '2026-09-16', hasta: '2026-12-14' });
    expect(R.variacion(150, 100)).toBe(50);
    expect(R.variacion(1, 3)).toBe(-66.7);
    expect(R.variacion(5, 0)).toBeNull();
    expect(R.variacion(null, 3)).toBeNull();
  });

  it('CA2: solo cuentan las piezas publicadas en el período, con sus últimas métricas', async () => {
    const a = await publicada('instagram', '2026-12-10T09:15', [['2026-12-11', 300, 10], ['2026-12-13', 500, 20]]);
    const b = await publicada('instagram', '2026-12-12T18:40', [['2026-12-13', 200, null]]);
    const c = await publicada('facebook', '2026-12-08T00:00', [['2026-12-13', 150, null]]); // primer minuto del período
    const manual = await publicada('tiktok', '2026-12-13T09:05');
    await publicada('instagram', '2026-12-07T23:59', [['2026-12-13', 9999, 1]]); // período anterior
    await publicada('instagram', '2026-12-15T00:00', [['2026-12-15', 9999, 1]]); // después
    await admin.query(`insert into piezas (cuenta_social_id, formato, estado, programada_para) values ($1, 'imagen', 'aprobada', now())`, [cuenta.instagram]);

    const r = await R.resultados(panel(), rango);
    expect(r.piezas.map((p) => p.id)).toEqual([manual, b, a, c]);
    expect(r.totales).toMatchObject({ piezas: 4, alcance: 850, guardados: 20, reproducciones: null });
    expect(r.totales_anterior).toMatchObject({ piezas: 1, alcance: 9999, guardados: 1 });
    expect(r.variacion).toMatchObject({ piezas: 300, alcance: -91.5, guardados: 1900, reproducciones: null });
    expect(r.piezas.find((p) => p.id === manual)).toMatchObject({ sin_metricas: true, alcance: null });
    expect(r.por_red).toEqual([
      { clave: 'instagram', piezas: 2, medidas: 2, alcance: 700, alcance_promedio: 350 },
      { clave: 'facebook', piezas: 1, medidas: 1, alcance: 150, alcance_promedio: 150 },
      { clave: 'tiktok', piezas: 1, medidas: 0, alcance: 0, alcance_promedio: null },
    ]);
    // Hora de Lima: 0:00, 9:05 y 9:15, 18:40.
    expect(r.por_hora.map((g) => [g.clave, g.piezas, g.alcance_promedio])).toEqual([
      ['00', 1, 150],
      ['09', 2, 500],
      ['18', 1, 200],
    ]);
    // Sin las columnas del Paso 9.
    expect(r.por_combinacion).toBeNull();
    expect(r.por_contexto).toBeNull();
  });

  it('con las columnas del Paso 9 agrupa por combinación y por tipo de contexto', async () => {
    await admin.query(`alter table piezas add column combinacion text, add column contexto jsonb`);
    const a = await publicada('instagram', '2026-12-10T09:15', [['2026-12-13', 500, null]]);
    const b = await publicada('instagram', '2026-12-11T10:00', [['2026-12-13', 100, null]]);
    const c = await publicada('facebook', '2026-12-12T10:00', [['2026-12-13', 300, null]]);
    await admin.query(`update piezas set combinacion = 'solo_video', contexto = '{"tipo":"fecha","nombre":"Navidad"}' where id = $1`, [a]);
    await admin.query(`update piezas set combinacion = 'texto_imagen', contexto = '{"tipo":"distrito"}' where id = any($1)`, [[b, c]]);
    const r = await R.resultados(panel(), rango);
    expect(r.por_combinacion!.map((g) => [g.clave, g.alcance_promedio])).toEqual([
      ['solo_video', 500],
      ['texto_imagen', 200],
    ]);
    expect(r.por_contexto!.map((g) => [g.clave, g.piezas])).toEqual([
      ['fecha', 1],
      ['distrito', 2],
    ]);
  });

  it('la API valida el período y el rango con el formato de error común', async () => {
    await publicada('instagram', '2026-12-10T09:15', [['2026-12-13', 500, null]]);
    const ok = await rutaResultados.GET(new Request('http://panel/api/markana/resultados?desde=2026-12-08&hasta=2026-12-14'), {
      params: Promise.resolve({ marca: 'markana' }),
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ desde: '2026-12-08', hasta: '2026-12-14', totales: { piezas: 1, alcance: 500 } });
    for (const [q, codigo] of [
      ['periodo=14', 'PERIODO_INVALIDO'],
      ['desde=2026-12-14&hasta=2026-12-01', 'RANGO_INVALIDO'],
      ['desde=2025-01-01&hasta=2026-12-14', 'RANGO_INVALIDO'],
      ['desde=ayer', 'RANGO_INVALIDO'],
    ]) {
      const r = await rutaResultados.GET(new Request(`http://panel/api/markana/resultados?${q}`), { params: Promise.resolve({ marca: 'markana' }) });
      expect(r.status, q).toBe(400);
      expect((await r.json()).error.codigo).toBe(codigo);
    }
  });
});

describe('HU-27 · último reporte del Analista', () => {
  async function pasoAnalista(salida: string, estado = 'ok', cuando = '2026-12-14T12:05:00Z') {
    const { rows: e } = await admin.query(`insert into ejecuciones (tipo, estado) values ('plan_semanal', 'ok') returning id`);
    await admin.query(
      `insert into pasos_ejecucion (ejecucion_id, agente_id, modelo_id, estado, salida, actualizado_en)
       select $1, a.id, (select id from modelos_ia limit 1), $2, $3, $4 from agentes a where a.clave = 'analista'`,
      [e[0].id, estado, salida, cuando],
    );
    return e[0].id as string;
  }
  const pedir = () => rutaReporte.GET(new Request('http://panel/api/markana/reportes/ultimo'), { params: Promise.resolve({ marca: 'markana' }) });

  it('404 mientras no hay reporte', async () => {
    const r = await pedir();
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe('SIN_REPORTE');
  });

  it('el último que terminó bien, con el resumen de sus piezas', async () => {
    const mejor = await publicada('instagram', '2026-12-10T09:15', [], 'Frappé de chocolate para la fiesta.\n\n#MarkanaCafe');
    await pasoAnalista(JSON.stringify({ aprendizajes: ['viejo'], confianza: 'alta' }), 'ok', '2026-12-07T12:05:00Z');
    const ejecucion = await pasoAnalista(
      JSON.stringify({
        semana: { desde: '2026-12-07', hasta: '2026-12-13' },
        piezas_analizadas: 4,
        mejores: [{ pieza_id: mejor, por_que: 'Las manos con el frappé.' }],
        peores: [],
        aprendizajes: ['Las manos con la bebida rinden más.'],
        cambios_proxima_semana: ['Más reels de 12 segundos.'],
        confianza: 'media',
      }),
    );
    await pasoAnalista('{"confianza":"alta"}', 'error', '2026-12-14T13:00:00Z'); // falló: no cuenta
    const r = await pedir();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      ejecucion_id: ejecucion,
      creado_en: '2026-12-14T12:05:00.000Z',
      semana: { desde: '2026-12-07', hasta: '2026-12-13' },
      piezas_analizadas: 4,
      mejores: [{ pieza_id: mejor, por_que: 'Las manos con el frappé.', resumen: 'Frappé de chocolate para la fiesta.', red: 'instagram' }],
      peores: [],
      aprendizajes: ['Las manos con la bebida rinden más.'],
      cambios_proxima_semana: ['Más reels de 12 segundos.'],
      confianza: 'media',
      texto: null,
    });
  });

  it('un reporte anterior a D2c (texto libre) se muestra tal cual', async () => {
    await pasoAnalista('La semana fue buena: repite los frappés.');
    expect(await R.ultimoReporte(panel())).toMatchObject({ texto: 'La semana fue buena: repite los frappés.', confianza: null, aprendizajes: [] });
  });
});
