// E2c: Ajustes › Medios (HU-29) y Ajustes › Estilo (HU-30) contra la base local, con sus
// criterios de aceptación. Necesita: docker compose up -d db && npm run test:db

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { TarjetaMedio } from '../../lib/medios';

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

const M = await import('../../lib/medios');
const E = await import('../../lib/estilo');
const P = await import('../../lib/piezas');
const { db, cerrarPools } = await import('../../lib/db');
const rutaMedios = await import('../../app/api/[marca]/medios/route');
const rutaMedio = await import('../../app/api/[marca]/medios/[tipo]/route');
const rutaEstilo = await import('../../app/api/[marca]/estilo/route');
const rutaProbar = await import('../../app/api/[marca]/estilo/probar/route');

const admin = (base: string) =>
  new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT), database: base, user: 'postgres', password: clave('POSTGRES_PASSWORD') });
const adminM = admin('markana');
const adminC = admin('consultora');

const AHORA = new Date('2026-12-15T15:00:00Z');

beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
});
afterAll(async () => {
  await adminM.end();
  await adminC.end();
  await cerrarPools();
});

const REGLAS_INICIALES = `delete from reglas_estilo;
  insert into reglas_estilo (tipo, valor) values ('max_emojis', '2'), ('max_hashtags', '3'), ('max_exclamaciones', '1'),
    ('frase_prohibida', 'descubre'), ('frase_prohibida', 'sumérgete');`;

beforeEach(async () => {
  for (const a of [adminM, adminC]) {
    await a.query('truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos cascade');
    await a.query('delete from medios_generados');
    await a.query(`update medios_config set habilitado = false, respaldo_id = null, limite_mensual_usd = 10,
                     proveedor_id = (select id from proveedores_medios where clave = case medios_config.tipo when 'imagen' then 'vertex_gemini_imagen' when 'video' then 'vertex_veo' when 'voz' then 'google_tts_chirp3' else 'vertex_lyria' end)`);
    await a.query(REGLAS_INICIALES);
  }
});

async function nuevaPieza(texto = 'Tu evento merece un buen café. Reserva tu fecha.') {
  const { rows: cuenta } = await adminM.query(
    `insert into cuentas_sociales (red, handle, publica_auto) values ('instagram', '@prueba_e2c', true)
     on conflict do nothing returning id`,
  );
  const id = cuenta[0]?.id ?? (await adminM.query(`select id from cuentas_sociales where handle = '@prueba_e2c'`)).rows[0].id;
  const { rows } = await adminM.query(
    `insert into piezas (cuenta_social_id, formato, idea, texto, programada_para)
     values ($1, 'imagen', 'Idea', $2, '2026-12-17 12:30-05') returning id`,
    [id, texto],
  );
  return rows[0].id as string;
}

const ctx = <P extends Record<string, string>>(params: P, marca = 'markana') => ({ params: Promise.resolve({ marca, ...params }) });
const pedir = (metodo: string, cuerpo?: unknown) =>
  new Request('http://panel/api', { method: metodo, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });

describe('HU-29 · Ajustes › Medios', () => {
  it('GET: una tarjeta por tipo, con el gasto del mes en hora de Lima y sin el simulado en la lista', async () => {
    const { rows } = await adminM.query(`select id, $1::uuid as pieza from proveedores_medios where clave = 'flux'`, [await nuevaPieza()]);
    // 30 de noviembre a las 23:00 en Lima es diciembre en UTC, pero cuenta para noviembre.
    await adminM.query(
      `insert into medios_generados (pieza_id, proveedor_id, tipo, prompt, estado, costo_usd, creado_en) values
         ($2, $1, 'imagen', 'a', 'ok', 1.25, now()), ($2, $1, 'imagen', 'b', 'ok', 0.5, now()), ($2, $1, 'imagen', 'c', 'ok', 9, '2026-11-30 23:00-05')`,
      [rows[0].id, rows[0].pieza],
    );
    const r = await rutaMedios.GET(pedir('GET'), ctx({}));
    expect(r.status).toBe(200);
    const { medios } = await r.json();
    expect(medios.map((m: TarjetaMedio) => m.tipo)).toEqual(['imagen', 'video', 'voz', 'musica']);
    const [imagen, video, voz, musica] = medios as TarjetaMedio[];
    // D155: Gemini-TTS no tiene es-US y queda inactivo; la voz es Chirp 3 HD.
    expect(voz).toMatchObject({ activo: false, proveedor: 'google_tts_chirp3', unidad: 'por carácter' });
    expect(voz.proveedores.map((p) => p.clave).sort()).toEqual(['elevenlabs', 'google_tts_chirp3']);
    expect(musica).toMatchObject({ activo: false, proveedor: 'vertex_lyria', unidad: 'por 30 s' });
    expect(imagen).toMatchObject({ activo: false, proveedor: 'vertex_gemini_imagen', respaldo: null, limite_usd: 10, gasto_mes_usd: 1.75, unidad: 'por imagen' });
    expect(video).toMatchObject({ proveedor: 'vertex_veo', gasto_mes_usd: 0, unidad: 'por segundo' });
    // D155: Imagen se retiró (inactivo); Gemini 2.5 Flash Image ya trae su ID y su costo.
    expect(imagen.proveedores.map((p) => p.clave).sort()).toEqual(['flux', 'kling_imagen', 'vertex_gemini_imagen']);
    expect(imagen.proveedores.find((p) => p.clave === 'vertex_gemini_imagen')).toMatchObject({ costo_unidad_usd: 0.039, falta: null });
    expect(imagen.proveedores.find((p) => p.clave === 'flux')!.falta).toMatch(/falta el ID del modelo/);
    expect(imagen.proveedores.find((p) => p.clave === 'flux')).toMatchObject({ costo_unidad_usd: 0.014 });
  });

  it('CA1: cambiar imagen de Vertex a FLUX lo deja en medios_config y conserva el interruptor', async () => {
    await M.cambiarMedio(db('markana'), 'imagen', { activo: true });
    const r = await rutaMedio.PATCH(pedir('PATCH', { proveedor: 'flux', limite_usd: 5 }), ctx({ tipo: 'imagen' }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ tipo: 'imagen', proveedor: 'flux', activo: true, limite_usd: 5 });
    const { rows } = await adminM.query(
      `select p.clave, m.habilitado, m.limite_mensual_usd::float8 as limite from medios_config m join proveedores_medios p on p.id = m.proveedor_id where m.tipo = 'imagen'`,
    );
    expect(rows).toEqual([{ clave: 'flux', habilitado: true, limite: 5 }]);
  });

  it('el cuerpo de la historia: { proveedor, activo, limite_usd } de una vez', async () => {
    const r = await M.cambiarMedio(db('markana'), 'video', { proveedor: 'kling_video', activo: true, limite_usd: 7.5 });
    expect(r).toMatchObject({ proveedor: 'kling_video', activo: true, limite_usd: 7.5 });
    expect((await M.cambiarMedio(db('markana'), 'video', { activo: false })).activo).toBe(false);
  });

  it('respaldo: distinto del principal; si el principal pasa a ser el respaldo, el respaldo se quita', async () => {
    const r = await M.cambiarMedio(db('markana'), 'imagen', { respaldo: 'flux' });
    expect(r.respaldo).toBe('flux');
    await expect(M.cambiarMedio(db('markana'), 'imagen', { respaldo: 'vertex_gemini_imagen' })).rejects.toMatchObject({ estado: 400, codigo: 'RESPALDO_IGUAL' });
    expect((await M.cambiarMedio(db('markana'), 'imagen', { proveedor: 'flux' })).respaldo).toBeNull();
    expect((await M.cambiarMedio(db('markana'), 'imagen', { respaldo: null })).respaldo).toBeNull();
  });

  it('CA4: un límite negativo responde 400 con el formato de error común', async () => {
    const r = await rutaMedio.PATCH(pedir('PATCH', { limite_usd: -1 }), ctx({ tipo: 'video' }));
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: { codigo: 'DATOS_INVALIDOS', mensaje: 'El límite mensual no puede ser negativo.' } });
  });

  it('rechaza un proveedor de otro tipo, el simulado, un tipo que no existe y campos de más', async () => {
    const casos: [string, unknown, number, string][] = [
      ['imagen', { proveedor: 'kling_video' }, 400, 'PROVEEDOR_INVALIDO'],
      ['imagen', { proveedor: 'simulado_imagen' }, 400, 'PROVEEDOR_INVALIDO'],
      ['imagen', { respaldo: 'no_existe' }, 400, 'PROVEEDOR_INVALIDO'],
      ['audio', { activo: true }, 404, 'TIPO_NO_EXISTE'],
      ['imagen', { secreto: 'x' }, 400, 'DATOS_INVALIDOS'],
      ['imagen', {}, 400, 'DATOS_INVALIDOS'],
      ['imagen', { limite_usd: '5' }, 400, 'DATOS_INVALIDOS'],
    ];
    for (const [tipo, cuerpo, estado, codigo] of casos) {
      const r = await rutaMedio.PATCH(pedir('PATCH', cuerpo), ctx({ tipo }));
      expect([r.status, (await r.json()).error.codigo], JSON.stringify(cuerpo)).toEqual([estado, codigo]);
    }
    // Nada cambió.
    const [imagen] = await M.listarMedios(db('markana'));
    expect(imagen).toMatchObject({ proveedor: 'vertex_gemini_imagen', respaldo: null, activo: false, limite_usd: 10 });
  });

  it('cada marca tiene su interruptor: cambiar la consultora no toca a Markana', async () => {
    const r = await rutaMedio.PATCH(pedir('PATCH', { proveedor: 'flux', activo: true }), ctx({ tipo: 'imagen' }, 'consultora'));
    expect(r.status).toBe(200);
    expect((await M.listarMedios(db('markana')))[0]).toMatchObject({ proveedor: 'vertex_gemini_imagen', activo: false });
    expect((await M.listarMedios(db('consultora')))[0]).toMatchObject({ proveedor: 'flux', activo: true });
  });
});

describe('HU-30 · Ajustes › Estilo', () => {
  const estilo = (cambios: Partial<Awaited<ReturnType<typeof E.leerEstilo>>> = {}) => ({
    max_emojis: 2,
    max_hashtags: 3,
    max_exclamaciones: 1,
    frases_prohibidas: ['descubre', 'sumérgete'],
    ...cambios,
  });

  it('GET devuelve los máximos y las frases', async () => {
    const r = await rutaEstilo.GET(pedir('GET'), ctx({}));
    expect(await r.json()).toEqual(estilo());
  });

  it('CA1: con máximo de emojis 2, un texto con 3 muestra el problema', async () => {
    const r = await rutaProbar.POST(pedir('POST', { texto: 'Café ☕ frappé 🥤 y fiesta 🎉. Reserva tu fecha.' }), ctx({}));
    expect(await r.json()).toEqual({ ok: false, problemas: ['Tiene 3 emojis; el máximo es 2.'] });
    const bien = await rutaProbar.POST(pedir('POST', { texto: 'Un buen café donde estés. Reserva tu fecha.\n\n#MarkanaCafe #Lima' }), ctx({}));
    expect(await bien.json()).toEqual({ ok: true, problemas: [] });
  });

  it('PUT guarda todo de una vez, sin frases repetidas, y la prueba usa lo nuevo', async () => {
    const r = await rutaEstilo.PUT(pedir('PUT', estilo({ max_emojis: 3, frases_prohibidas: ['descubre', ' Imperdible ', 'imperdible', 'Sumérgete', 'sumergete'] })), ctx({}));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual(estilo({ max_emojis: 3, frases_prohibidas: ['descubre', 'Imperdible', 'Sumérgete'] }));
    const { rows } = await adminM.query(`select tipo, valor from reglas_estilo where tipo like 'max_%' order by tipo`);
    expect(rows).toEqual([{ tipo: 'max_emojis', valor: '3' }, { tipo: 'max_exclamaciones', valor: '1' }, { tipo: 'max_hashtags', valor: '3' }]);
    const p = await E.probar(db('markana'), { texto: 'Un evento imperdible ☕🥤🎉.' });
    expect(p).toEqual({ ok: false, problemas: ['Usa la frase prohibida "Imperdible".'] });
  });

  it('PUT fuera de rango responde 400 y no cambia nada', async () => {
    const casos = [
      [estilo({ max_emojis: 6 }), 'El máximo de emojis va de 0 a 5.'],
      [estilo({ max_hashtags: -1 }), 'El máximo de hashtags va de 0 a 10.'],
      [estilo({ max_exclamaciones: 1.5 }), 'El máximo de exclamaciones va de 0 a 3.'],
      [estilo({ frases_prohibidas: ['a'] }), 'Cada frase prohibida tiene al menos 2 letras.'],
      [{ max_emojis: 2 }, null],
    ] as const;
    for (const [cuerpo, mensaje] of casos) {
      const r = await rutaEstilo.PUT(pedir('PUT', cuerpo), ctx({}));
      expect(r.status).toBe(400);
      const { error } = await r.json();
      expect(error.codigo).toBe('DATOS_INVALIDOS');
      if (mensaje) expect(error.mensaje).toBe(mensaje);
    }
    expect(await E.leerEstilo(db('markana'))).toEqual(estilo());
  });

  it('probar con reglas sin guardar (la pantalla prueba antes de guardar)', async () => {
    const p = await E.probar(db('markana'), { texto: '¡Hola! Reserva tu fecha.', reglas: estilo({ max_exclamaciones: 0 }) });
    expect(p.problemas).toEqual(['Tiene 1 exclamaciones; el máximo es 0.']);
    await expect(E.probar(db('markana'), { texto: 'x', reglas: { max_emojis: 2 } })).rejects.toMatchObject({ estado: 400 });
  });

  it('CA3: al aprobar se revisa con las reglas vigentes; una pieza que ya no cumple no se aprueba', async () => {
    const id = await nuevaPieza('¡Tu evento merece un buen café! Reserva tu fecha.');
    await E.guardarEstilo(db('markana'), estilo({ max_exclamaciones: 0 }));
    await expect(P.aprobar(db('markana'), id, {}, AHORA)).rejects.toMatchObject({
      estado: 400,
      codigo: 'ESTILO',
      message: 'Antes de aprobar, corrige el texto: Tiene 1 exclamaciones; el máximo es 0.',
    });
    await E.guardarEstilo(db('markana'), estilo());
    expect((await P.aprobar(db('markana'), id, {}, AHORA)).estado).toBe('aprobada');
  });
});
