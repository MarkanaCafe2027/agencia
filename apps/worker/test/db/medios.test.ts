// Paso 8.1 y 8.2 (E2a) contra la base local de Markana: 005_medios.sql, el plan con medios
// simulados, el presupuesto (HU-29 CA2), el respaldo y las referencias. El bucket va en memoria.
// Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { almacenEnMemoria } from '../../src/almacen.ts';
import { duracion } from '../../src/medios/ffmpeg.ts';
import type { GeneradorMedios, PedidoMedio } from '../../src/medios/index.ts';
import { generarMediosDePiezas, type PiezaParaMedios } from '../../src/medios/piezas.ts';
import { planSemanal } from '../../src/plan-semanal.ts';
import { clipConAcercamiento } from '../../src/medios/ffmpeg.ts';
import { leerGrabacion, reproducir } from '../grabadora.ts';
import { AHORA, IAGrabada, RAIZ, RESPUESTAS_EQUIPO, deps, REVISION_OK, copywriterQueCorrige, correccionesDeEstilo, equipoPlan, esqueleto, pieza, plan, poolAdmin, poolWorker, prepararBase } from '../ayuda.ts';

const worker = poolWorker();
const admin = poolAdmin();

beforeAll(() => {
  for (const script of ['scripts/reset-db-local.mjs', 'scripts/cargar-skills.mjs']) {
    const r = spawnSync('node', [script, ...(script.includes('skills') ? ['markana'] : [])], { cwd: RAIZ, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`${script}: ${r.stderr}`);
  }
}, 120_000);
beforeEach(async () => {
  await prepararBase(admin);
  await admin.query(`update medios_config set habilitado = false, limite_mensual_usd = 10,
                       proveedor_id = (select id from proveedores_medios where clave = case medios_config.tipo when 'imagen' then 'vertex_gemini_imagen' when 'video' then 'vertex_veo'
                                                           when 'voz' then 'google_tts_chirp3' else 'vertex_lyria' end),
                       respaldo_id = null`);
  await admin.query(`delete from proveedores_medios where clave like 'prueba_%'`);
  await admin.query(`delete from reglas_estilo where valor = 'cafecito rico'`);
  await admin.query(`update proveedores_medios set modelo = 'MODELO_FLUX', costo_unidad_usd = 0.014 where clave = 'flux'`);
  await admin.query(`update proveedores_medios set modelo = 'MODELO_KLING_VIDEO', costo_unidad_usd = 0.112 where clave = 'kling_video'`);
});
afterAll(async () => {
  await worker.end();
  await admin.end();
});

const filas = async (sql: string, params: unknown[] = []) => (await admin.query(sql, params)).rows;

async function nuevaPieza(cambios: Partial<PiezaParaMedios> = {}): Promise<PiezaParaMedios> {
  const [r] = await filas(
    `insert into piezas (cuenta_social_id, formato, idea, texto, programada_para)
     select id, 'imagen', 'Idea', 'Texto', $1::timestamptz + interval '1 day' from cuentas_sociales where red = 'instagram' returning id`,
    [AHORA],
  );
  return {
    id: r.id, formato: 'imagen', combinacion: 'texto_imagen', modo_fuente: 'libro_marca', referencias: [],
    arte: { prompts: [{ prompt: 'Paper cup on a light wooden table, no text, no logo' }] }, guion: {}, ...cambios,
  };
}

async function proveedorDePrueba(clave: string, tipo: 'imagen' | 'video', costo: number) {
  const [r] = await filas(
    `insert into proveedores_medios (clave, nombre, tipo, modelo, costo_unidad_usd) values ($1, $2, $3, 'prueba', $4) returning id`,
    [clave, `Proveedor ${clave}`, tipo, costo],
  );
  return r.id as string;
}

const imagenFalsa = async () => sharp({ create: { width: 1080, height: 1350, channels: 3, background: { r: 230, g: 240, b: 235 } } }).jpeg().toBuffer();

function generadorFalso(costoUsd: number, falla = false): GeneradorMedios & { pedidos: PedidoMedio[] } {
  const pedidos: PedidoMedio[] = [];
  return {
    pedidos,
    async generar(p) {
      pedidos.push(p);
      if (falla) throw new Error('el proveedor no responde');
      return { bytes: await imagenFalsa(), mime: 'image/jpeg', costoUsd };
    },
  };
}

describe('005_medios.sql', () => {
  it('trae los 21 proveedores (8 de 005, 6 de audio en 006, Gemini Image en 016, Kling 4 en 025 y Higgsfield en 026 y 027), los interruptores apagados y las reglas de CLAUDE.md', async () => {
    expect((await filas('select clave from proveedores_medios order by clave')).map((r) => r.clave)).toEqual([
      'elevenlabs', 'flux', 'google_tts_chirp3', 'google_tts_gemini', 'higgsfield_kling3', 'higgsfield_kling3_4k', 'higgsfield_seedance', 'higgsfield_wan3', 'kling_4', 'kling_4_flash', 'kling_imagen', 'kling_video', 'runway', 'simulado_imagen',
      'simulado_musica', 'simulado_video', 'simulado_voz', 'vertex_gemini_imagen', 'vertex_imagen', 'vertex_lyria', 'vertex_veo',
    ]);
    expect(await filas(`select m.tipo, p.clave, m.habilitado from medios_config m join proveedores_medios p on p.id = m.proveedor_id order by m.tipo`))
      .toEqual([
        { tipo: 'imagen', clave: 'vertex_gemini_imagen', habilitado: false }, { tipo: 'musica', clave: 'vertex_lyria', habilitado: false },
        { tipo: 'video', clave: 'kling_4_flash', habilitado: false }, { tipo: 'voz', clave: 'google_tts_chirp3', habilitado: false },
      ]);
    expect((await filas(`select secreto from proveedores_medios where clave = 'flux'`))[0].secreto).toBe('markana-flux-key');
    const reglas = await filas(`select tipo, valor from reglas_estilo where tipo like 'max_%' order by tipo`);
    expect(reglas).toEqual([{ tipo: 'max_emojis', valor: '2' }, { tipo: 'max_exclamaciones', valor: '1' }, { tipo: 'max_hashtags', valor: '3' }]);
  });

  it('016 (D155): solo Google con IDs y costos reales; Imagen y Gemini-TTS inactivos; voces Chirp 3 HD es-US', async () => {
    expect(await filas(`select clave, modelo, costo_unidad_usd::float8 as costo, activo from proveedores_medios
                         where clave in ('vertex_gemini_imagen', 'vertex_imagen', 'vertex_veo', 'vertex_lyria', 'google_tts_chirp3', 'google_tts_gemini') order by clave`))
      .toEqual([
        { clave: 'google_tts_chirp3', modelo: 'chirp-3-hd', costo: 0.00003, activo: true },
        { clave: 'google_tts_gemini', modelo: 'gemini-2.5-flash-tts', costo: null, activo: false },
        { clave: 'vertex_gemini_imagen', modelo: 'gemini-2.5-flash-image', costo: 0.039, activo: true },
        { clave: 'vertex_imagen', modelo: 'imagen-3.0-capability-001', costo: 0.04, activo: false },
        { clave: 'vertex_lyria', modelo: 'lyria-002', costo: 0.06, activo: true },
        { clave: 'vertex_veo', modelo: 'veo-3.1-generate-001', costo: 0.2, activo: true },
      ]);
    expect(await filas(`select v.clave, p.clave as proveedor, v.voz_id, v.idioma from voces v join proveedores_medios p on p.id = v.proveedor_id order by v.clave`))
      .toEqual([
        { clave: 'barista', proveedor: 'google_tts_chirp3', voz_id: 'es-US-Chirp3-HD-Puck', idioma: 'es-US' },
        { clave: 'cliente', proveedor: 'google_tts_chirp3', voz_id: 'es-US-Chirp3-HD-Leda', idioma: 'es-US' },
        { clave: 'narradora', proveedor: 'google_tts_chirp3', voz_id: 'es-US-Chirp3-HD-Kore', idioma: 'es-US' },
      ]);
    await expect(admin.query(`select usar_proveedor('imagen', 'vertex_imagen')`)).rejects.toThrow(/No hay un proveedor activo de imagen con la clave vertex_imagen/);
    await admin.query(`select usar_proveedor('imagen', 'vertex_gemini_imagen')`);
  });

  it('usar_proveedor mueve el interruptor y rechaza una clave de otro tipo', async () => {
    await admin.query(`select usar_proveedor('imagen', 'flux')`);
    expect((await filas(`select p.clave, m.habilitado from medios_config m join proveedores_medios p on p.id = m.proveedor_id where m.tipo = 'imagen'`))[0])
      .toEqual({ clave: 'flux', habilitado: true });
    await expect(admin.query(`select usar_proveedor('imagen', 'kling_video')`)).rejects.toThrow(/No hay un proveedor activo/);
  });

  it('el worker no puede mover el interruptor; sí registrar lo que genera', async () => {
    await expect(worker.query(`update medios_config set habilitado = true`)).rejects.toThrow(/permission denied/);
    await expect(worker.query(`select count(*) from medios_generados`)).resolves.toBeTruthy();
  });

  it('un límite negativo no se puede guardar (HU-29 CA4)', async () => {
    await expect(admin.query(`update medios_config set limite_mensual_usd = -1`)).rejects.toThrow(/check/);
  });
});

describe('plan con medios simulados (8.1)', () => {
  it('cada pieza texto_imagen sale con su imagen SIMULADO en el bucket, costo cero y etiqueta de IA; el carrusel con 3 y solo texto sin nada', async () => {
    const almacen = almacenEnMemoria('markana-local');
    const ia = new IAGrabada({ ...equipoPlan() });
    const r = await planSemanal({ ...deps(worker, ia), almacen, medios: { modo: 'simulado' } });
    // 4 con imagen, 1 carrusel y 1 solo texto (HU-07 CA2: el plan mezcla 3 combinaciones).
    expect(r).toMatchObject({ estado: 'ok', piezas: 6, conMedios: 5 });

    const piezas = await filas(`select id, archivo, etiqueta_ia, alerta, modo_fuente from piezas where combinacion = 'texto_imagen' order by programada_para`);
    expect(piezas).toHaveLength(4);
    for (const p of piezas) {
      expect(p.archivo).toMatch(new RegExp(`^medios/2026/12/${p.id}/[0-9a-f-]+\\.jpg$`));
      expect(p).toMatchObject({ etiqueta_ia: true, alerta: null, modo_fuente: 'libro_marca' });
      const meta = await sharp(almacen.archivos.get(p.archivo)!.bytes).metadata();
      expect([meta.width, meta.height]).toEqual([1080, 1350]);
    }
    const medios = await filas(`select p.clave, m.estado, m.costo_usd::float8 as costo, m.tipo from medios_generados m join proveedores_medios p on p.id = m.proveedor_id`);
    expect(medios).toHaveLength(7);
    expect(await filas(`select archivo, etiqueta_ia from piezas where combinacion = 'solo_texto'`)).toEqual([{ archivo: null, etiqueta_ia: false }]);
    expect(medios.every((m) => m.clave === 'simulado_imagen' && m.estado === 'ok' && m.costo === 0 && m.tipo === 'imagen')).toBe(true);
  });

  it('un video junta sus escenas con el cierre en un MP4 de 9:16 de al menos 10 s; foto tal cual y solo texto no generan nada', async () => {
    const almacen = almacenEnMemoria();
    const piezas = [
      pieza(0, {
        combinacion: 'texto_video', formato: 'reel',
        arte: { formato: '9:16', prompts: [{ prompt: 'Cold brew poured over ice', movimiento: 'slow zoom in' }, { prompt: 'Hands holding two cups' }] },
        guion: { escenas: [{ n: 1, segundos: 2 }, { n: 2, segundos: 2 }] },
      }),
      pieza(1, { modo_fuente: 'foto_tal_cual', referencias: ['00000000-0000-4000-8000-000000000001'] }),
      pieza(2, { combinacion: 'solo_texto', arte: {} }),
      pieza(5),
      pieza(4),
    ];
    const ia = new IAGrabada({ ...equipoPlan(plan(piezas)) });
    const r = await planSemanal({ ...deps(worker, ia), almacen, medios: { modo: 'simulado' } });
    expect(r).toMatchObject({ estado: 'ok', conMedios: 3 });

    const [video] = await filas(`select id, archivo from piezas where formato = 'reel'`);
    expect(video.archivo).toMatch(/\/montaje-[0-9a-f-]+\.mp4$/);
    // 4 s de escenas se alargan a 8,5 s y se suma el cierre de 1,5 s: el mínimo de 10 s.
    expect(await duracion(almacen.archivos.get(video.archivo)!.bytes)).toBeCloseTo(10, 0);
    const clips = await filas(`select segundos, formato, prompt, rol from medios_generados where pieza_id = $1 order by creado_en`, [video.id]);
    expect(clips).toEqual([
      { segundos: 2, formato: '9:16', prompt: 'Cold brew poured over ice. Camera: slow zoom in', rol: 'clip' },
      { segundos: 2, formato: '9:16', prompt: 'Hands holding two cups', rol: 'clip' },
    ]);
    expect(await filas(`select estado from montajes where pieza_id = $1`, [video.id])).toEqual([{ estado: 'ok' }]);
    const sinMedio = await filas(`select archivo, etiqueta_ia from piezas where modo_fuente = 'foto_tal_cual' or texto is not null and archivo is null`);
    expect(sinMedio.length).toBeGreaterThanOrEqual(2);
    expect(sinMedio.every((p) => p.archivo === null && p.etiqueta_ia === false)).toBe(true);
  }, 60_000);

  it('en modo real con el interruptor apagado no genera nada ni deja alerta', async () => {
    const ia = new IAGrabada({ ...equipoPlan() });
    const r = await planSemanal({ ...deps(worker, ia), almacen: almacenEnMemoria(), medios: { modo: 'real' } });
    expect(r).toMatchObject({ estado: 'ok', conMedios: 0 });
    expect(await filas(`select count(*)::int as n from medios_generados`)).toEqual([{ n: 0 }]);
    expect(await filas(`select count(*)::int as n from piezas where archivo is not null or alerta is not null`)).toEqual([{ n: 0 }]);
  });
});

describe('interruptor, presupuesto y respaldo (8.2, HU-29)', () => {
  it('CA1: con FLUX en imagen, la fila de medios_generados queda con FLUX', async () => {
    await admin.query(`select usar_proveedor('imagen', 'flux')`);
    const flux = generadorFalso(0.014);
    const p = await nuevaPieza();
    const [r] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real', generadores: { flux } } }, [p], 'Markana Café');
    expect(r.estado).toBe('ok');
    expect(await filas(`select p.clave, m.costo_usd::float8 as costo from medios_generados m join proveedores_medios p on p.id = m.proveedor_id`))
      .toEqual([{ clave: 'flux', costo: 0.014 }]);
  });

  it('CA2: con US$4.80 gastados de US$5, un video de US$0.50 no se genera, la pieza queda con alerta y llega el aviso', async () => {
    const id = await proveedorDePrueba('prueba_video', 'video', 0.1);
    await admin.query(`update medios_config set proveedor_id = $1, habilitado = true, limite_mensual_usd = 5 where tipo = 'video'`, [id]);
    const previa = await nuevaPieza();
    await admin.query(`insert into medios_generados (pieza_id, proveedor_id, tipo, prompt, estado, costo_usd, creado_en)
                       values ($1, $2, 'video', 'antes', 'ok', 4.80, $3)`, [previa.id, id, AHORA]);
    const caro = generadorFalso(0.5);
    const p = await nuevaPieza({ combinacion: 'texto_video', guion: { escenas: [{ segundos: 5 }] } });
    const [r] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real', generadores: { prueba_video: caro } } }, [p], 'Markana Café');
    expect(r.estado).toBe('limite');
    expect(caro.pedidos).toHaveLength(0);
    expect((await filas(`select alerta from piezas where id = $1`, [p.id]))[0].alerta).toBe('Límite de gasto alcanzado');
    expect(await filas(`select tipo, enlace from avisos`)).toEqual([{ tipo: 'limite_gasto', enlace: '/ajustes' }]);
  });

  it('el gasto del mes anterior no cuenta', async () => {
    const id = await proveedorDePrueba('prueba_imagen', 'imagen', 1);
    await admin.query(`update medios_config set proveedor_id = $1, habilitado = true, limite_mensual_usd = 5 where tipo = 'imagen'`, [id]);
    const previa = await nuevaPieza();
    await admin.query(`insert into medios_generados (pieza_id, proveedor_id, tipo, prompt, estado, costo_usd, creado_en)
                       values ($1, $2, 'imagen', 'antes', 'ok', 4.80, '2026-11-30 12:00-05')`, [previa.id, id]);
    const p = await nuevaPieza();
    const [r] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real', generadores: { prueba_imagen: generadorFalso(1) } } }, [p], 'Markana Café');
    expect(r.estado).toBe('ok');
  });

  it('si el principal falla dos veces, usa el respaldo', async () => {
    const principal = await proveedorDePrueba('prueba_principal', 'imagen', 0);
    const respaldo = await proveedorDePrueba('prueba_respaldo', 'imagen', 0);
    await admin.query(`update medios_config set proveedor_id = $1, respaldo_id = $2, habilitado = true where tipo = 'imagen'`, [principal, respaldo]);
    const malo = generadorFalso(0, true);
    const bueno = generadorFalso(0);
    const p = await nuevaPieza();
    const [r] = await generarMediosDePiezas(
      { ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real', generadores: { prueba_principal: malo, prueba_respaldo: bueno } } },
      [p], 'Markana Café',
    );
    expect(r.estado).toBe('ok');
    expect(malo.pedidos).toHaveLength(2);
    expect(bueno.pedidos).toHaveLength(1);
    expect((await filas(`select p.clave, m.estado from medios_generados m join proveedores_medios p on p.id = m.proveedor_id order by m.creado_en`)).map((x) => `${x.clave}:${x.estado}`))
      .toEqual(['prueba_principal:error', 'prueba_principal:error', 'prueba_respaldo:ok']);
  });

  it('un proveedor con el modelo de ejemplo no se llama: la pieza queda con alerta y avisa', async () => {
    await admin.query(`select usar_proveedor('imagen', 'flux')`);
    const p = await nuevaPieza();
    const [r] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real' } }, [p], 'Markana Café');
    expect(r.estado).toBe('error');
    expect((await filas(`select alerta from piezas where id = $1`, [p.id]))[0].alerta).toMatch(/^No se pudo generar la imagen: Falta el ID del modelo de FLUX/);
    expect((await filas(`select tipo, enlace from avisos`))[0]).toEqual({ tipo: 'error', enlace: `/pieza/${p.id}` });
    expect(await filas(`select count(*)::int as n from medios_generados`)).toEqual([{ n: 0 }]);
  });
});

describe('adaptadores reales con respuestas grabadas (E2b)', () => {
  const imagenProveedor = () => sharp({ create: { width: 1536, height: 2048, channels: 3, background: { r: 221, g: 245, b: 236 } } }).jpeg().toBuffer();

  it('FLUX de punta a punta: la imagen llega al bucket en 1080x1350 y medios_generados guarda su costo', async () => {
    await admin.query(`update proveedores_medios set modelo = 'flux-kontext-pro', costo_unidad_usd = 0.04 where clave = 'flux'`);
    await admin.query(`select usar_proveedor('imagen', 'flux')`);
    const { entorno, pendientes } = reproducir(leerGrabacion('flux'), { imagen: await imagenProveedor() });
    const almacen = almacenEnMemoria();
    const p = await nuevaPieza();
    const [r] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen, medios: { modo: 'real', entorno } }, [p], 'Markana Café');
    expect(r.estado).toBe('ok');
    expect(pendientes).toEqual([]);
    const [m] = await filas(`select p.clave, m.estado, m.costo_usd::float8 as costo, m.archivo from medios_generados m join proveedores_medios p on p.id = m.proveedor_id`);
    expect(m).toMatchObject({ clave: 'flux', estado: 'ok', costo: 0.04 });
    const meta = await sharp(almacen.archivos.get(m.archivo)!.bytes).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1080, 1350]);
    expect((await filas(`select archivo, etiqueta_ia from piezas where id = $1`, [p.id]))[0]).toEqual({ archivo: m.archivo, etiqueta_ia: true });
  });

  it('sin la clave de FLUX pasa directo al respaldo, sin gastar intentos', async () => {
    await admin.query(`update proveedores_medios set modelo = 'flux-kontext-pro' where clave = 'flux'`);
    const respaldo = await proveedorDePrueba('prueba_respaldo', 'imagen', 0);
    await admin.query(`select usar_proveedor('imagen', 'flux')`);
    await admin.query(`update medios_config set respaldo_id = $1 where tipo = 'imagen'`, [respaldo]);
    const { entorno, vistos } = reproducir({ ...leerGrabacion('flux'), env: {} }, {});
    const p = await nuevaPieza();
    const [r] = await generarMediosDePiezas(
      { ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real', entorno, generadores: { prueba_respaldo: generadorFalso(0) } } },
      [p],
      'Markana Café',
    );
    expect(r.estado).toBe('ok');
    expect(vistos).toEqual([]);
    expect((await filas(`select p.clave, m.estado from medios_generados m join proveedores_medios p on p.id = m.proveedor_id`)).map((x) => `${x.clave}:${x.estado}`)).toEqual(['prueba_respaldo:ok']);
  });

  it('el presupuesto se estima con los segundos que cobra Kling: 6 s cuestan 10', async () => {
    await admin.query(`update proveedores_medios set modelo = 'fal-ai/kling-video/v2.1/pro/image-to-video' where clave = 'kling_video'`);
    await admin.query(`select usar_proveedor('video', 'kling_video')`);
    await admin.query(`update medios_config set limite_mensual_usd = 1 where tipo = 'video'`);
    const { entorno, vistos } = reproducir(leerGrabacion('kling_video'), {});
    const p = await nuevaPieza({ combinacion: 'texto_video', guion: { escenas: [{ segundos: 6 }] } });
    const [r] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real', entorno } }, [p], 'Markana Café');
    // 10 s x US$0.112 = US$1.12 > US$1: no se llama a FAL.
    expect(r.estado).toBe('limite');
    expect(vistos).toEqual([]);
  });

  it('Kling video de punta a punta: 5 s cobrados, clip recortado a 3 s', async () => {
    await admin.query(`update proveedores_medios set modelo = 'fal-ai/kling-video/v2.1/pro/image-to-video' where clave = 'kling_video'`);
    await admin.query(`select usar_proveedor('video', 'kling_video')`);
    const cuadro = await sharp({ create: { width: 360, height: 640, channels: 3, background: { r: 52, g: 194, b: 154 } } }).jpeg().toBuffer();
    const { entorno, pendientes } = reproducir(leerGrabacion('kling_video'), { video: await clipConAcercamiento(cuadro, 360, 640, 4) });
    const almacen = almacenEnMemoria();
    const p = await nuevaPieza({ combinacion: 'texto_video', guion: { escenas: [{ segundos: 3 }] } });
    const [r] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen, medios: { modo: 'real', entorno } }, [p], 'Markana Café');
    expect(r.estado).toBe('ok');
    expect(pendientes).toEqual([]);
    const [m] = await filas(`select costo_usd::float8 as costo, archivo, segundos from medios_generados`);
    expect(m.costo).toBeCloseTo(0.56);
    expect(await duracion(almacen.archivos.get(m.archivo)!.bytes)).toBeCloseTo(3, 1);
  }, 60_000);
});

describe('referencias', () => {
  it('manda la referencia del libro al generador y la registra; las archivadas no se usan', async () => {
    const almacen = almacenEnMemoria();
    await almacen.subir('marca/referencias/vaso.png', await imagenFalsa(), 'image/png');
    const [vaso] = await filas(`insert into referencias_marca (nombre, categoria, archivo) values ('vaso', 'producto', 'marca/referencias/vaso.png') returning id`);
    const [vieja] = await filas(`insert into referencias_marca (nombre, categoria, archivo, activa) values ('vieja', 'producto', 'marca/referencias/vieja.png', false) returning id`);
    await admin.query(`select usar_proveedor('imagen', 'flux')`);
    const flux = generadorFalso(0);
    const p = await nuevaPieza({ referencias: [vieja.id, 'ref_03'], arte: { referencias: [vaso.id], prompts: [{ prompt: 'cup' }] } });
    await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen, medios: { modo: 'real', generadores: { flux } } }, [p], 'Markana Café');
    expect(flux.pedidos[0].referencia?.ruta).toBe('marca/referencias/vaso.png');
    expect((await filas(`select referencias from medios_generados`))[0].referencias).toEqual([vaso.id]);
  });

  it('con foto_subida, la foto del dueño va primero y queda como foto_base', async () => {
    const almacen = almacenEnMemoria();
    await almacen.subir('marca/referencias/vaso.png', await imagenFalsa(), 'image/png');
    await almacen.subir('subidas/2026/12/foto.jpg', await imagenFalsa(), 'image/jpeg');
    const [vaso] = await filas(`insert into referencias_marca (nombre, categoria, archivo) values ('vaso', 'producto', 'marca/referencias/vaso.png') returning id`);
    const [foto] = await filas(`insert into referencias_marca (nombre, categoria, origen, archivo) values ('mi foto', 'foto', 'subida', 'subidas/2026/12/foto.jpg') returning id`);
    await admin.query(`select usar_proveedor('imagen', 'flux')`);
    const flux = generadorFalso(0);
    const p = await nuevaPieza({ modo_fuente: 'foto_subida', referencias: [vaso.id, foto.id] });
    await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen, medios: { modo: 'real', generadores: { flux } } }, [p], 'Markana Café');
    expect(flux.pedidos[0].referencia?.ruta).toBe('subidas/2026/12/foto.jpg');
    expect((await filas(`select foto_base from piezas where id = $1`, [p.id]))[0].foto_base).toBe(foto.id);
  });
});

describe('HU-29 CA3 y HU-30 CA2: el plan sigue lo que dice Ajustes', () => {
  const videoPieza = (n: number) =>
    pieza(n, {
      combinacion: 'texto_video', formato: 'reel', idea: `Video ${n}`,
      arte: { formato: '9:16', prompts: [{ prompt: 'Cold brew poured over ice' }] }, guion: { escenas: [{ segundos: 2 }] },
    });

  it('con el video apagado, el Director lo sabe y ninguna pieza de video entra al plan', async () => {
    // J1 (D161): un esqueleto con video vuelve al Director, que lo corrige.
    const conVideo = plan([videoPieza(0), pieza(1), videoPieza(2), pieza(3), pieza(4), pieza(5)]);
    const sinVideo = plan([pieza(0), pieza(1), pieza(2), pieza(3), pieza(4), pieza(5)]);
    const ia = new IAGrabada({ ...equipoPlan(sinVideo), director: [esqueleto(conVideo), esqueleto(sinVideo), REVISION_OK] });
    const r = await planSemanal({ ...deps(worker, ia), almacen: almacenEnMemoria(), medios: { modo: 'real' } });
    expect(r).toMatchObject({ estado: 'ok', piezas: 6, descartadas: [] });
    expect(ia.llamadasDe('director')[1].mensajes.at(-1)!.contenido).toContain(
      'el video está apagado en Ajustes › Medios: piezas.0 (texto_video), piezas.2 (texto_video)',
    );
    expect(await filas(`select count(*)::int as n from piezas where formato = 'reel'`)).toEqual([{ n: 0 }]);
    const director = JSON.stringify(ia.llamadasDe('director')[0]);
    expect(director).toContain('video: apagado (no propongas texto_video ni solo_video)');
    expect(director).toContain('imagen: apagada');
  });

  it('con el video encendido (o en modo simulado) las piezas de video sí entran', async () => {
    await admin.query(`update medios_config set habilitado = true where tipo = 'video'`);
    const piezas = [videoPieza(0), pieza(1), pieza(2), pieza(3), pieza(4)];
    const ia = new IAGrabada({ ...equipoPlan(plan(piezas)) });
    const r = await planSemanal({ ...deps(worker, ia), almacen: almacenEnMemoria(), medios: { modo: 'real', generadores: { vertex_veo: generadorFalso(0) } } });
    expect(r).toMatchObject({ estado: 'ok', piezas: 5 });
    expect(JSON.stringify(ia.llamadasDe('director')[0])).toContain('video: encendido');
  });

  it('HU-30 CA2: una frase prohibida nueva llega al Director y el revisor la detecta', async () => {
    await admin.query(`insert into reglas_estilo (tipo, valor) values ('frase_prohibida', 'cafecito rico')`);
    const piezas = [pieza(0, { texto: 'Un cafecito rico para tu evento. Reserva tu fecha.', idea: 'con la frase' }), pieza(1), pieza(2), pieza(3), pieza(4), pieza(5)];
    const equipo = equipoPlan(plan(piezas));
    const ia = new IAGrabada({ ...equipo, copywriter: copywriterQueCorrige(equipo, () => JSON.stringify({ texto: 'Otro cafecito rico.', hashtags: [] })) });
    const r = await planSemanal({ ...deps(worker, ia), almacen: almacenEnMemoria(), medios: { modo: 'real' } });
    expect(JSON.stringify(ia.llamadasDe('director')[0])).toContain('«cafecito rico»');
    expect(r).toMatchObject({ estado: 'ok', piezas: 5 });
    expect(r.estado === 'ok' && r.descartadas[0]).toMatch(/con la frase.*cafecito rico/);
    expect(JSON.stringify(correccionesDeEstilo(ia)[0])).toContain('cafecito rico');
  });
});
