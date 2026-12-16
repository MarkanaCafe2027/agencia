// E3b: ver y escuchar los medios de una pieza (HU-23) y Ajustes › Voces (HU-31) contra la base
// local y un Storage de mentira. Necesita: docker compose up -d db && npm run test:db

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { servidorAlmacen, type AlmacenFalso } from '../almacen-falso';

const RAIZ = join(import.meta.dirname, '..', '..', '..', '..');
if (existsSync(join(RAIZ, '.env'))) process.loadEnvFile(join(RAIZ, '.env'));

function clave(nombre: string): string {
  const v = process.env[nombre];
  if (!v) throw new Error(`Falta ${nombre} en .env`);
  return v;
}

const almacen: AlmacenFalso = await servidorAlmacen();

Object.assign(process.env, {
  AUTH_MODO: 'local',
  CORREO_DUENO: 'dueno@ejemplo.com',
  DB_HOST: process.env.DB_HOST_PRUEBAS ?? '127.0.0.1',
  DB_PORT: process.env.DB_PORT_PRUEBAS ?? '5432',
  DB_PASS_PANEL_MARKANA: clave('CLAVE_PANEL_MARKANA'),
  DB_PASS_PANEL_CONSULTORA: clave('CLAVE_PANEL_CONSULTORA'),
  LANZADOR: 'local',
  ALMACENAMIENTO: 'emulador',
  STORAGE_EMULATOR_HOST: almacen.url,
});

const MP = await import('../../lib/medios-pieza');
const V = await import('../../lib/voces');
const B = await import('../../lib/biblioteca');
const { urlFirmada } = await import('../../lib/firmas');
const { db, cerrarPools } = await import('../../lib/db');
const rutaMedios = await import('../../app/api/[marca]/piezas/[id]/medios/route');
const rutaEtiqueta = await import('../../app/api/[marca]/piezas/[id]/etiqueta/route');
const rutaArchivos = await import('../../app/api/[marca]/archivos/route');
const rutaVoces = await import('../../app/api/[marca]/voces/route');
const rutaVoz = await import('../../app/api/[marca]/voces/[clave]/route');
const rutaGuardadas = await import('../../app/api/[marca]/voces/guardadas/route');
const rutaGuardada = await import('../../app/api/[marca]/voces/guardadas/[id]/route');
const rutaGrabacion = await import('../../app/api/[marca]/piezas/[id]/voz/[linea]/route');
const rutaPropias = await import('../../app/api/[marca]/voces/propias/route');
const rutaMuestra = await import('../../app/api/[marca]/voces/[clave]/muestra/route');

const adminM = new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT), database: 'markana', user: 'postgres', password: clave('POSTGRES_PASSWORD') });

beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
});
afterAll(async () => {
  await adminM.end();
  await cerrarPools();
  await almacen.cerrar();
});
beforeEach(async () => {
  almacen.archivos.clear();
  lanzados.length = 0;
  await adminM.query(`truncate montajes, medios_generados, aprobaciones, piezas cascade`);
  await adminM.query(`truncate voces_guardadas`); // D170
  await adminM.query(`update marca set voces_propias = false`); // D172 (las grabaciones caen con las piezas)
  // D155: Gemini-TTS queda inactivo (no tiene es-US); estas pruebas lo encienden para cubrir su camino.
  await adminM.query(`update proveedores_medios set activo = true where clave = 'google_tts_gemini'`);
  await adminM.query(`update voces set proveedor_id = (select id from proveedores_medios where clave = 'google_tts_gemini'), estilo = 'cálida',
                        voz_id = case clave when 'narradora' then 'VOZ_1' when 'barista' then 'VOZ_2' else 'VOZ_3' end,
                        muestra_firma = null, muestra_archivo = null, muestra_estado = null, muestra_error = null, muestra_pedida_en = null`);
});

const ctx = <P extends Record<string, string>>(params: P, marca = 'markana') => ({ params: Promise.resolve({ marca, ...params }) });
const pedir = (metodo: string, cuerpo?: unknown, url = 'http://panel/api') =>
  new Request(url, { method: metodo, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
const lanzados: { marca: string; tarea: string; variables: Record<string, string> }[] = [];
const lanzar = async (marca: string, tarea: string, variables: Record<string, string>) => void lanzados.push({ marca, tarea, variables });
const guardar = (ruta: string, bytes: string | Buffer, tipo: string) => almacen.archivos.set(`markana-local/${ruta}`, { bytes: Buffer.from(bytes), tipo });

async function nuevaPieza(extra: { modo_fuente?: string; estado?: string; guion?: unknown; archivo?: string } = {}) {
  const { rows: c } = await adminM.query(`select id from cuentas_sociales where red = 'instagram' limit 1`);
  const cuenta = c[0]?.id ?? (await adminM.query(`insert into cuentas_sociales (red, handle) values ('instagram', '@markana_cafe') returning id`)).rows[0].id;
  const { rows } = await adminM.query(
    `insert into piezas (cuenta_social_id, formato, idea, texto, programada_para, modo_fuente, estado, guion_video, archivo, etiqueta_ia)
     values ($1, 'reel', 'Frappés para tu evento', 'Reserva tu fecha.', now() + interval '2 days', $2, $3, $4, $5, $6) returning id`,
    [cuenta, extra.modo_fuente ?? 'libro_marca', extra.estado ?? 'borrador', extra.guion ? JSON.stringify(extra.guion) : null, extra.archivo ?? null, (extra.modo_fuente ?? 'libro_marca') !== 'foto_tal_cual'],
  );
  return rows[0].id as string;
}

const EDL = {
  duracion_s: 10.2,
  pistas_video: [{ clip: 'medios/2026/12/x/clip.mp4', desde_s: 0, recorte: [0, 8.7], extender_s: 0, transicion: 'corte' }],
  pistas_audio: [
    { archivo: 'medios/2026/12/x/v1.wav', tipo: 'voz', desde_s: 0.5, volumen_db: 0, texto: 'Llevamos el café a tu evento.', segundos: 2.1, voz: 'narradora' },
    { archivo: 'medios/2026/12/x/v2.wav', tipo: 'voz', desde_s: 2.9, volumen_db: 0, texto: 'Reserva tu fecha.', segundos: 1.4, voz: 'barista' },
    { archivo: 'medios/2026/12/x/m.wav', tipo: 'musica', desde_s: 0, volumen_db: -10 },
  ],
  subtitulos: [], cierre: { logo: 'l', texto: 'Reserva tu fecha', segundos: 1.5 }, mezcla: { musica_bajo_voz_db: -18, musica_sola_db: -10 }, alerta: null,
};
const GUION = {
  guion: { duracion_s: 12, musica: 'acústico suave', locucion: [{ voz: 'narradora', texto: 'Llevamos el café a tu evento.' }] },
  audio: { lineas: [{ voz: 'narradora', texto: 'Llevamos el café a tu evento.', estilo: 'cálida' }, { voz: 'barista', texto: 'Reserva tu fecha.', estilo: 'cercano' }], musica: { prompt: 'Lo-fi cálido, 85 bpm' } },
  montaje: {},
};

async function montaje(piezaId: string, cambios: { estado?: string; creado_en?: string } = {}) {
  await adminM.query(
    `insert into montajes (pieza_id, edl, archivo_final, subtitulos, duracion_s, lufs, estado, creado_en)
     values ($1, $2, 'medios/2026/12/x/montaje-1.mp4', 'medios/2026/12/x/montaje-1.vtt', 10.2, -14.3, $3, coalesce($4::timestamptz, now()))`,
    [piezaId, JSON.stringify(EDL), cambios.estado ?? 'ok', cambios.creado_en ?? null],
  );
  guardar('medios/2026/12/x/montaje-1.mp4', 'MP4', 'video/mp4');
  guardar('medios/2026/12/x/montaje-1.vtt', 'WEBVTT\n\n1\n00:00:00.500 --> 00:00:02.600\nLlevamos el café a tu evento.\n', 'text/vtt');
}

describe('HU-23 · Ver y escuchar los medios antes de aprobar', () => {
  it('CA1: una pieza con video da el montaje final con subtítulos, la voz de cada línea, la música y la duración', async () => {
    const id = await nuevaPieza({ guion: GUION });
    await montaje(id);
    const r = await rutaMedios.GET(pedir('GET'), ctx({ id }));
    expect(r.status).toBe(200);
    const m = await r.json();
    expect(m).toMatchObject({ tipo: 'video', montaje_en_curso: false, etiqueta_ia: true, etiqueta_bloqueada: true, acciones: { otra_voz: true, otra_musica: true, volver_a_montar: true } });
    expect(m.video).toMatchObject({ duracion_s: 10.2, lufs: -14.3, origen: 'plan' });
    expect(m.video.url).toMatch(/^\/api\/markana\/archivos\?ruta=medios%2F2026%2F12%2Fx%2Fmontaje-1\.mp4&expira=\d+&firma=[0-9a-f]{64}$/);
    expect(m.guion).toEqual({
      lineas: [
        { voz: 'narradora', descripcion: 'Voz principal de la marca en los reels', texto: 'Llevamos el café a tu evento.', estilo: 'cálida' },
        { voz: 'barista', descripcion: 'Quien prepara el café; habla poco y con confianza', texto: 'Reserva tu fecha.', estilo: 'cercano' },
      ],
      musica: 'Lo-fi cálido, 85 bpm',
      duracion_s: 10.2,
    });

    const video = await rutaArchivos.GET(pedir('GET', undefined, `http://panel${m.video.url}`), ctx({}));
    expect(video.status).toBe(200);
    expect(video.headers.get('content-type')).toBe('video/mp4');
    expect(await video.text()).toBe('MP4');
    const vtt = await rutaArchivos.GET(pedir('GET', undefined, `http://panel${m.video.subtitulos}`), ctx({}));
    expect(vtt.headers.get('content-type')).toBe('text/vtt; charset=utf-8');
    expect(await vtt.text()).toMatch(/^WEBVTT/);
  });

  it('CA4: una URL firmada deja de funcionar a los 15 minutos; una alterada o de otra marca, nunca', async () => {
    guardar('medios/a.jpg', 'JPG', 'image/jpeg');
    const vieja = urlFirmada('markana', 'medios/a.jpg', Date.now() - 15 * 60_000 - 1000);
    const r = await rutaArchivos.GET(pedir('GET', undefined, `http://panel${vieja}`), ctx({}));
    expect(r.status).toBe(403);
    expect((await r.json()).error.codigo).toBe('URL_VENCIDA');
    const casi = urlFirmada('markana', 'medios/a.jpg', Date.now() - 14 * 60_000);
    expect((await rutaArchivos.GET(pedir('GET', undefined, `http://panel${casi}`), ctx({}))).status).toBe(200);

    const otraRuta = urlFirmada('markana', 'medios/a.jpg').replace('medios%2Fa.jpg', 'medios%2Fb.jpg');
    expect((await (await rutaArchivos.GET(pedir('GET', undefined, `http://panel${otraRuta}`), ctx({}))).json()).error.codigo).toBe('FIRMA_INVALIDA');
    const deConsultora = urlFirmada('consultora', 'medios/a.jpg').replace('/consultora/', '/markana/');
    expect((await rutaArchivos.GET(pedir('GET', undefined, `http://panel${deConsultora}`), ctx({}))).status).toBe(403);
  });

  it('carrusel: todas las imágenes generadas, en orden; CA3: la etiqueta de IA no se puede apagar', async () => {
    const id = await nuevaPieza();
    await adminM.query(
      `insert into medios_generados (pieza_id, proveedor_id, tipo, rol, prompt, estado, archivo, creado_en)
       select $1, id, 'imagen', 'imagen', 'p' || n, 'ok', 'medios/i' || n || '.jpg', now() + n * interval '1 second'
         from proveedores_medios, generate_series(1, 3) n where clave = 'simulado_imagen'`,
      [id],
    );
    const m = await MP.mediosDePieza(db('markana'), 'markana', id);
    expect(m.tipo).toBe('carrusel');
    expect(m.imagenes.map((i) => decodeURIComponent(/ruta=([^&]+)/.exec(i.url)![1]))).toEqual(['medios/i1.jpg', 'medios/i2.jpg', 'medios/i3.jpg']);
    expect(m.acciones).toEqual({ otra_voz: false, otra_musica: false, volver_a_montar: false });
    const r = await rutaEtiqueta.POST(pedir('POST', { activa: false }), ctx({ id }));
    expect(r.status).toBe(409);
    expect((await r.json()).error.codigo).toBe('ETIQUETA_BLOQUEADA');
    expect((await adminM.query(`select etiqueta_ia from piezas where id = $1`, [id])).rows[0].etiqueta_ia).toBe(true);
  });

  it('con la foto tal cual, la etiqueta se puede encender y apagar', async () => {
    const id = await nuevaPieza({ modo_fuente: 'foto_tal_cual', archivo: 'subidas/2026/12/f.jpg' });
    const m = await MP.mediosDePieza(db('markana'), 'markana', id);
    expect(m).toMatchObject({ tipo: 'imagen', etiqueta_ia: false, etiqueta_bloqueada: false });
    const r = await rutaEtiqueta.POST(pedir('POST', { activa: true }), ctx({ id }));
    expect(await r.json()).toEqual({ etiqueta_ia: true });
    expect((await rutaEtiqueta.POST(pedir('POST', { activa: 'sí' }), ctx({ id }))).status).toBe(400);
  });

  it('Otra voz, Otra música y Volver a montar lanzan la tarea montaje; no con otro en curso ni fuera de borrador', async () => {
    const id = await nuevaPieza({ guion: GUION });
    await expect(MP.pedirMontaje(db('markana'), 'markana', id, { parte: 'voz' }, lanzar)).rejects.toMatchObject({ codigo: 'SIN_MONTAJE' });
    await montaje(id);
    expect(await MP.pedirMontaje(db('markana'), 'markana', id, { parte: 'voz' }, lanzar)).toMatchObject({ parte: 'voz' });
    expect(lanzados).toEqual([{ marca: 'markana', tarea: 'montaje', variables: { PIEZA_ID: id, PARTE: 'voz' } }]);
    await expect(MP.pedirMontaje(db('markana'), 'markana', id, { parte: 'todo' }, lanzar)).rejects.toMatchObject({ estado: 400 });

    await montaje(id, { estado: 'renderizando' });
    await expect(MP.pedirMontaje(db('markana'), 'markana', id, { parte: 'musica' }, lanzar)).rejects.toMatchObject({ codigo: 'MONTAJE_EN_CURSO' });
    expect((await MP.mediosDePieza(db('markana'), 'markana', id)).montaje_en_curso).toBe(true);
    // Uno «renderizando» de hace más de 10 minutos se da por caído.
    await adminM.query(`update montajes set creado_en = now() - interval '11 minutes' where estado = 'renderizando'`);
    expect(await MP.pedirMontaje(db('markana'), 'markana', id, { parte: 'montaje' }, lanzar)).toMatchObject({ parte: 'montaje' });

    await adminM.query(`update piezas set estado = 'aprobada' where id = $1`, [id]);
    await expect(MP.pedirMontaje(db('markana'), 'markana', id, { parte: 'voz' }, lanzar)).rejects.toMatchObject({ codigo: 'PIEZA_NO_EDITABLE' });
  });
});

describe('HU-31 · Elegir y escuchar las voces', () => {
  it('GET /voces: narradora, barista y cliente con su proveedor, y los proveedores de voz con voces sugeridas', async () => {
    const r = await (await rutaVoces.GET(pedir('GET'), ctx({}))).json();
    expect(r.voces.map((v: any) => [v.clave, v.proveedor, v.voz_id, v.idioma, v.muestra.estado])).toEqual([
      ['narradora', 'google_tts_gemini', 'VOZ_1', 'es-US', 'ninguna'],
      ['barista', 'google_tts_gemini', 'VOZ_2', 'es-US', 'ninguna'],
      ['cliente', 'google_tts_gemini', 'VOZ_3', 'es-US', 'ninguna'],
    ]);
    expect(r.proveedores.map((p: any) => p.clave).sort()).toEqual(['elevenlabs', 'google_tts_chirp3', 'google_tts_gemini']);
    const gemini = r.proveedores.find((p: any) => p.clave === 'google_tts_gemini');
    expect(gemini.sugeridas).toContain('Kore');
    // D155: Gemini-TTS ya tiene su ID pero no su costo; Chirp 3 HD está listo y sugiere voces es-US.
    expect(gemini.falta).toBe('Antes de usarlo: falta su costo.');
    const chirp = r.proveedores.find((p: any) => p.clave === 'google_tts_chirp3');
    expect(chirp).toMatchObject({ falta: null });
    expect(chirp.sugeridas).toEqual(expect.arrayContaining(['es-US-Chirp3-HD-Kore', 'es-US-Chirp3-HD-Puck', 'es-US-Chirp3-HD-Leda']));
  });

  it('CA2: cambiar la voz del barista la deja en el catálogo (usar_voz) con su estilo; lo inválido se explica', async () => {
    const r = await rutaVoz.PATCH(pedir('PATCH', { proveedor: 'elevenlabs', voz_id: ' pNInz6obpgDQGcFmaJgB ', estilo: 'relajado' }), ctx({ clave: 'barista' }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ clave: 'barista', proveedor: 'elevenlabs', voz_id: 'pNInz6obpgDQGcFmaJgB', estilo: 'relajado' });
    const { rows } = await adminM.query(`select p.clave, v.voz_id from voces v join proveedores_medios p on p.id = v.proveedor_id where v.clave = 'barista'`);
    expect(rows[0]).toEqual({ clave: 'elevenlabs', voz_id: 'pNInz6obpgDQGcFmaJgB' });

    const malo = async (cuerpo: unknown, clave = 'barista') => (await (await rutaVoz.PATCH(pedir('PATCH', cuerpo), ctx({ clave }))).json()).error.codigo;
    expect(await malo({ proveedor: 'vertex_lyria', voz_id: 'x' })).toBe('PROVEEDOR_INVALIDO');
    expect(await malo({ voz_id: '   ' })).toBe('VOZ_VACIA');
    expect(await malo({ estilo: 'x'.repeat(301) })).toBe('ESTILO_LARGO');
    expect(await malo({ voz_id: 'x' }, 'locutor')).toBe('VOZ_NO_EXISTE');
  });

  it('CA1: la muestra se pide al worker una vez y después sale al instante de la caché; si la voz cambia, se pide otra', async () => {
    const pool = db('markana');
    const primera = await V.pedirMuestra(pool, 'markana', 'narradora', { lanzar });
    expect(primera).toEqual({ estado: 'generando', url: null, error: null });
    expect(lanzados).toEqual([{ marca: 'markana', tarea: 'muestra_voz', variables: { CLAVE: 'narradora' } }]);
    // Pedirla otra vez mientras se genera no lanza otra.
    expect((await V.pedirMuestra(pool, 'markana', 'narradora', { lanzar })).estado).toBe('generando');
    expect(lanzados).toHaveLength(1);

    // El worker la deja lista (como muestra_voz).
    const { rows } = await adminM.query(`select muestra_firma from voces where clave = 'narradora'`);
    const archivo = `muestras/voces/narradora-${rows[0].muestra_firma.slice(0, 16)}.wav`;
    guardar(archivo, 'RIFF', 'audio/wav');
    await adminM.query(`update voces set muestra_archivo = $1, muestra_estado = 'ok' where clave = 'narradora'`, [archivo]);

    const r = await rutaMuestra.GET(pedir('GET'), ctx({ clave: 'narradora' }));
    const lista = await r.json();
    expect(lista.estado).toBe('ok');
    const audio = await rutaArchivos.GET(pedir('GET', undefined, `http://panel${lista.url}`), ctx({}));
    expect(audio.headers.get('content-type')).toBe('audio/wav');
    const enCache = await V.pedirMuestra(pool, 'markana', 'narradora', { lanzar });
    expect(enCache.estado).toBe('ok');
    expect(lanzados).toHaveLength(1);

    await V.cambiarVoz(pool, 'markana', 'narradora', { estilo: 'más alegre' });
    expect((await V.estadoMuestra(pool, 'markana', 'narradora')).estado).toBe('ninguna');
    expect((await V.pedirMuestra(pool, 'markana', 'narradora', { lanzar })).estado).toBe('generando');
    expect(lanzados).toHaveLength(2);
  });

  it('una muestra que no llega en 2 minutos, o que falló en el worker, se explica y se puede volver a pedir', async () => {
    const pool = db('markana');
    await V.pedirMuestra(pool, 'markana', 'cliente', { lanzar });
    await adminM.query(`update voces set muestra_pedida_en = now() - interval '3 minutes' where clave = 'cliente'`);
    expect(await V.estadoMuestra(pool, 'markana', 'cliente')).toMatchObject({ estado: 'error', error: expect.stringMatching(/tardó demasiado/) });
    expect((await V.pedirMuestra(pool, 'markana', 'cliente', { lanzar })).estado).toBe('generando');
    expect(lanzados).toHaveLength(2);
    await adminM.query(`update voces set muestra_estado = 'error', muestra_error = 'La voz está apagada en Ajustes › Medios.' where clave = 'cliente'`);
    expect(await V.estadoMuestra(pool, 'markana', 'cliente')).toEqual({ estado: 'error', url: null, error: 'La voz está apagada en Ajustes › Medios.' });
  });

  it('las voces, la música y las muestras aparecen en Biblioteca › Generado', async () => {
    const id = await nuevaPieza();
    await adminM.query(
      `insert into medios_generados (pieza_id, proveedor_id, tipo, rol, prompt, estado, archivo, segundos)
       select $1::uuid, id, 'voz', 'voz', 'Reserva tu fecha.', 'ok', 'medios/v.wav', 2 from proveedores_medios where clave = 'simulado_voz'
       union all select null::uuid, id, 'voz', 'voz', 'Hola, somos Markana.', 'ok', 'muestras/voces/narradora-1.wav', 4 from proveedores_medios where clave = 'simulado_voz'
       union all select $1, id, 'musica', 'musica', 'Lo-fi', 'ok', 'medios/m.wav', 30 from proveedores_medios where clave = 'simulado_musica'`,
      [id],
    );
    const voz = await B.listarBiblioteca(db('markana'), { origen: 'generado', tipo: 'voz', mes: null, pagina: 1 });
    expect(voz.total).toBe(2);
    const musica = await B.listarBiblioteca(db('markana'), { origen: 'generado', tipo: 'musica', mes: null, pagina: 1 });
    expect(musica.elementos.map((e) => [e.tipo, e.segundos])).toEqual([['musica', 30]]);
    const muestra = voz.elementos.find((e) => e.archivo.startsWith('muestras/'))!;
    expect((await B.detalleBiblioteca(db('markana'), muestra.id)).piezas).toEqual([]);
  });
});

describe('D170 · Mis voces: los IDs con nombre', () => {
  const guardar = async (cuerpo: unknown) => rutaGuardadas.POST(pedir('POST', cuerpo), ctx({}));
  const codigo = async (r: Response) => (await r.json()).error.codigo;

  it('guarda una voz con su nombre; el papel que la usa muestra el nombre y no hace falta ver el ID', async () => {
    const r = await guardar({ proveedor: 'elevenlabs', voz_id: '2mx3Z5l1ddYI8j80m20D', nombre: 'Voz Christian Columbus', nota: 'Para la narradora' });
    expect(r.status).toBe(201);
    const nueva = await r.json();
    expect(nueva).toMatchObject({ proveedor: 'elevenlabs', nombre: 'Voz Christian Columbus', nota: 'Para la narradora', en_uso: [] });

    await rutaVoz.PATCH(pedir('PATCH', { proveedor: 'elevenlabs', voz_id: '2mx3Z5l1ddYI8j80m20D' }), ctx({ clave: 'narradora' }));
    const voces = await (await rutaVoces.GET(pedir('GET'), ctx({}))).json();
    expect(voces.voces.find((v: any) => v.clave === 'narradora')).toMatchObject({ proveedor: 'elevenlabs', nombre_voz: 'Voz Christian Columbus' });
    expect(voces.voces.find((v: any) => v.clave === 'barista').nombre_voz).toBeNull();
    expect(voces.guardadas).toEqual([expect.objectContaining({ nombre: 'Voz Christian Columbus', en_uso: ['narradora'] })]);
  });

  it('no repite el nombre (sin importar mayúsculas) ni el mismo ID del mismo proveedor', async () => {
    await guardar({ proveedor: 'elevenlabs', voz_id: 'abc123', nombre: 'Voz de Ana' });
    const nombre = await guardar({ proveedor: 'elevenlabs', voz_id: 'otro456', nombre: 'voz de ana' });
    expect(nombre.status).toBe(409);
    expect(await nombre.json()).toEqual({ error: { codigo: 'NOMBRE_REPETIDO', mensaje: 'Ya tienes una voz llamada «voz de ana».' } });
    const id = await guardar({ proveedor: 'elevenlabs', voz_id: 'abc123', nombre: 'Otra' });
    expect(await id.json()).toEqual({ error: { codigo: 'VOZ_REPETIDA', mensaje: 'Esa voz ya está guardada como «Voz de Ana».' } });
    expect(await codigo(await guardar({ proveedor: 'vertex_lyria', voz_id: 'x', nombre: 'Música' }))).toBe('PROVEEDOR_INVALIDO');
    expect(await codigo(await guardar({ proveedor: 'elevenlabs', voz_id: 'a b', nombre: 'Espacios' }))).toBe('DATOS_INVALIDOS');
  });

  it('se renombra; no se borra mientras un papel la usa, y después sí', async () => {
    const { id } = await (await guardar({ proveedor: 'elevenlabs', voz_id: 'abc123', nombre: 'Voz de Ana' })).json();
    const r = await rutaGuardada.PATCH(pedir('PATCH', { nombre: 'Voz de Ana (cálida)', nota: null }), ctx({ id }));
    expect(await r.json()).toMatchObject({ nombre: 'Voz de Ana (cálida)', nota: null });

    await rutaVoz.PATCH(pedir('PATCH', { proveedor: 'elevenlabs', voz_id: 'abc123' }), ctx({ clave: 'barista' }));
    const enUso = await rutaGuardada.DELETE(pedir('DELETE'), ctx({ id }));
    expect(enUso.status).toBe(409);
    expect(await enUso.json()).toEqual({ error: { codigo: 'VOZ_EN_USO', mensaje: '«Voz de Ana (cálida)» la usa: Barista. Cámbiala ahí antes de borrarla.' } });

    await rutaVoz.PATCH(pedir('PATCH', { proveedor: 'google_tts_gemini', voz_id: 'VOZ_2' }), ctx({ clave: 'barista' }));
    expect((await rutaGuardada.DELETE(pedir('DELETE'), ctx({ id }))).status).toBe(200);
    expect((await adminM.query('select count(*)::int as n from voces_guardadas')).rows[0].n).toBe(0);
    expect(await codigo(await rutaGuardada.DELETE(pedir('DELETE'), ctx({ id: 'no-es-uuid' })))).toBe('VOZ_NO_EXISTE');
  });
});

describe('D172 · Grabar mi voz', () => {
  const audio = (bytes = 4000) => Buffer.alloc(bytes, 7);
  const subirVoz = (id: string, linea: string, cuerpo: Buffer, tipo = 'audio/webm;codecs=opus') =>
    rutaGrabacion.PUT(new Request('http://panel/api', { method: 'PUT', body: cuerpo, headers: { 'content-type': tipo } }), ctx({ id, linea }));
  const enBucket = (id: string, linea: number) => [...almacen.archivos.keys()].filter((k) => k.startsWith(`markana-local/grabaciones/${id}/${linea}-`));

  it('guarda la grabación de cada línea en el bucket y la muestra en los medios; grabar otra vez la reemplaza', async () => {
    const id = await nuevaPieza({ guion: GUION });
    await montaje(id);
    const r = await subirVoz(id, '0', audio());
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ linea: 0, url: expect.stringMatching(/^\/api\/markana\/archivos\?ruta=grabaciones%2F/) });
    expect(enBucket(id, 0)).toHaveLength(1);

    const m = await MP.mediosDePieza(db('markana'), 'markana', id);
    expect(m.grabar_voz).toMatchObject({ editable: true, completas: false });
    expect(m.grabar_voz!.lineas.map((l) => [l.linea, l.texto, !!l.grabacion])).toEqual([
      [0, 'Llevamos el café a tu evento.', true],
      [1, 'Reserva tu fecha.', false],
    ]);
    expect(m.acciones.mi_voz).toBe(false);

    await subirVoz(id, '0', audio(6000), 'audio/mp4');
    expect(enBucket(id, 0)).toHaveLength(1);
    expect(enBucket(id, 0)[0]).toMatch(/\.m4a$/);
    expect((await adminM.query('select tipo, bytes from grabaciones_voz where pieza_id = $1', [id])).rows).toEqual([{ tipo: 'audio/mp4', bytes: 6000 }]);
  });

  it('Montar con mi voz pide todas las líneas y lanza el montaje mi_voz', async () => {
    const id = await nuevaPieza({ guion: GUION });
    await montaje(id);
    await subirVoz(id, '0', audio());
    await expect(MP.pedirMontaje(db('markana'), 'markana', id, { parte: 'mi_voz' }, lanzar)).rejects.toMatchObject({
      codigo: 'FALTAN_GRABACIONES',
      message: 'Falta grabar la línea 2.',
    });
    await subirVoz(id, '1', audio(), 'audio/mpeg');
    const m = await MP.mediosDePieza(db('markana'), 'markana', id);
    expect(m.grabar_voz).toMatchObject({ completas: true });
    expect(m.acciones.mi_voz).toBe(true);
    expect(await MP.pedirMontaje(db('markana'), 'markana', id, { parte: 'mi_voz' }, lanzar)).toMatchObject({ parte: 'mi_voz' });
    expect(lanzados).toEqual([{ marca: 'markana', tarea: 'montaje', variables: { PIEZA_ID: id, PARTE: 'mi_voz' } }]);
  });

  it('rechaza una línea que no está en el guion, otros formatos, audios vacíos y piezas fuera de borrador', async () => {
    const id = await nuevaPieza({ guion: GUION });
    const codigo = async (r: Response) => (await r.json()).error.codigo;
    expect(await codigo(await subirVoz(id, '5', audio()))).toBe('LINEA_INVALIDA');
    expect(await codigo(await subirVoz(id, '0', audio(), 'image/png'))).toBe('AUDIO_INVALIDO');
    expect(await codigo(await subirVoz(id, '0', audio(10)))).toBe('AUDIO_VACIO');
    const aprobada = await nuevaPieza({ guion: GUION, estado: 'aprobada' });
    const r = await subirVoz(aprobada, '0', audio());
    expect(r.status).toBe(409);
    expect(await codigo(r)).toBe('PIEZA_NO_EDITABLE');
    expect((await adminM.query('select count(*)::int as n from grabaciones_voz')).rows[0].n).toBe(0);
  });

  it('borrar quita la fila y el archivo; borrar otra vez dice que no hay grabación', async () => {
    const id = await nuevaPieza({ guion: GUION });
    await subirVoz(id, '1', audio());
    const r = await rutaGrabacion.DELETE(pedir('DELETE'), ctx({ id, linea: '1' }));
    expect(await r.json()).toEqual({ linea: 1 });
    expect(enBucket(id, 1)).toHaveLength(0);
    expect((await (await rutaGrabacion.DELETE(pedir('DELETE'), ctx({ id, linea: '1' }))).json()).error.codigo).toBe('GRABACION_NO_EXISTE');
  });

  it('«Grabo yo las voces» se lee y se cambia; aparece en Ajustes › Voces', async () => {
    expect(await (await rutaPropias.GET(pedir('GET'), ctx({}))).json()).toEqual({ activo: false });
    expect(await (await rutaPropias.PATCH(pedir('PATCH', { activo: true }), ctx({}))).json()).toEqual({ activo: true });
    expect((await (await rutaVoces.GET(pedir('GET'), ctx({}))).json()).voces_propias).toBe(true);
    expect((await rutaPropias.PATCH(pedir('PATCH', { activo: 'sí' }), ctx({}))).status).toBe(400);
  });
});
