// HU-24 (publicación automática) y el aviso de paquete de HU-25, contra la base local de Markana
// y con respuestas de Meta grabadas: nunca se llama a Meta de verdad.
// Necesita: docker compose up -d db (lo demás lo prepara la prueba).

import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ClienteMeta, type Pedido } from '../../src/meta.ts';
import { opcionesDesdeEntorno, publicar, tipoDeMedio, urlDeArchivo, type OpcionesPublicar } from '../../src/publicador.ts';
import { AHORA, IAGrabada, RAIZ, deps, poolAdmin, poolWorker } from '../ayuda.ts';

const worker = poolWorker();
const admin = poolAdmin();
const IG = '17841400000000001';
const PAGINA = '100000000000002';
let ig: string;
let fb: string;
let tiktok: string;

beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
}, 120_000);
beforeEach(async () => {
  await admin.query('truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos, cuentas_sociales cascade');
  const { rows } = await admin.query(
    `insert into cuentas_sociales (red, handle, id_cuenta, publica_auto) values
       ('instagram', '@markana_cafe', $1, true), ('facebook', 'Markana Café', $2, true), ('tiktok', '@markana_cafe', null, false)
     returning id, red`,
    [IG, PAGINA],
  );
  ig = rows.find((r) => r.red === 'instagram').id;
  fb = rows.find((r) => r.red === 'facebook').id;
  tiktok = rows.find((r) => r.red === 'tiktok').id;
});
afterAll(async () => {
  await worker.end();
  await admin.end();
});

/** Respuestas de Meta grabadas. Cada pedido queda guardado (sin el token). */
class MetaGrabada {
  pedidos: Pedido[] = [];
  esperas: number[] = [];
  constructor(private readonly responder: (p: Pedido, n: number) => { estado?: number; cuerpo: unknown } | Promise<{ estado?: number; cuerpo: unknown }>) {}
  cliente(): ClienteMeta {
    return new ClienteMeta(
      async (p) => {
        expect(p.parametros.access_token).toBeTruthy();
        const { access_token: _t, ...resto } = p.parametros;
        this.pedidos.push({ ...p, parametros: resto });
        const r = await this.responder(p, this.pedidos.length);
        return { estado: r.estado ?? 200, cuerpo: r.cuerpo };
      },
      { cadaMs: 10_000, maximoMs: 5 * 60_000, dormir: async (ms) => void this.esperas.push(ms) },
    );
  }
  rutas() {
    return this.pedidos.map((p) => `${p.metodo} ${p.ruta}`);
  }
}

/** Respuestas normales de Instagram: contenedor, estado, publicar y enlace. */
function instagramNormal(estados: string[] = ['FINISHED']) {
  let consulta = 0;
  return (p: Pedido) => {
    if (p.metodo === 'POST' && p.ruta === `/${IG}/media`) return { cuerpo: { id: 'contenedor-1' } };
    if (p.metodo === 'GET' && p.ruta === '/contenedor-1') return { cuerpo: { status_code: estados[Math.min(consulta++, estados.length - 1)] } };
    if (p.ruta === `/${IG}/media_publish`) return { cuerpo: { id: 'media-1' } };
    if (p.ruta === '/media-1') return { cuerpo: { permalink: 'https://www.instagram.com/p/ABC123/' } };
    return { estado: 404, cuerpo: { error: { message: `Ruta inesperada ${p.ruta}` } } };
  };
}

function opciones(meta: ClienteMeta, cambios: Partial<OpcionesPublicar> = {}): OpcionesPublicar {
  return {
    meta,
    real: true,
    etiquetaIaPermitida: false,
    token: () => 'token-de-prueba',
    urlDe: (a) => `https://archivos.ejemplo/${a}`,
    ...cambios,
  };
}

async function pieza(cuenta: string, cambios: Record<string, unknown> = {}): Promise<string> {
  const v = {
    formato: 'imagen',
    estado: 'aprobada',
    programada_para: new Date(AHORA.getTime() - 60_000),
    texto: 'Un buen café donde estés.\n\n#MarkanaCafe #CoffeeCart',
    archivo: 'piezas/vaso.jpg',
    etiqueta_ia: false,
    manual: false,
    ...cambios,
  };
  const { rows } = await admin.query(
    `insert into piezas (cuenta_social_id, formato, estado, programada_para, texto, archivo, etiqueta_ia, manual)
     values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
    [cuenta, v.formato, v.estado, v.programada_para, v.texto, v.archivo, v.etiqueta_ia, v.manual],
  );
  return rows[0].id;
}

const filaDe = async (id: string) => (await admin.query('select * from piezas where id = $1', [id])).rows[0];
const avisos = async () => (await admin.query('select tipo, mensaje, enlace from avisos order by creado_en, mensaje')).rows;
const d = () => deps(worker, new IAGrabada({}));

describe('HU-24 · publicación automática', () => {
  it('CA1: publica en Instagram la pieza aprobada cuya hora llegó y guarda su enlace', async () => {
    const id = await pieza(ig);
    const futura = await pieza(ig, { programada_para: new Date(AHORA.getTime() + 60_000) });
    const borrador = await pieza(ig, { estado: 'borrador' });
    const meta = new MetaGrabada(instagramNormal(['IN_PROGRESS', 'FINISHED']));
    const r = await publicar(d(), opciones(meta.cliente()));
    expect(r).toEqual({ publicadas: [id], errores: [], paquetes: [] });
    expect(meta.rutas()).toEqual([`POST /${IG}/media`, 'GET /contenedor-1', 'GET /contenedor-1', `POST /${IG}/media_publish`, 'GET /media-1']);
    expect(meta.pedidos[0].parametros).toEqual({
      image_url: 'https://archivos.ejemplo/piezas/vaso.jpg',
      caption: 'Un buen café donde estés.\n\n#MarkanaCafe #CoffeeCart',
    });
    expect(meta.esperas).toEqual([10_000]);
    expect(await filaDe(id)).toMatchObject({
      estado: 'publicada',
      id_externo: 'media-1',
      enlace: 'https://www.instagram.com/p/ABC123/',
      publicada_en: AHORA,
      error: null,
    });
    expect((await filaDe(futura)).estado).toBe('aprobada');
    expect((await filaDe(borrador)).estado).toBe('borrador');
  });

  it('CA2: un Reel espera a que Meta procese el video antes de publicarlo', async () => {
    const id = await pieza(ig, { formato: 'reel', archivo: 'piezas/reel.mp4' });
    const meta = new MetaGrabada(instagramNormal(['IN_PROGRESS', 'IN_PROGRESS', 'IN_PROGRESS', 'FINISHED']));
    await publicar(d(), opciones(meta.cliente()));
    expect(meta.pedidos[0].parametros).toMatchObject({ media_type: 'REELS', video_url: 'https://archivos.ejemplo/piezas/reel.mp4' });
    const publicar_ = meta.rutas().indexOf(`POST /${IG}/media_publish`);
    expect(meta.rutas().slice(1, publicar_)).toEqual(Array(4).fill('GET /contenedor-1'));
    expect(meta.esperas).toEqual([10_000, 10_000, 10_000]);
    expect((await filaDe(id)).estado).toBe('publicada');
  });

  it('un video que Meta no termina de procesar en 5 minutos queda en error', async () => {
    const id = await pieza(ig, { formato: 'reel', archivo: 'piezas/reel.mp4' });
    const meta = new MetaGrabada(instagramNormal(['IN_PROGRESS']));
    const r = await publicar(d(), opciones(meta.cliente()));
    expect(r.errores).toEqual([id]);
    expect(meta.esperas).toHaveLength(30); // 5 minutos, cada 10 s
    expect(meta.rutas()).not.toContain(`POST /${IG}/media_publish`);
    expect((await filaDe(id)).error).toBe('Meta no terminó de procesar el archivo en 5 minutos.');
  });

  it('una historia va como STORIES y sin texto', async () => {
    await pieza(ig, { formato: 'historia' });
    const meta = new MetaGrabada(instagramNormal());
    await publicar(d(), opciones(meta.cliente()));
    expect(meta.pedidos[0].parametros).toEqual({ image_url: 'https://archivos.ejemplo/piezas/vaso.jpg', media_type: 'STORIES' });
  });

  it('CA3: con el token vencido, la pieza queda en error con el mensaje de Meta y llega un aviso', async () => {
    const id = await pieza(ig);
    const meta = new MetaGrabada(() => ({
      estado: 400,
      cuerpo: {
        error: {
          message: 'Error validating access token: Session has expired on Sunday, 13-Dec-26.',
          type: 'OAuthException',
          code: 190,
          error_subcode: 463,
        },
      },
    }));
    const r = await publicar(d(), opciones(meta.cliente()));
    expect(r).toEqual({ publicadas: [], errores: [id], paquetes: [] });
    const f = await filaDe(id);
    expect(f.estado).toBe('error');
    expect(f.error).toBe('token vencido: Error validating access token: Session has expired on Sunday, 13-Dec-26.');
    expect(await avisos()).toEqual([
      {
        tipo: 'error',
        mensaje: `Markana Café: no se pudo publicar en Instagram (${f.error})`,
        enlace: `/pieza/${id}`,
      },
    ]);
  });

  it('CA4: dos publicadores a la vez nunca publican la misma pieza', async () => {
    const ids = [];
    for (let i = 0; i < 6; i++) ids.push(await pieza(ig, { programada_para: new Date(AHORA.getTime() - (i + 1) * 60_000) }));
    let n = 0;
    const lenta = (p: Pedido) =>
      new Promise<{ cuerpo: unknown }>((ok) =>
        setTimeout(() => {
          if (p.ruta === `/${IG}/media`) return ok({ cuerpo: { id: `contenedor-${++n}` } });
          if (p.ruta.startsWith('/contenedor-')) return ok({ cuerpo: { status_code: 'FINISHED' } });
          if (p.ruta === `/${IG}/media_publish`) return ok({ cuerpo: { id: `media-${p.parametros.creation_id}` } });
          return ok({ cuerpo: { permalink: 'https://www.instagram.com/p/X/' } });
        }, 20),
      );
    const meta = new MetaGrabada(lenta);
    const otro = poolWorker();
    try {
      const [a, b] = await Promise.all([
        publicar(d(), opciones(meta.cliente())),
        publicar(deps(otro, new IAGrabada({})), opciones(meta.cliente())),
      ]);
      expect([...a.publicadas, ...b.publicadas].sort()).toEqual([...ids].sort());
      expect(a.publicadas.filter((x) => b.publicadas.includes(x))).toEqual([]);
      expect(meta.rutas().filter((r) => r === `POST /${IG}/media_publish`)).toHaveLength(6);
      expect(a.publicadas.length).toBeGreaterThan(0);
      expect(b.publicadas.length).toBeGreaterThan(0);
    } finally {
      await otro.end();
    }
  });

  it('CA5: después de Reintentar (aprobada con hora ahora), sale en la siguiente corrida', async () => {
    const id = await pieza(ig);
    await publicar(d(), opciones(new MetaGrabada(() => ({ estado: 500, cuerpo: { error: { message: 'An unexpected error has occurred.', code: 2 } } })).cliente()));
    expect((await filaDe(id)).estado).toBe('error');
    // Lo que hace el botón Reintentar del panel.
    await admin.query(`update piezas set estado = 'aprobada', programada_para = $2, error = null where id = $1`, [id, AHORA]);
    const r = await publicar(d(), opciones(new MetaGrabada(instagramNormal()).cliente()));
    expect(r.publicadas).toEqual([id]);
    expect((await filaDe(id)).estado).toBe('publicada');
  });

  it('Facebook publica en la página con su token: foto, o solo texto si no hay archivo', async () => {
    const foto = await pieza(fb);
    const texto = await pieza(fb, { archivo: null, programada_para: new Date(AHORA.getTime() - 30_000) });
    const tokens: string[] = [];
    const meta = new MetaGrabada((p) => ({ cuerpo: p.ruta.endsWith('/photos') ? { id: 'foto-1', post_id: `${PAGINA}_111` } : { id: `${PAGINA}_222` } }));
    const r = await publicar(d(), opciones(meta.cliente(), { token: (red) => (tokens.push(red), 'token-pagina') }));
    expect(r.publicadas).toEqual([foto, texto]);
    expect(tokens).toEqual(['facebook', 'facebook']);
    expect(meta.rutas()).toEqual([`POST /${PAGINA}/photos`, `POST /${PAGINA}/feed`]);
    expect(meta.pedidos[1].parametros).toEqual({ message: 'Un buen café donde estés.\n\n#MarkanaCafe #CoffeeCart' });
    expect(await filaDe(foto)).toMatchObject({ id_externo: `${PAGINA}_111`, enlace: `https://www.facebook.com/${PAGINA}_111` });
  });

  it('D125: los IDs de IG_USER_ID y FB_PAGE_ID mandan sobre los de la base; sin ninguno, la pieza queda en error', async () => {
    await admin.query(`update cuentas_sociales set id_cuenta = null`);
    const id = await pieza(ig);
    const sinId = await publicar(d(), opciones(new MetaGrabada(instagramNormal()).cliente()));
    expect(sinId.errores).toEqual([id]);
    expect((await filaDe(id)).error).toBe('la cuenta de Instagram no tiene su id de Meta (IG_USER_ID en el .env de la marca)');

    await admin.query(`update piezas set estado = 'aprobada', error = null where id = $1`, [id]);
    const env = opcionesDesdeEntorno({ IG_USER_ID: ` ${IG} `, FB_PAGE_ID: PAGINA });
    const meta = new MetaGrabada(instagramNormal());
    const r = await publicar(d(), opciones(meta.cliente(), { idCuenta: env.idCuenta }));
    expect(r.publicadas).toEqual([id]);
    expect(meta.rutas()[0]).toBe(`POST /${IG}/media`);
    expect(env.idCuenta!('facebook')).toBe(PAGINA);
    expect(() => opcionesDesdeEntorno({ IG_USER_ID: '@markana_cafe' })).toThrow('IG_USER_ID debe ser el número');
    expect(opcionesDesdeEntorno({}).idCuenta!('instagram')).toBeUndefined();
  });

  it('una pieza hecha con IA va a paquete manual mientras la API no permita marcarla', async () => {
    const id = await pieza(ig, { etiqueta_ia: true });
    const meta = new MetaGrabada(instagramNormal());
    const r = await publicar(d(), opciones(meta.cliente()));
    expect(r).toEqual({ publicadas: [], errores: [], paquetes: [id] });
    expect(meta.pedidos).toEqual([]);
    expect(await filaDe(id)).toMatchObject({ estado: 'aprobada', manual: true });
    expect(await avisos()).toEqual([
      { tipo: 'paquete_hora', mensaje: 'Markana Café: publica a mano en Instagram. Activa «Información de IA» al publicar.', enlace: `/publicar?pieza=${id}` },
    ]);
    // Con permiso, se publica sola.
    const otra = await pieza(ig, { etiqueta_ia: true });
    expect((await publicar(d(), opciones(meta.cliente(), { etiquetaIaPermitida: true }))).publicadas).toEqual([otra]);
  });

  it('carrusel, a paquete; Instagram sin archivo o sin token, a error', async () => {
    const carrusel = await pieza(ig, { formato: 'carrusel' });
    const sinArchivo = await pieza(ig, { archivo: null });
    const r1 = await publicar(d(), opciones(new MetaGrabada(instagramNormal()).cliente()));
    expect(r1.paquetes).toEqual([carrusel]);
    expect(r1.errores).toEqual([sinArchivo]);
    expect((await filaDe(sinArchivo)).error).toBe('Instagram necesita una imagen o un video');

    const sinToken = await pieza(ig);
    const r2 = await publicar(d(), opciones(new MetaGrabada(instagramNormal()).cliente(), { token: () => undefined }));
    expect(r2.errores).toEqual([sinToken]);
    expect((await filaDe(sinToken)).error).toBe('falta el token de Instagram');
  });

  it('simulado (PUBLICAR_REAL=false): no llama a Meta y marca la pieza publicada', async () => {
    const id = await pieza(ig);
    const meta = new MetaGrabada(instagramNormal());
    const r = await publicar(d(), opciones(meta.cliente(), { real: false, token: () => undefined }));
    expect(r.publicadas).toEqual([id]);
    expect(meta.pedidos).toEqual([]);
    expect(await filaDe(id)).toMatchObject({ estado: 'publicada', id_externo: `simulado-${id.slice(0, 8)}`, enlace: null });
  });
});

describe('HU-25 · aviso de paquete', () => {
  it('CA1: una pieza de TikTok aprobada avisa una sola vez cuando llega su hora, con enlace al paquete', async () => {
    const id = await pieza(tiktok, { archivo: 'piezas/video.mp4' });
    await pieza(tiktok, { programada_para: new Date(AHORA.getTime() + 3600_000) });
    const meta = new MetaGrabada(instagramNormal());
    const r = await publicar(d(), opciones(meta.cliente()));
    expect(r).toEqual({ publicadas: [], errores: [], paquetes: [id] });
    expect(await avisos()).toEqual([{ tipo: 'paquete_hora', mensaje: 'Markana Café: hora de publicar en TikTok', enlace: `/publicar?pieza=${id}` }]);
    expect((await filaDe(id)).aviso_paquete_en).toEqual(AHORA);
    expect((await publicar(d(), opciones(meta.cliente()))).paquetes).toEqual([]);
    expect(await avisos()).toHaveLength(1);
    expect(meta.pedidos).toEqual([]);
  });

  it('una pieza de Instagram pasada a paquete también avisa', async () => {
    const id = await pieza(ig, { manual: true });
    const r = await publicar(d(), opciones(new MetaGrabada(instagramNormal()).cliente()));
    expect(r.paquetes).toEqual([id]);
    expect((await filaDe(id)).estado).toBe('aprobada');
  });
});

describe('ayudas', () => {
  it('tipoDeMedio y urlDeArchivo', () => {
    expect(tipoDeMedio(null)).toBe('texto');
    expect(tipoDeMedio('a/b.MP4')).toBe('video');
    expect(tipoDeMedio('a/b.jpg')).toBe('imagen');
    expect(urlDeArchivo('https://ejemplo.com/a.jpg', {})).toBe('https://ejemplo.com/a.jpg');
    expect(urlDeArchivo('piezas/a b.jpg', { STORAGE_EMULATOR_HOST: 'http://gcs:4443', BUCKET: 'markana-local' })).toBe(
      'http://gcs:4443/storage/v1/b/markana-local/o/piezas%2Fa%20b.jpg?alt=media',
    );
    expect(() => urlDeArchivo('piezas/a.jpg', {})).toThrow(/Paso 13/);
  });
});
