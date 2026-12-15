// E2d: Biblioteca (HU-20, HU-21 y HU-22) contra la base local y un Storage de mentira en
// memoria, con sus criterios de aceptación. Necesita: docker compose up -d db && npm run test:db

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import sharp from 'sharp';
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

const S = await import('../../lib/subidas');
const B = await import('../../lib/biblioteca');
const BA = await import('../../lib/biblioteca-archivos');
const { almacenEnMemoria } = await import('../../lib/archivos');
const { db, cerrarPools } = await import('../../lib/db');
const rutaSubidas = await import('../../app/api/[marca]/biblioteca/subidas/route');
const rutaArchivoSubida = await import('../../app/api/[marca]/biblioteca/subidas/[id]/archivo/route');
const rutaConfirmar = await import('../../app/api/[marca]/biblioteca/subidas/[id]/confirmar/route');
const rutaLista = await import('../../app/api/[marca]/biblioteca/route');
const rutaElemento = await import('../../app/api/[marca]/biblioteca/[id]/route');
const rutaArchivo = await import('../../app/api/[marca]/biblioteca/[id]/archivo/route');

const admin = (base: string) =>
  new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT), database: base, user: 'postgres', password: clave('POSTGRES_PASSWORD') });
const adminM = admin('markana');

const HEIC = readFileSync(join(import.meta.dirname, '..', 'fixtures', 'foto.heic'));
const AHORA = new Date('2026-12-15T15:00:00Z');
const MANANA_8 = '2026-12-16T08:00:00-05:00';

beforeAll(async () => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  // Unas filas del libro de marca, como las de markana_marca/referencias_marca.sql.
  await adminM.query(
    `insert into referencias_marca (nombre, categoria, origen, archivo) values
       ('logo círculo verde (principal)', 'logo', 'libro_marca', 'marca/logos/logo_circulo_verde_principal.png'),
       ('vaso de papel 8-12 oz', 'producto', 'libro_marca', 'marca/referencias/vaso_papel_8-12oz.png'),
       ('vaso frío 12-16 oz', 'producto', 'libro_marca', 'marca/referencias/vaso_frio_12-16oz.png')`,
  );
});
afterAll(async () => {
  await adminM.end();
  await cerrarPools();
  await almacen.cerrar();
});
beforeEach(async () => {
  almacen.archivos.clear();
  await adminM.query(`update piezas set foto_base = null, referencias = null`);
  await adminM.query(`delete from medios_generados`);
  await adminM.query(`delete from referencias_marca where origen = 'subida'`);
  await adminM.query(`update referencias_marca set activa = true`);
  await adminM.query(`update cuentas_sociales set activa = false`);
});

async function cuenta(red: string, activa = true): Promise<string> {
  const handle = `@prueba_e2d_${red}`;
  const { rows } = await adminM.query(`select id from cuentas_sociales where handle = $1`, [handle]);
  if (rows[0]) {
    await adminM.query(`update cuentas_sociales set activa = $2 where id = $1`, [rows[0].id, activa]);
    return rows[0].id;
  }
  const { rows: nueva } = await adminM.query(`insert into cuentas_sociales (red, handle, activa) values ($1, $2, $3) returning id`, [red, handle, activa]);
  return nueva[0].id;
}

async function nuevaPieza(extra: { foto_base?: string; referencias?: string[] } = {}) {
  const { rows } = await adminM.query(
    `insert into piezas (cuenta_social_id, formato, idea, texto, programada_para, foto_base, referencias)
     values ($1, 'imagen', 'Café en el jardín', 'Reserva tu fecha.', '2026-12-17 12:30-05', $2, $3) returning id`,
    [await cuenta('instagram'), extra.foto_base ?? null, extra.referencias ?? null],
  );
  return rows[0].id as string;
}

const ctx = <P extends Record<string, string>>(params: P, marca = 'markana') => ({ params: Promise.resolve({ marca, ...params }) });
const pedir = (metodo: string, cuerpo?: unknown, url = 'http://panel/api') =>
  new Request(url, { method: metodo, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
const lanzados: { marca: string; tarea: string; variables: Record<string, string> }[] = [];
const lanzar = async (marca: string, tarea: string, variables: Record<string, string>) => void lanzados.push({ marca, tarea, variables });

/** Sube un archivo por las tres rutas, como el navegador. */
async function subirPorRutas(bytes: Buffer, nombre: string, tipo: string, confirmar: Record<string, unknown> = { modo: 'foto_subida' }) {
  const r1 = await rutaSubidas.POST(pedir('POST', { nombre, tipo, tamano: bytes.length }), ctx({}));
  expect(r1.status).toBe(201);
  const s = await r1.json();
  const r2 = await rutaArchivoSubida.PUT(
    new Request(`http://panel${s.url}`, { method: 'PUT', headers: { 'content-type': tipo }, body: new Uint8Array(bytes) }),
    ctx({ id: s.subida_id }),
  );
  expect(r2.status).toBe(200);
  const r3 = await rutaConfirmar.POST(pedir('POST', confirmar), ctx({ id: s.subida_id }));
  return { subida: s, respuesta: r3 };
}

describe('HU-20 · Subir una foto', () => {
  it('CA1: una foto HEIC queda como JPG con su miniatura, en referencias_marca y en Mis fotos', async () => {
    const { subida, respuesta } = await subirPorRutas(HEIC, 'vaso.heic', 'image/heic', { modo: 'foto_subida', nota: '  nuevo vaso de temporada ', nombre: 'vaso' });
    expect(respuesta.status).toBe(201);
    const c = await respuesta.json();
    const ym = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7).replace('-', '/');
    expect(c).toMatchObject({ id: subida.subida_id, archivo: `subidas/${ym}/${subida.subida_id}.jpg`, ancho: 1200, alto: 900, pieza_en_camino: false });
    // 900 px en el lado corto: avisa, pero la guarda.
    expect(c.aviso).toMatch(/900 px.*pixelada/);

    const jpg = almacen.archivos.get(`markana-local/${c.archivo}`)!;
    expect(jpg.tipo).toBe('image/jpeg');
    expect((await sharp(jpg.bytes).metadata()).format).toBe('jpeg');
    const mini = await sharp(almacen.archivos.get(`markana-local/${c.miniatura}`)!.bytes).metadata();
    expect([mini.width, mini.height]).toEqual([400, 300]);
    expect(almacen.archivos.has(`markana-local/subidas/pendientes/${subida.subida_id}`)).toBe(false);

    const { rows } = await adminM.query(`select categoria, origen, nota, activa, nombre from referencias_marca where id = $1`, [c.id]);
    expect(rows[0]).toEqual({ categoria: 'foto', origen: 'subida', nota: 'nuevo vaso de temporada', activa: true, nombre: 'vaso' });

    const lista = await (await rutaLista.GET(pedir('GET', undefined, 'http://panel/api?origen=subida'), ctx({}))).json();
    expect(lista.elementos.map((e: { id: string }) => e.id)).toEqual([c.id]);
    expect(lista.elementos[0]).toMatchObject({ origen: 'subida', tipo: 'imagen', nota: 'nuevo vaso de temporada', archivada: false });

    // La miniatura guardada se sirve tal cual.
    const m = await rutaArchivo.GET(pedir('GET', undefined, `http://panel/api?tam=mini`), ctx({ id: c.id }));
    expect(m.headers.get('content-type')).toBe('image/jpeg');
  });

  it('CA2 y CA3: rechaza un PDF y un archivo de 25 MB con su mensaje', async () => {
    const pdf = await rutaSubidas.POST(pedir('POST', { nombre: 'menu.pdf', tipo: 'application/pdf', tamano: 1000 }), ctx({}));
    expect(pdf.status).toBe(400);
    expect((await pdf.json()).error).toEqual({ codigo: 'TIPO_NO_PERMITIDO', mensaje: 'Solo imágenes JPG, PNG, HEIC o WEBP' });
    const grande = await rutaSubidas.POST(pedir('POST', { nombre: 'foto.jpg', tipo: 'image/jpeg', tamano: 25 * 1024 * 1024 }), ctx({}));
    expect(grande.status).toBe(400);
    expect((await grande.json()).error).toEqual({ codigo: 'ARCHIVO_GRANDE', mensaje: S.MENSAJE_TAMANO });
    // El celular a veces manda el HEIC sin tipo: vale la extensión.
    expect(S.tipoDeSubida('IMG_0001.HEIC', '')).toBe('image/heic');
    expect(S.tipoDeSubida('menu.pdf', '')).toBeNull();
  });

  it('CA5: la URL vence a los 10 minutos, solo sirve para escribir y no se cruza entre marcas', async () => {
    const s = S.crearSubida('markana', { nombre: 'a.png', tipo: 'image/png', tamano: 10 }, AHORA.getTime());
    expect(new Date(s.expira).getTime() - AHORA.getTime()).toBe(10 * 60_000);
    const url = new URL(`http://panel${s.url}`);
    const cuerpo = () => new Blob([new Uint8Array(10)]).stream();
    const fallo = (p: Promise<unknown>) => p.then(() => null, (e) => ({ estado: e.estado, codigo: e.codigo }));

    expect(await fallo(S.recibirArchivo('markana', s.subida_id, url, 'image/png', cuerpo(), { almacen: almacenEnMemoria(), ahora: AHORA.getTime() + 11 * 60_000 })))
      .toEqual({ estado: 403, codigo: 'URL_VENCIDA' });
    expect(await fallo(S.recibirArchivo('consultora', s.subida_id, url, 'image/png', cuerpo(), { almacen: almacenEnMemoria(), ahora: AHORA.getTime() })))
      .toEqual({ estado: 403, codigo: 'FIRMA_INVALIDA' });
    const otraUrl = new URL(url);
    otraUrl.searchParams.set('tamano', '20000000');
    expect(await fallo(S.recibirArchivo('markana', s.subida_id, otraUrl, 'image/png', cuerpo(), { almacen: almacenEnMemoria(), ahora: AHORA.getTime() })))
      .toEqual({ estado: 403, codigo: 'FIRMA_INVALIDA' });
    expect(await fallo(S.recibirArchivo('markana', s.subida_id, url, 'application/pdf', cuerpo(), { almacen: almacenEnMemoria(), ahora: AHORA.getTime() })))
      .toEqual({ estado: 400, codigo: 'TIPO_NO_PERMITIDO' });
    const deMas = new Blob([new Uint8Array(11)]).stream();
    expect(await fallo(S.recibirArchivo('markana', s.subida_id, url, 'image/png', deMas, { almacen: almacenEnMemoria(), ahora: AHORA.getTime() })))
      .toEqual({ estado: 413, codigo: 'ARCHIVO_GRANDE' });
    const bien = almacenEnMemoria();
    expect(await S.recibirArchivo('markana', s.subida_id, url, 'image/png', cuerpo(), { almacen: bien, ahora: AHORA.getTime() })).toEqual({ ok: true });
    expect([...bien.archivos.keys()]).toEqual([`subidas/pendientes/${s.subida_id}`]);
    // No hay GET: la URL de subida no sirve para leer.
    expect((rutaArchivoSubida as Record<string, unknown>).GET).toBeUndefined();
  });

  it('pasa todo a JPG sin metadatos: sin GPS ni datos de cámara, girada y sin transparencia', async () => {
    const conExif = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#ffffff' } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .withExifMerge({ IFD0: { Make: 'Telefono' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '12/1 2/1 0/1' } })
      .toBuffer();
    expect((await sharp(conExif).metadata()).exif).toBeDefined();
    const r = await S.convertirFoto(conExif);
    const meta = await sharp(r.jpg).metadata();
    expect(meta.exif).toBeUndefined();
    expect([r.ancho, r.alto]).toEqual([1200, 1600]); // girada según la cámara
    const png = await sharp({ create: { width: 1080, height: 1080, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const sinAlfa = await sharp((await S.convertirFoto(png)).jpg).metadata();
    expect([sinAlfa.format, sinAlfa.hasAlpha]).toEqual(['jpeg', false]);
    await expect(S.convertirFoto(Buffer.from('%PDF-1.7 no es una foto'))).rejects.toMatchObject({ codigo: 'TIPO_NO_PERMITIDO' });
  });

  it('valida modo y nota; sin el archivo subido responde 404', async () => {
    const id = crypto.randomUUID();
    const r = await rutaConfirmar.POST(pedir('POST', { modo: 'otro' }), ctx({ id }));
    expect((await r.json()).error.codigo).toBe('DATOS_INVALIDOS');
    const larga = await rutaConfirmar.POST(pedir('POST', { modo: 'foto_subida', nota: 'x'.repeat(201) }), ctx({ id }));
    expect((await larga.json()).error.codigo).toBe('NOTA_LARGA');
    const sinArchivo = await rutaConfirmar.POST(pedir('POST', { modo: 'foto_subida' }), ctx({ id }));
    expect(sinArchivo.status).toBe(404);
    expect((await sinArchivo.json()).error.codigo).toBe('SUBIDA_NO_EXISTE');
  });
});

describe('HU-21 · Usar una foto tal cual', () => {
  it('confirmar con modo tal cual lanza pieza_foto con la fecha y la red; sin red, decide la agencia', async () => {
    await cuenta('instagram');
    await cuenta('facebook');
    const mem = almacenEnMemoria();
    const jpg = await sharp({ create: { width: 1080, height: 1350, channels: 3, background: '#ffffff' } }).jpeg().toBuffer();
    lanzados.length = 0;
    for (const red of ['facebook', null]) {
      const id = crypto.randomUUID();
      await mem.escribir(S.rutaPendiente(id), jpg, 'image/jpeg');
      const c = await S.confirmarSubida(db('markana'), 'markana', id, { modo: 'foto_tal_cual', programada_para: MANANA_8, red }, { almacen: mem, lanzar, ahora: AHORA });
      expect(c).toMatchObject({ pieza_en_camino: true, aviso: null });
    }
    expect(lanzados.map((l) => [l.marca, l.tarea, l.variables.RED, l.variables.PROGRAMADA_PARA])).toEqual([
      ['markana', 'pieza_foto', 'facebook', '2026-12-16T13:00:00.000Z'],
      ['markana', 'pieza_foto', '', '2026-12-16T13:00:00.000Z'],
    ]);
    expect(lanzados[0].variables.REFERENCIA_ID).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('rechaza una fecha pasada, una red sin cuenta activa y no hace nada sin cuentas', async () => {
    const pool = db('markana');
    await expect(S.validarTalCual(pool, { programada_para: MANANA_8, red: 'instagram' }, AHORA.getTime())).rejects.toMatchObject({ codigo: 'SIN_CUENTAS' });
    await cuenta('instagram');
    await cuenta('linkedin', false);
    await expect(S.validarTalCual(pool, { programada_para: '2026-12-14T08:00:00-05:00', red: null }, AHORA.getTime())).rejects.toMatchObject({ codigo: 'FECHA_PASADA' });
    await expect(S.validarTalCual(pool, { programada_para: MANANA_8, red: 'linkedin' }, AHORA.getTime())).rejects.toMatchObject({ codigo: 'RED_INVALIDA' });
    await expect(S.validarTalCual(pool, { programada_para: MANANA_8, red: 'tiktok' }, AHORA.getTime())).rejects.toMatchObject({ codigo: 'RED_INVALIDA' });
    expect(await S.redesParaFoto(pool)).toEqual(['instagram']);
  });

  it('desde la Biblioteca: «Usar en una pieza nueva» lanza la tarea; una archivada no', async () => {
    await cuenta('instagram');
    const { rows } = await adminM.query(`select id from referencias_marca where categoria = 'producto' limit 1`);
    lanzados.length = 0;
    expect(await B.usarEnPieza(db('markana'), 'markana', rows[0].id, { programada_para: MANANA_8, red: 'instagram' }, lanzar, AHORA.getTime()))
      .toEqual({ id: rows[0].id, pieza_en_camino: true });
    expect(lanzados[0].variables).toEqual({ REFERENCIA_ID: rows[0].id, PROGRAMADA_PARA: '2026-12-16T13:00:00.000Z', RED: 'instagram' });
    await adminM.query(`update referencias_marca set activa = false where id = $1`, [rows[0].id]);
    await expect(B.usarEnPieza(db('markana'), 'markana', rows[0].id, { programada_para: MANANA_8 }, lanzar, AHORA.getTime())).rejects.toMatchObject({ estado: 409 });
  });
});

describe('HU-22 · Ver la biblioteca', () => {
  async function generados() {
    const pieza = await nuevaPieza();
    const { rows: p } = await adminM.query(`select id, clave from proveedores_medios where clave in ('flux', 'kling_video')`);
    const id = (c: string) => p.find((x) => x.clave === c).id;
    await adminM.query(
      `insert into medios_generados (pieza_id, proveedor_id, tipo, prompt, archivo, estado, costo_usd, segundos) values
         ($1, $2, 'imagen', 'vaso en el jardín', 'piezas/2026/12/a.jpg', 'ok', 0.014, null),
         ($1, $3, 'video', 'manos con frappé', 'piezas/2026/12/b.mp4', 'ok', 1.12, 10),
         ($1, $3, 'video', 'falló', null, 'error', null, null)`,
      [pieza, id('flux'), id('kling_video')],
    );
    return pieza;
  }

  it('CA1: Generado + video muestra solo videos generados con su proveedor y costo', async () => {
    const pieza = await generados();
    const r = await rutaLista.GET(pedir('GET', undefined, 'http://panel/api?origen=generado&tipo=video'), ctx({}));
    const { elementos, total } = await r.json();
    expect(total).toBe(1);
    expect(elementos[0]).toMatchObject({ origen: 'generado', tipo: 'video', proveedor: 'Kling video (FAL)', costo_usd: 1.12, segundos: 10, archivo: 'piezas/2026/12/b.mp4' });
    const detalle = await (await rutaElemento.GET(pedir('GET'), ctx({ id: elementos[0].id }))).json();
    expect(detalle.piezas.map((p: { id: string }) => p.id)).toEqual([pieza]);
    // Lo generado no se archiva y no tiene miniatura de video.
    const patch = await rutaElemento.PATCH(pedir('PATCH', { archivada: true }), ctx({ id: elementos[0].id }));
    expect((await patch.json()).error.codigo).toBe('NO_ARCHIVABLE');
  });

  it('CA2: un elemento archivado deja de estar entre las referencias activas; el archivo no se borra', async () => {
    const { rows } = await adminM.query(`select id, archivo from referencias_marca where categoria = 'producto' order by nombre limit 1`);
    const r = await rutaElemento.PATCH(pedir('PATCH', { archivada: true }), ctx({ id: rows[0].id }));
    expect(await r.json()).toEqual({ id: rows[0].id, archivada: true });
    const { rows: activas } = await adminM.query(`select id from referencias_marca where activa`);
    expect(activas.map((x) => x.id)).not.toContain(rows[0].id);
    const lista = await B.listarBiblioteca(db('markana'), { origen: 'libro_marca', tipo: null, mes: null, pagina: 1 });
    expect(lista.elementos.find((e) => e.id === rows[0].id)).toMatchObject({ archivada: true, archivo: rows[0].archivo });
    const mal = await rutaElemento.PATCH(pedir('PATCH', { archivada: 'si' }), ctx({ id: rows[0].id }));
    expect(mal.status).toBe(400);
  });

  it('CA3: con 500 elementos la primera página trae 40 en menos de 1.5 s', async () => {
    await adminM.query(
      `insert into referencias_marca (nombre, categoria, origen, archivo, creada_en)
       select 'foto ' || g, 'foto', 'subida', 'subidas/2026/12/' || g || '.jpg', now() - make_interval(mins => g)
         from generate_series(1, 500) g`,
    );
    const inicio = performance.now();
    const r = await rutaLista.GET(pedir('GET', undefined, 'http://panel/api?origen=subida'), ctx({}));
    const { elementos, total, por_pagina } = await r.json();
    expect(performance.now() - inicio).toBeLessThan(1500);
    expect([elementos.length, total, por_pagina]).toEqual([40, 500, 40]);
    expect(elementos[0].nombre).toBe('foto 1'); // la más nueva primero
    const ultima = await B.listarBiblioteca(db('markana'), { origen: 'subida', tipo: null, mes: null, pagina: 13 });
    expect(ultima.elementos.length).toBe(20);
  });

  it('filtra por mes en hora de Lima y valida los filtros', async () => {
    await adminM.query(
      `insert into referencias_marca (nombre, categoria, origen, archivo, creada_en) values
         ('noviembre en Lima', 'foto', 'subida', 'subidas/a.jpg', '2026-11-30 23:00-05'),
         ('diciembre', 'foto', 'subida', 'subidas/b.jpg', '2026-12-01 00:30-05')`,
    );
    const nov = await B.listarBiblioteca(db('markana'), B.leerConsulta(new URLSearchParams('origen=subida&mes=2026-11')));
    expect(nov.elementos.map((e) => e.nombre)).toEqual(['noviembre en Lima']);
    const video = await B.listarBiblioteca(db('markana'), B.leerConsulta(new URLSearchParams('origen=subida&tipo=video')));
    expect(video.total).toBe(0);
    const r = await rutaLista.GET(pedir('GET', undefined, 'http://panel/api?origen=otro'), ctx({}));
    expect(r.status).toBe(400);
    expect(() => B.leerConsulta(new URLSearchParams('mes=2026-13'))).toThrow(/AAAA-MM/);
  });

  it('el detalle lista las piezas que usan la foto como base o como referencia', async () => {
    const { rows } = await adminM.query(`select id from referencias_marca where categoria = 'producto' order by nombre limit 2`);
    const base = await nuevaPieza({ foto_base: rows[0].id });
    const ref = await nuevaPieza({ referencias: [rows[1].id, rows[0].id] });
    await nuevaPieza();
    const d = await B.detalleBiblioteca(db('markana'), rows[0].id);
    expect(d.piezas.map((p) => p.id).sort()).toEqual([base, ref].sort());
    expect(d.piezas[0]).toMatchObject({ red: 'instagram', estado: 'borrador', idea: 'Café en el jardín' });
    await expect(B.detalleBiblioteca(db('markana'), crypto.randomUUID())).rejects.toMatchObject({ estado: 404 });
  });

  it('la miniatura del libro de marca se hace al vuelo en WEBP y conserva la transparencia', async () => {
    const mem = almacenEnMemoria();
    const logo = await sharp({ create: { width: 1200, height: 600, channels: 4, background: { r: 52, g: 194, b: 154, alpha: 0.5 } } }).png().toBuffer();
    await mem.escribir('marca/logos/logo.png', logo, 'image/png');
    const m = await BA.miniaturaDe('markana', 'marca/logos/logo.png', null, mem);
    const meta = await sharp(m.bytes).metadata();
    expect([m.tipo, meta.width, meta.height, meta.hasAlpha]).toEqual(['image/webp', 400, 200, true]);
    await expect(BA.miniaturaDe('markana', 'piezas/b.mp4', null, mem)).rejects.toMatchObject({ codigo: 'SIN_MINIATURA' });
  });
});
