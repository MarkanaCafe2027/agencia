// E3a (Pasos 8.3 a 8.6) contra la base local de Markana: 006_audio.sql, voces y música simuladas,
// el montaje final (10 a 15 s, subtítulos, -14 LUFS, HU-23 CA2), el presupuesto de voz y la voz
// del catálogo con su propio proveedor (HU-31 CA2). El bucket va en memoria.
// Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { COLOR } from '@agencia/estilo';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { almacenEnMemoria, type Almacen } from '../../src/almacen.ts';
import { musicaSimulada, vozSimulada } from '../../src/audio/simulado.ts';
import type { GeneradorVoz, PedidoVoz } from '../../src/audio/tipos.ts';
import { medirLufs } from '../../src/editor/render.ts';
import { clipConAcercamiento, duracion } from '../../src/medios/ffmpeg.ts';
import type { GeneradorMedios } from '../../src/medios/index.ts';
import { generarMediosDePiezas, type PiezaParaMedios } from '../../src/medios/piezas.ts';
import { planSemanal } from '../../src/plan-semanal.ts';
import { rehacerMontaje } from '../../src/montaje.ts';
import { muestraDeVoz } from '../../src/muestra-voz.ts';
import { AVISO_FALTA_VOZ } from '../../src/voz-propia.ts';
import { AHORA, IAGrabada, RAIZ, RESPUESTAS_EQUIPO, deps, equipoPlan, pieza, plan, poolAdmin, poolWorker, prepararBase } from '../ayuda.ts';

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
  // D155: Gemini-TTS queda inactivo (no tiene es-US); estas pruebas lo encienden para cubrir su camino.
  await admin.query(`update proveedores_medios set activo = true where clave = 'google_tts_gemini'`);
  await admin.query(`update medios_config set habilitado = false, limite_mensual_usd = 10, respaldo_id = null,
                       proveedor_id = (select id from proveedores_medios where clave = case medios_config.tipo when 'imagen' then 'vertex_gemini_imagen'
                                         when 'video' then 'vertex_veo' when 'voz' then 'google_tts_gemini' else 'vertex_lyria' end)`);
  await admin.query(`delete from proveedores_medios where clave like 'prueba_%'`);
  await admin.query(`update marca set voces_propias = false`); // D172
  await admin.query(`update voces set proveedor_id = (select id from proveedores_medios where clave = 'google_tts_gemini'),
                       voz_id = case clave when 'narradora' then 'VOZ_1' when 'barista' then 'VOZ_2' else 'VOZ_3' end, activa = true,
                       muestra_firma = null, muestra_archivo = null, muestra_estado = null, muestra_error = null`);
});
afterAll(async () => {
  await worker.end();
  await admin.end();
});

/** Un logo de prueba en el bucket (el de verdad no está en Git, D01). */
async function conLogo(almacen: Almacen) {
  const circulo = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><circle cx="200" cy="200" r="190" fill="${COLOR.verdeMarkana}"/></svg>`);
  await almacen.subir('marca/logos/logo_circulo_verde_principal.png', await sharp(circulo).png().toBuffer(), 'image/png');
  return almacen;
}

const filas = async (sql: string, params: unknown[] = []) => (await admin.query(sql, params)).rows;

async function lufsDe(video: Buffer): Promise<number> {
  const dir = await mkdtemp(join(tmpdir(), 'lufs-'));
  try {
    await writeFile(join(dir, 'v.mp4'), video);
    return await medirLufs(join(dir, 'v.mp4'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function tieneAudio(video: Buffer): Promise<boolean> {
  const dir = await mkdtemp(join(tmpdir(), 'pista-'));
  try {
    await writeFile(join(dir, 'v.mp4'), video);
    const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', join(dir, 'v.mp4')], { encoding: 'utf8' });
    return r.stdout.trim() === 'aac';
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const GUION = {
  escenas: [
    { n: 1, segundos: 4, visual: 'Manos sirviendo un frappé', texto_pantalla: 'Frappés al momento' },
    { n: 2, segundos: 4, visual: 'Latte art en un vaso de papel', texto_pantalla: 'Café para tu evento' },
  ],
  locucion: [{ voz: 'narradora', texto: 'Llevamos el café a tu evento.', desde_s: 0.5, intencion: 'cálida' }],
  musica: 'acústico suave',
  cierre: 'Reserva tu fecha',
};
const AUDIO = {
  modo: 'dialogo',
  lineas: [
    { voz: 'narradora', texto: 'Llevamos el café a tu evento.', estilo: 'cálida', desde_s: 0.5 },
    { voz: 'barista', texto: 'Escríbenos por WhatsApp y reserva tu fecha.', estilo: 'cercano', desde_s: 3 },
  ],
  musica: { prompt: 'Lo-fi cálido, 85 bpm, guitarra suave', duracion_s: 12 },
  mezcla: { musica_bajo_voz_db: -18, musica_sola_db: -10 },
};

describe('006_audio.sql', () => {
  it('3 voces del catálogo en es-US con Gemini-TTS, música y voz apagadas', async () => {
    expect(await filas(`select v.clave, v.idioma, p.clave as proveedor from voces v join proveedores_medios p on p.id = v.proveedor_id order by v.clave`)).toEqual([
      { clave: 'barista', idioma: 'es-US', proveedor: 'google_tts_gemini' },
      { clave: 'cliente', idioma: 'es-US', proveedor: 'google_tts_gemini' },
      { clave: 'narradora', idioma: 'es-US', proveedor: 'google_tts_gemini' },
    ]);
    expect(await filas(`select tipo, habilitado from medios_config where tipo in ('voz','musica') order by tipo`))
      .toEqual([{ tipo: 'musica', habilitado: false }, { tipo: 'voz', habilitado: false }]);
  });

  it('usar_voz cambia el proveedor de una voz y rechaza uno que no es de voz o una voz sin nombre', async () => {
    await admin.query(`select usar_voz('barista', 'elevenlabs', 'pNInz6obpgDQGcFmaJgB')`);
    expect(await filas(`select v.voz_id, p.clave from voces v join proveedores_medios p on p.id = v.proveedor_id where v.clave = 'barista'`))
      .toEqual([{ voz_id: 'pNInz6obpgDQGcFmaJgB', clave: 'elevenlabs' }]);
    await expect(admin.query(`select usar_voz('barista', 'vertex_lyria', 'x')`)).rejects.toThrow(/proveedor de voz/);
    await expect(admin.query(`select usar_voz('barista', 'elevenlabs', '  ')`)).rejects.toThrow(/Falta el nombre/);
    await expect(admin.query(`select usar_voz('locutor', 'elevenlabs', 'x')`)).rejects.toThrow(/No existe la voz/);
  });

  it('el worker lee las voces y guarda montajes, pero no cambia el catálogo', async () => {
    await expect(worker.query(`select count(*) from voces`)).resolves.toBeTruthy();
    await expect(worker.query(`update voces set voz_id = 'x'`)).rejects.toThrow(/permission denied/);
    await expect(worker.query(`select count(*) from montajes`)).resolves.toBeTruthy();
  });
});

describe('montaje con voz y música simuladas (8.3 a 8.5, HU-23 CA2)', () => {
  it('el reel sale con voces, música, subtítulos y cierre, en 10 a 15 s y a -14 LUFS ±1', async () => {
    const almacen = await conLogo(almacenEnMemoria());
    const piezas = [
      pieza(0, {
        combinacion: 'texto_video', formato: 'reel',
        arte: { formato: '9:16', prompts: [{ prompt: 'Hands pouring a frappe, garden, morning light' }, { prompt: 'Latte art in a paper cup' }] },
        guion: GUION, audio: AUDIO, montaje: { cierre: { texto: 'Reserva tu fecha', segundos: 1.5 } },
      }),
      ...[1, 2, 3, 4, 5].map((n) => pieza(n)),
    ];
    const ia = new IAGrabada({ ...equipoPlan(plan(piezas)) });
    const r = await planSemanal({ ...deps(worker, ia), almacen, medios: { modo: 'simulado' } });
    // La 4.ª pieza del juego de prueba va solo texto (HU-07 CA2).
    expect(r).toMatchObject({ estado: 'ok', conMedios: 5 });

    const [video] = await filas(`select id, archivo, alerta from piezas where formato = 'reel'`);
    expect(video.alerta).toBeNull();
    const bytes = almacen.archivos.get(video.archivo)!.bytes;
    const segundos = await duracion(bytes);
    expect(segundos).toBeGreaterThanOrEqual(9.9);
    expect(segundos).toBeLessThanOrEqual(15.05);
    expect(await tieneAudio(bytes)).toBe(true);
    expect(Math.abs((await lufsDe(bytes)) + 14)).toBeLessThanOrEqual(1);

    const [m] = await filas(`select estado, archivo_final, subtitulos, duracion_s::float8 as d, lufs::float8 as lufs, edl from montajes where pieza_id = $1`, [video.id]);
    expect(m).toMatchObject({ estado: 'ok', archivo_final: video.archivo });
    expect(Math.abs(m.lufs + 14)).toBeLessThanOrEqual(1);
    expect(m.edl.cierre).toMatchObject({ texto: 'Reserva tu fecha', segundos: 1.5 });
    expect(m.edl.pistas_audio.map((a: any) => a.tipo)).toEqual(['voz', 'voz', 'musica']);
    const vtt = almacen.archivos.get(m.subtitulos)!.bytes.toString();
    expect(vtt).toMatch(/^WEBVTT/);
    expect(vtt).toContain('Llevamos el café a tu evento.');
    for (const linea of vtt.split('\n').filter((l) => l && !/-->|^\d+$|WEBVTT/.test(l))) expect(linea.length).toBeLessThanOrEqual(32);

    const pistas = await filas(
      `select m.tipo, m.rol, p.clave, m.costo_usd::float8 as costo from medios_generados m join proveedores_medios p on p.id = m.proveedor_id
        where m.pieza_id = $1 and m.tipo in ('voz','musica') order by m.creado_en`, [video.id],
    );
    expect(pistas).toEqual([
      { tipo: 'voz', rol: 'voz', clave: 'simulado_voz', costo: 0 },
      { tipo: 'voz', rol: 'voz', clave: 'simulado_voz', costo: 0 },
      { tipo: 'musica', rol: 'musica', clave: 'simulado_musica', costo: 0 },
    ]);

    // E4 (D140): el verificador del «Listo cuando» de la Fase E da todo en verde con este plan.
    const verificar = (...args: string[]) => spawnSync('node', ['scripts/verificar-fase-e.mjs', ...args], { cwd: RAIZ, encoding: 'utf8' });
    let v = verificar();
    expect(v.stdout).toContain('Cumple el «Listo cuando» de la Fase E.');
    expect(v.status, v.stdout).toBe(0);
    expect(v.stdout).toMatch(/✓ «.+»: dura \d+(\.\d+)? s \(de 10 a 15\)\./);
    expect(v.stdout).toMatch(/✓ «.+»: se armó en \d\.\d min \(menos de 5\)\./);
    expect(v.stdout).toContain('Proveedores usados: simulado_imagen, simulado_musica, simulado_video, simulado_voz.');

    // Un reel de 20 s o un montaje que no terminó no cumplen, y lo dice.
    await admin.query(`update montajes set duracion_s = 20 where pieza_id = $1`, [video.id]);
    v = verificar();
    expect(v.status).toBe(1);
    expect(v.stdout).toMatch(/✗ «.+»: dura 20 s \(de 10 a 15\)\./);
    await admin.query(`update montajes set terminado_en = null where pieza_id = $1`, [video.id]);
    expect(verificar().stdout).toContain('no se puede medir el tiempo');
    expect(verificar('no-es-un-id').status).toBe(2);

    await admin.query('truncate montajes, medios_generados, piezas, pasos_ejecucion, ejecuciones cascade');
    v = verificar();
    expect(v.status).toBe(1);
    expect(v.stdout).toContain('No hay ningún plan semanal todavía.');
  }, 120_000);
});

describe('voz real: presupuesto, respaldo y proveedor de cada voz', () => {
  let almacen: Almacen & { archivos: Map<string, { bytes: Buffer }> };
  let clip: Buffer;

  beforeAll(async () => {
    const cuadro = await sharp({ create: { width: 540, height: 960, channels: 3, background: { r: 221, g: 245, b: 236 } } }).jpeg().toBuffer();
    clip = await clipConAcercamiento(cuadro, 540, 960, 4);
  }, 30_000);

  /** Video falso de 4 s; el proveedor de video se crea con un modelo de prueba. */
  async function prepararVideo() {
    almacen = almacenEnMemoria() as any;
    const [v] = await filas(`insert into proveedores_medios (clave, nombre, tipo, modelo, costo_unidad_usd) values ('prueba_video', 'Video de prueba', 'video', 'prueba', 0) returning id`);
    await admin.query(`update medios_config set proveedor_id = $1, habilitado = true where tipo = 'video'`, [v.id]);
    const video: GeneradorMedios = { async generar() { return { bytes: clip, mime: 'video/mp4', costoUsd: 0 }; } };
    return { prueba_video: video };
  }

  async function nuevaPieza(): Promise<PiezaParaMedios> {
    const [r] = await filas(
      `insert into piezas (cuenta_social_id, formato, idea, texto, programada_para)
       select id, 'reel', 'Idea', 'Texto', $1::timestamptz + interval '1 day' from cuentas_sociales where red = 'instagram' returning id`,
      [AHORA],
    );
    return {
      id: r.id, formato: 'reel', combinacion: 'solo_video', modo_fuente: 'libro_marca', referencias: [],
      arte: { formato: '9:16', prompts: [{ prompt: 'Steam from the cup' }] }, guion: { escenas: [{ n: 1, segundos: 4 }] }, audio: AUDIO, montaje: {},
    };
  }

  function vozQueAnota(costoPorCaracter: number): GeneradorVoz & { pedidos: PedidoVoz[] } {
    const pedidos: PedidoVoz[] = [];
    const base = vozSimulada();
    return {
      pedidos,
      async hablar(p) {
        pedidos.push(p);
        const r = await base.hablar(p);
        return { ...r, costoUsd: costoPorCaracter * p.texto.length };
      },
    };
  }

  it('HU-31 CA2: la voz del barista con ElevenLabs usa ElevenLabs; la narradora, Gemini-TTS', async () => {
    const generadores = await prepararVideo();
    await admin.query(`update medios_config set habilitado = true where tipo = 'voz'`);
    await admin.query(`select usar_voz('barista', 'elevenlabs', 'voz-eleven-1')`);
    const gemini = vozQueAnota(0.00002);
    const eleven = vozQueAnota(0.0001);
    const p = await nuevaPieza();
    const [r] = await generarMediosDePiezas(
      { ...deps(worker, new IAGrabada({})), almacen, medios: { modo: 'real', generadores, voces: { google_tts_gemini: gemini, elevenlabs: eleven } } },
      [p], 'Markana Café',
    );
    expect(r.estado).toBe('ok');
    expect(gemini.pedidos.map((x) => [x.voz.clave, x.voz.vozId, x.estilo])).toEqual([['narradora', 'VOZ_1', 'cálida']]);
    expect(eleven.pedidos.map((x) => [x.voz.clave, x.voz.vozId])).toEqual([['barista', 'voz-eleven-1']]);
    const pistas = await filas(`select p.clave, m.costo_usd::float8 as costo from medios_generados m join proveedores_medios p on p.id = m.proveedor_id where m.tipo = 'voz' order by m.creado_en`);
    expect(pistas.map((x) => x.clave)).toEqual(['google_tts_gemini', 'elevenlabs']);
    expect(pistas[1].costo).toBeCloseTo(0.0001 * AUDIO.lineas[1].texto.length, 6);
    // La música está apagada: el video sale solo con voces.
    expect(await filas(`select count(*)::int as n from medios_generados where tipo = 'musica'`)).toEqual([{ n: 0 }]);
  }, 60_000);

  it('si Gemini-TTS falla dos veces, la voz sale con Chirp 3 (el respaldo)', async () => {
    const generadores = await prepararVideo();
    await admin.query(`update medios_config set habilitado = true, respaldo_id = (select id from proveedores_medios where clave = 'google_tts_chirp3') where tipo = 'voz'`);
    const falla: GeneradorVoz = { async hablar() { throw new Error('servicio caído'); } };
    const chirp = vozQueAnota(0.00003);
    const p = await nuevaPieza();
    p.audio = { lineas: [AUDIO.lineas[0]] };
    const [r] = await generarMediosDePiezas(
      { ...deps(worker, new IAGrabada({})), almacen, medios: { modo: 'real', generadores, voces: { google_tts_gemini: falla, google_tts_chirp3: chirp } } },
      [p], 'Markana Café',
    );
    expect(r.estado).toBe('ok');
    expect(chirp.pedidos).toHaveLength(1);
    expect((await filas(`select p.clave, m.estado from medios_generados m join proveedores_medios p on p.id = m.proveedor_id where m.tipo = 'voz' order by m.creado_en`)).map((x) => `${x.clave}:${x.estado}`))
      .toEqual(['google_tts_gemini:error', 'google_tts_gemini:error', 'google_tts_chirp3:ok']);
  }, 60_000);

  it('con el límite de voz alcanzado, el video sale sin locución y con alerta (no se cae)', async () => {
    const generadores = await prepararVideo();
    await admin.query(`update medios_config set habilitado = true, limite_mensual_usd = 1 where tipo = 'voz'`);
    await admin.query(`update proveedores_medios set costo_unidad_usd = 0.001 where clave = 'google_tts_gemini'`);
    const p = await nuevaPieza();
    await admin.query(
      `insert into medios_generados (pieza_id, proveedor_id, tipo, rol, prompt, estado, costo_usd, creado_en)
       select $1, id, 'voz', 'voz', 'antes', 'ok', 0.99, $2 from proveedores_medios where clave = 'google_tts_gemini'`,
      [p.id, AHORA],
    );
    const gemini = vozQueAnota(0.001);
    const [r] = await generarMediosDePiezas(
      { ...deps(worker, new IAGrabada({})), almacen, medios: { modo: 'real', generadores, voces: { google_tts_gemini: gemini } } },
      [p], 'Markana Café',
    );
    await admin.query(`update proveedores_medios set costo_unidad_usd = 0.00002 where clave = 'google_tts_gemini'`);
    expect(r.estado).toBe('ok');
    expect(gemini.pedidos).toEqual([]);
    const [pz] = await filas(`select archivo, alerta from piezas where id = $1`, [p.id]);
    expect(pz.alerta).toMatch(/Sin locución: límite de gasto de voz/);
    const [m] = await filas(`select edl from montajes where pieza_id = $1`, [p.id]);
    expect(m.edl.pistas_audio).toEqual([]);
    // Sin voz, los subtítulos salen del texto en pantalla; aquí no hay y se avisa.
    expect(pz.alerta).toMatch(/subtítulos/);
  }, 60_000);

  it('una locución larga se corta en la línea que no cabe: el video nunca pasa de 15 s', async () => {
    const generadores = await prepararVideo();
    await admin.query(`update medios_config set habilitado = true where tipo in ('voz', 'musica')`);
    await admin.query(`update proveedores_medios set modelo = 'lyria-prueba' where clave = 'vertex_lyria'`);
    const p = await nuevaPieza();
    const larga = 'Llevamos frappés de chocolate y de vainilla, chocolatada y bebidas frutales para los niños, y café recién hecho para los grandes.';
    p.audio = { lineas: [{ voz: 'narradora', texto: larga }, { voz: 'barista', texto: larga }, { voz: 'cliente', texto: 'Reserva tu fecha.' }], musica: { prompt: 'acústico' } };
    const [r] = await generarMediosDePiezas(
      { ...deps(worker, new IAGrabada({})), almacen, medios: { modo: 'real', generadores, voces: { google_tts_gemini: vozSimulada() }, musica: { vertex_lyria: musicaSimulada() } } },
      [p], 'Markana Café',
    );
    await admin.query(`update proveedores_medios set modelo = 'MODELO_LYRIA' where clave = 'vertex_lyria'`);
    expect(r.estado).toBe('ok');
    const [pz] = await filas(`select archivo, alerta from piezas where id = $1`, [p.id]);
    expect(pz.alerta).toMatch(/no cabe en 15 s/);
    const bytes = almacen.archivos.get(pz.archivo)!.bytes;
    expect(await duracion(bytes)).toBeLessThanOrEqual(15.05);
    expect(Math.abs((await lufsDe(bytes)) + 14)).toBeLessThanOrEqual(1);
  }, 90_000);
});

describe('E3b: rehacer partes del video y muestras de voz', () => {
  /** Un reel en borrador ya montado en simulado, como lo deja el plan. */
  async function reelMontado(almacen: Almacen) {
    const arte = { formato: '9:16', prompts: [{ prompt: 'Hands pouring a frappe' }, { prompt: 'Latte art in a paper cup' }] };
    const [r] = await filas(
      `insert into piezas (cuenta_social_id, formato, idea, texto, programada_para, guion_video, prompt_imagen)
       select id, 'reel', 'Frappés para tu evento', 'Texto', $1::timestamptz + interval '1 day', $2, $3 from cuentas_sociales where red = 'instagram' returning id`,
      [AHORA, JSON.stringify({ guion: GUION, audio: AUDIO, montaje: {} }), JSON.stringify(arte)],
    );
    const p: PiezaParaMedios = { id: r.id, formato: 'reel', combinacion: 'solo_video', modo_fuente: 'libro_marca', referencias: [], arte, guion: GUION, audio: AUDIO, montaje: {} };
    const [m] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen, medios: { modo: 'simulado' } }, [p], 'Markana Café');
    expect(m.estado).toBe('ok');
    return r.id as string;
  }

  const ultimoEdl = async (id: string) =>
    (await filas(`select origen, edl, archivo_final from montajes where pieza_id = $1 order by creado_en desc limit 1`, [id]))[0];
  const voces = (edl: any) => edl.pistas_audio.filter((a: any) => a.tipo === 'voz');
  const musica = (edl: any) => edl.pistas_audio.find((a: any) => a.tipo === 'musica')?.archivo;
  const rehacer = (id: string, parte: string, almacen: Almacen) =>
    rehacerMontaje({ ...deps(worker, new IAGrabada({}), { PIEZA_ID: id, PARTE: parte }), almacen, medios: { modo: 'simulado' } });

  it('«Otra voz»: cada línea pasa a la voz siguiente del catálogo y la música se conserva', async () => {
    const almacen = await conLogo(almacenEnMemoria());
    const id = await reelMontado(almacen);
    const antes = await ultimoEdl(id);
    expect(voces(antes.edl).map((v: any) => v.voz)).toEqual(['narradora', 'barista']);

    const r = await rehacer(id, 'voz', almacen);
    expect(r).toMatchObject({ estado: 'ok' });
    const despues = await ultimoEdl(id);
    expect(despues.origen).toBe('otra_voz');
    expect(voces(despues.edl).map((v: any) => v.voz)).toEqual(['barista', 'cliente']);
    expect(musica(despues.edl)).toBe(musica(antes.edl));
    expect((await filas(`select archivo from piezas where id = $1`, [id]))[0].archivo).toBe(despues.archivo_final);
    expect(await filas(`select tipo, enlace from avisos where tipo = 'pieza_lista'`)).toEqual([{ tipo: 'pieza_lista', enlace: `/pieza/${id}` }]);
    expect(await filas(`select tipo, estado from ejecuciones`)).toEqual([{ tipo: 'montaje', estado: 'ok' }]);
  }, 120_000);

  it('«Otra música» conserva las voces; «Volver a montar» conserva las dos y solo renderiza', async () => {
    const almacen = await conLogo(almacenEnMemoria());
    const id = await reelMontado(almacen);
    const antes = await ultimoEdl(id);
    expect(await rehacer(id, 'musica', almacen)).toMatchObject({ estado: 'ok' });
    const conMusica = await ultimoEdl(id);
    expect(conMusica.origen).toBe('otra_musica');
    expect(voces(conMusica.edl).map((v: any) => v.archivo)).toEqual(voces(antes.edl).map((v: any) => v.archivo));
    expect(musica(conMusica.edl)).not.toBe(musica(antes.edl));

    const generados = (await filas(`select count(*)::int as n from medios_generados where pieza_id = $1`, [id]))[0].n;
    expect(await rehacer(id, 'montaje', almacen)).toMatchObject({ estado: 'ok' });
    const otraVez = await ultimoEdl(id);
    expect(otraVez.origen).toBe('volver_a_montar');
    expect(otraVez.edl.pistas_audio).toEqual(conMusica.edl.pistas_audio);
    expect(otraVez.archivo_final).not.toBe(conMusica.archivo_final);
    // Volver a montar no genera nada nuevo (no gasta).
    expect((await filas(`select count(*)::int as n from medios_generados where pieza_id = $1`, [id]))[0].n).toBe(generados);
  }, 180_000);

  it('una pieza aprobada no se rehace: queda el error en Registro y llega el aviso', async () => {
    const almacen = await conLogo(almacenEnMemoria());
    const id = await reelMontado(almacen);
    await admin.query(`update piezas set estado = 'aprobada' where id = $1`, [id]);
    expect(await rehacer(id, 'voz', almacen)).toMatchObject({ estado: 'error', motivo: 'Solo se rehace el video de una pieza en borrador.' });
    expect(await filas(`select tipo, estado from ejecuciones`)).toEqual([{ tipo: 'montaje', estado: 'error' }]);
    expect((await filas(`select tipo from avisos`)).map((a) => a.tipo)).toEqual(['error']);
  }, 60_000);

  it('HU-31: la muestra de una voz se guarda en caché, cuenta en el gasto de voz y queda lista para el panel', async () => {
    const almacen = almacenEnMemoria();
    const firma = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    await admin.query(`update voces set muestra_firma = $1, muestra_estado = 'generando' where clave = 'narradora'`, [firma]);
    const r = await muestraDeVoz({ ...deps(worker, new IAGrabada({}), { CLAVE: 'narradora' }), almacen, medios: { modo: 'simulado' } });
    expect(r).toEqual({ estado: 'ok', archivo: 'muestras/voces/narradora-a1b2c3d4e5f60718.wav' });
    expect(almacen.archivos.has('muestras/voces/narradora-a1b2c3d4e5f60718.wav')).toBe(true);
    expect(await filas(`select muestra_estado, muestra_archivo from voces where clave = 'narradora'`))
      .toEqual([{ muestra_estado: 'ok', muestra_archivo: 'muestras/voces/narradora-a1b2c3d4e5f60718.wav' }]);
    const [m] = await filas(`select pieza_id, tipo, rol, prompt from medios_generados`);
    expect(m).toMatchObject({ pieza_id: null, tipo: 'voz', rol: 'voz' });
    expect(m.prompt).toMatch(/^Hola, somos Markana/);
  }, 30_000);

  it('HU-31: con la voz apagada en modo real, la muestra no se genera y el panel recibe el motivo', async () => {
    await admin.query(`update voces set muestra_firma = 'ffffffffffffffff', muestra_estado = 'generando' where clave = 'barista'`);
    const r = await muestraDeVoz({ ...deps(worker, new IAGrabada({}), { CLAVE: 'barista' }), almacen: almacenEnMemoria(), medios: { modo: 'real' } });
    expect(r).toMatchObject({ estado: 'error' });
    expect(await filas(`select muestra_estado, muestra_error from voces where clave = 'barista'`))
      .toEqual([{ muestra_estado: 'error', muestra_error: 'La voz está apagada en Ajustes › Medios: enciéndela para escuchar muestras.' }]);
    expect(await filas(`select count(*)::int as n from medios_generados`)).toEqual([{ n: 0 }]);
  });

  /** D172: guarda en el bucket y en grabaciones_voz la voz del dueño para esas líneas. */
  async function grabar(id: string, almacen: Almacen, lineas: number[]) {
    const archivos: string[] = [];
    for (const i of lineas) {
      const archivo = `grabaciones/${id}/${i}-prueba.wav`;
      const { bytes } = await musicaSimulada().componer({ prompt: 'voz', segundos: 2 });
      await almacen.subir(archivo, bytes, 'audio/wav');
      await admin.query(
        `insert into grabaciones_voz (pieza_id, linea, texto, archivo, tipo, bytes) values ($1, $2, $3, $4, 'audio/wav', $5)`,
        [id, i, AUDIO.lineas[i].texto, archivo, bytes.length],
      );
      archivos.push(archivo);
    }
    return archivos;
  }

  it('D172 «Montar con mi voz»: las grabaciones del dueño reemplazan las voces y la música se conserva', async () => {
    const almacen = await conLogo(almacenEnMemoria());
    const id = await reelMontado(almacen);
    const antes = await ultimoEdl(id);
    const archivos = await grabar(id, almacen, [0, 1]);

    const r = await rehacer(id, 'mi_voz', almacen);
    expect(r).toMatchObject({ estado: 'ok' });
    const despues = await ultimoEdl(id);
    expect(despues.origen).toBe('mi_voz');
    expect(voces(despues.edl).map((v: any) => [v.archivo, v.voz, v.texto])).toEqual([
      [archivos[0], 'propia', AUDIO.lineas[0].texto],
      [archivos[1], 'propia', AUDIO.lineas[1].texto],
    ]);
    expect(musica(despues.edl)).toBe(musica(antes.edl));
    expect((await filas(`select mensaje from avisos where tipo = 'pieza_lista'`))[0].mensaje).toMatch(/con tu voz$/);
  }, 120_000);

  it('D172: sin todas las líneas grabadas, «Montar con mi voz» no monta y dice cuál falta', async () => {
    const almacen = await conLogo(almacenEnMemoria());
    const id = await reelMontado(almacen);
    await grabar(id, almacen, [0]);
    expect(await rehacer(id, 'mi_voz', almacen)).toMatchObject({ estado: 'error', motivo: 'Falta grabar la línea 2 de tu voz.' });
  }, 120_000);

  it('D172 «Grabo yo las voces»: el plan no genera voces con IA, el video sale con música y el aviso', async () => {
    await admin.query(`update marca set voces_propias = true`);
    const almacen = await conLogo(almacenEnMemoria());
    const id = await reelMontado(almacen);
    const m = await ultimoEdl(id);
    expect(voces(m.edl)).toEqual([]);
    expect(musica(m.edl)).toBeTruthy();
    expect(await filas(`select count(*)::int as n from medios_generados where tipo = 'voz'`)).toEqual([{ n: 0 }]);
    expect((await filas(`select alerta from montajes where pieza_id = $1`, [id]))[0].alerta).toContain(AVISO_FALTA_VOZ);
  }, 120_000);
});
