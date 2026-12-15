// HU-25 (D2b): paquetes para publicar a mano, su descarga y «Ya lo publiqué», contra la base local
// y un emulador de Storage falso. Necesita la base local: docker compose up -d db && npm run test:db

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const RAIZ = join(import.meta.dirname, '..', '..', '..', '..');
if (existsSync(join(RAIZ, '.env'))) process.loadEnvFile(join(RAIZ, '.env'));

function clave(nombre: string): string {
  const v = process.env[nombre];
  if (!v) throw new Error(`Falta ${nombre} en .env`);
  return v;
}

// Emulador de Storage falso: solo conoce el bucket markana-local.
const ARCHIVOS: Record<string, { tipo: string; datos: Buffer }> = {
  'markana-local/piezas/tiktok-1.mp4': { tipo: 'video/mp4', datos: Buffer.from('video-de-prueba') },
  'markana-local/piezas/google-1.jpg': { tipo: 'image/jpeg', datos: Buffer.from('jpg-de-prueba') },
};
const pedidos: string[] = [];
const emulador: Server = createServer((req, res) => {
  pedidos.push(req.url ?? '');
  const m = /^\/storage\/v1\/b\/([^/]+)\/o\/([^?]+)\?alt=media$/.exec(req.url ?? '');
  const a = m && ARCHIVOS[`${decodeURIComponent(m[1])}/${decodeURIComponent(m[2])}`];
  if (!a) {
    res.writeHead(404).end('{"error":{"code":404}}');
    return;
  }
  res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': a.datos.length }).end(a.datos);
});
await new Promise<void>((ok) => emulador.listen(0, '127.0.0.1', ok));

Object.assign(process.env, {
  AUTH_MODO: 'local',
  CORREO_DUENO: 'dueno@ejemplo.com',
  DB_HOST: process.env.DB_HOST_PRUEBAS ?? '127.0.0.1',
  DB_PORT: process.env.DB_PORT_PRUEBAS ?? '5432',
  DB_PASS_PANEL_MARKANA: clave('CLAVE_PANEL_MARKANA'),
  DB_PASS_PANEL_CONSULTORA: clave('CLAVE_PANEL_CONSULTORA'),
  LANZADOR: 'local',
  ALMACENAMIENTO: 'emulador',
  STORAGE_EMULATOR_HOST: `http://127.0.0.1:${(emulador.address() as AddressInfo).port}`,
});

const Q = await import('../../lib/paquetes');
const P = await import('../../lib/piezas');
const { datosInicio } = await import('../../lib/inicio');
const { db, cerrarPools } = await import('../../lib/db');
const rutaPaquetes = await import('../../app/api/[marca]/paquetes/route');
const rutaDescarga = await import('../../app/api/[marca]/paquetes/[id]/descarga/route');
const rutaAccion = await import('../../app/api/[marca]/piezas/[id]/[accion]/route');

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
  await admin.end();
  await cerrarPools();
  emulador.close();
});

const cuenta: Record<string, string> = {};
beforeEach(async () => {
  pedidos.length = 0;
  await admin.query('truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos, cuentas_sociales cascade');
  const { rows } = await admin.query(
    `insert into cuentas_sociales (red, handle, publica_auto) values
       ('instagram', '@markana_cafe', true), ('facebook', 'Markana Café', true),
       ('google_business', 'Markana Café', false), ('tiktok', '@markana_cafe', false)
     returning id, red`,
  );
  for (const r of rows) cuenta[r.red] = r.id;
});

const TEXTO = 'Un buen café donde estés. Arma tu evento con nosotros.\n\n#MarkanaCafe #CoffeeCart';

async function pieza(
  red: string,
  programada: string,
  { estado = 'aprobada', archivo = null as string | null, formato = 'post', manual = false } = {},
): Promise<string> {
  const { rows } = await admin.query(
    `insert into piezas (cuenta_social_id, formato, estado, programada_para, texto, archivo, manual)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [cuenta[red], formato, estado, programada, TEXTO, archivo, manual],
  );
  return rows[0].id;
}

const rango = { desde: '2026-12-14', hasta: '2026-12-21' };
const get = <P extends Record<string, string>>(url: string, params: P) =>
  ({ req: new Request(url), ctx: { params: Promise.resolve({ marca: 'markana', ...params }) } });

describe('HU-25 · Paquetes para publicar a mano', () => {
  it('lista hoy y 7 días: solo paquetes, con los vencidos arriba y por hora', async () => {
    const tiktok = await pieza('tiktok', '2026-12-15T23:00:00Z', { archivo: 'piezas/tiktok-1.mp4' });
    const vencido = await pieza('google_business', '2026-12-12T15:00:00Z', { archivo: 'piezas/google-1.jpg' });
    const hoy = await pieza('google_business', '2026-12-14T11:30:00Z'); // 6:30 Lima: ya pasó, vencido
    const manual = await pieza('instagram', '2026-12-16T14:00:00Z', { manual: true });
    const carrusel = await pieza('instagram', '2026-12-17T14:00:00Z', { formato: 'carrusel' });
    const ultimoDia = await pieza('tiktok', '2026-12-22T04:59:00Z'); // 21 dic 23:59 en Lima
    // No son paquetes: Instagram automático, borrador, publicada, fuera del rango.
    await pieza('instagram', '2026-12-15T14:00:00Z');
    await pieza('tiktok', '2026-12-15T14:00:00Z', { estado: 'borrador' });
    await pieza('tiktok', '2026-12-13T14:00:00Z', { estado: 'publicada' });
    await pieza('tiktok', '2026-12-22T05:00:00Z'); // 22 dic 0:00 en Lima

    const lista = await Q.listarPaquetes(panel(), 'markana', rango, AHORA);
    expect(lista.map((p) => p.id)).toEqual([vencido, hoy, tiktok, manual, carrusel, ultimoDia]);
    expect(lista.map((p) => p.vencido)).toEqual([true, true, false, false, false, false]);
    expect(lista[2]).toMatchObject({
      red: 'tiktok',
      es_video: true,
      nombre_archivo: 'markana_20261215_1800_tiktok.mp4',
      texto: TEXTO,
      motivo: 'Esta red se publica a mano.',
    });
    // Google Business: sin hashtags.
    expect(lista[0]).toMatchObject({ nombre_archivo: 'markana_20261212_1000_google_business.jpg', es_video: false });
    expect(lista[0].texto).toBe('Un buen café donde estés. Arma tu evento con nosotros.');
    expect(lista[1]).toMatchObject({ archivo: null, nombre_archivo: null });
    expect(lista[3].motivo).toBe('Pasada a paquete.');
    expect(lista[4].motivo).toBe('Los carruseles se publican a mano por ahora.');
  });

  it('la API valida el rango y responde con el formato de error común', async () => {
    await pieza('tiktok', '2026-12-30T15:00:00Z');
    const { req, ctx } = get('http://panel/api/markana/paquetes?desde=2026-12-29&hasta=2026-12-31', {});
    const r = await rutaPaquetes.GET(req, ctx);
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d).toMatchObject({ desde: '2026-12-29', hasta: '2026-12-31' });
    expect(d.paquetes).toHaveLength(1);

    for (const q of ['desde=2026-12-31&hasta=2026-12-29', 'desde=hoy', 'desde=2026-01-01&hasta=2026-03-01']) {
      const m = get(`http://panel/api/markana/paquetes?${q}`, {});
      const e = await rutaPaquetes.GET(m.req, m.ctx);
      expect(e.status).toBe(400);
      expect((await e.json()).error.codigo).toBe('RANGO_INVALIDO');
    }
  });

  it('Descargar: el archivo del bucket de la marca, con su nombre y como adjunto', async () => {
    const id = await pieza('tiktok', '2026-12-15T23:00:00Z', { archivo: 'piezas/tiktok-1.mp4' });
    const { req, ctx } = get(`http://panel/api/markana/paquetes/${id}/descarga`, { id });
    const r = await rutaDescarga.GET(req, ctx);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('video/mp4');
    expect(r.headers.get('content-disposition')).toBe('attachment; filename="markana_20261215_1800_tiktok.mp4"');
    expect(await r.text()).toBe('video-de-prueba');
    expect(pedidos).toEqual(['/storage/v1/b/markana-local/o/piezas%2Ftiktok-1.mp4?alt=media']);

    // ?ver=1, para la vista previa.
    const v = get(`http://panel/api/markana/paquetes/${id}/descarga?ver=1`, { id });
    expect((await rutaDescarga.GET(v.req, v.ctx)).headers.get('content-disposition')).toMatch(/^inline;/);
  });

  it('Descargar: 404 sin archivo, si el archivo falta, si no es paquete o si ya se publicó', async () => {
    const casos = [
      await pieza('tiktok', '2026-12-15T23:00:00Z'), // sin archivo
      await pieza('tiktok', '2026-12-15T23:00:00Z', { archivo: 'piezas/no-existe.mp4' }),
      await pieza('instagram', '2026-12-15T23:00:00Z', { archivo: 'piezas/tiktok-1.mp4' }), // automática
      await pieza('tiktok', '2026-12-15T23:00:00Z', { archivo: 'piezas/tiktok-1.mp4', estado: 'publicada' }),
      await pieza('tiktok', '2026-12-15T23:00:00Z', { archivo: '../consultora-local/secreto.jpg' }),
      'no-es-un-id',
    ];
    for (const id of casos) {
      const { req, ctx } = get(`http://panel/api/markana/paquetes/${id}/descarga`, { id });
      const r = await rutaDescarga.GET(req, ctx);
      expect(r.status, id).toBe(404);
      expect((await r.json()).error.codigo).toMatch(/^(ARCHIVO|PAQUETE)_NO_EXISTE$/);
    }
    expect(pedidos.every((p) => p.startsWith('/storage/v1/b/markana-local/'))).toBe(true);
  });

  it('En la nube (gcs) descarga de Cloud Storage con el token de la cuenta de servicio (D148)', async () => {
    const id = await pieza('tiktok', '2026-12-15T23:00:00Z', { archivo: 'piezas/tiktok-1.mp4' });
    const { olvidarToken } = await import('../../lib/google');
    olvidarToken();
    const llamadas: { url: string; auth: string | null }[] = [];
    const real = globalThis.fetch;
    const espia = vi.spyOn(globalThis, 'fetch').mockImplementation(async (entrada, init) => {
      const url = String(entrada);
      const auth = new Headers(init?.headers).get('authorization');
      llamadas.push({ url, auth });
      if (url.startsWith('http://metadata.google.internal/')) {
        expect(new Headers(init?.headers).get('metadata-flavor')).toBe('Google');
        return Response.json({ access_token: 'token-sa-panel', expires_in: 3600 });
      }
      if (url.startsWith('https://storage.googleapis.com/')) return new Response('video-nube', { headers: { 'content-length': '10' } });
      return real(entrada, init);
    });
    Object.assign(process.env, { ALMACENAMIENTO: 'gcs', BUCKET_MARKANA: 'proyecto-markana' });
    try {
      const { req, ctx } = get(`http://panel/api/markana/paquetes/${id}/descarga`, { id });
      const r = await rutaDescarga.GET(req, ctx);
      expect(r.status).toBe(200);
      expect(await r.text()).toBe('video-nube');
      expect(llamadas.at(-1)).toEqual({
        url: 'https://storage.googleapis.com/storage/v1/b/proyecto-markana/o/piezas%2Ftiktok-1.mp4?alt=media',
        auth: 'Bearer token-sa-panel',
      });
      expect(pedidos).toEqual([]);
    } finally {
      espia.mockRestore();
      process.env.ALMACENAMIENTO = 'emulador';
      delete process.env.BUCKET_MARKANA;
      olvidarToken();
    }
  });

  it('CA3: Ya lo publiqué con un enlace válido la pasa a publicada y guarda el enlace', async () => {
    const id = await pieza('tiktok', '2026-12-14T11:00:00Z');
    const r = await rutaAccion.POST(
      new Request('http://panel/x', { method: 'POST', body: JSON.stringify({ enlace: 'https://www.tiktok.com/@markana_cafe/video/123' }) }),
      { params: Promise.resolve({ marca: 'markana', id, accion: 'publicada-manual' }) },
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ estado: 'publicada', enlace: 'https://www.tiktok.com/@markana_cafe/video/123' });
    const { rows } = await admin.query('select publicada_en from piezas where id = $1', [id]);
    expect(rows[0].publicada_en).not.toBeNull();
    const ap = await admin.query('select accion, comentario from aprobaciones where pieza_id = $1', [id]);
    expect(ap.rows).toEqual([{ accion: 'publicada_manual', comentario: 'https://www.tiktok.com/@markana_cafe/video/123' }]);
    // Ya no sale en Publicar y no se puede marcar dos veces.
    expect(await Q.listarPaquetes(panel(), 'markana', rango, AHORA)).toEqual([]);
    await expect(P.publicadaManual(panel(), id, {}, AHORA)).rejects.toMatchObject({ estado: 409, codigo: 'ESTADO_INVALIDO' });
  });

  it('Ya lo publiqué sin enlace también vale', async () => {
    const id = await pieza('google_business', '2026-12-14T11:00:00Z');
    expect(await P.publicadaManual(panel(), id, { enlace: '  ' }, AHORA)).toMatchObject({ estado: 'publicada', enlace: null });
  });

  it('CA4: un enlace que no empieza con https:// responde 400 y no cambia nada', async () => {
    const id = await pieza('tiktok', '2026-12-14T11:00:00Z');
    for (const enlace of ['http://tiktok.com/x', 'tiktok.com/x', 'javascript:alert(1)', 'https://', 'https://sin-punto', 42]) {
      const r = await rutaAccion.POST(
        new Request('http://panel/x', { method: 'POST', body: JSON.stringify({ enlace }) }),
        { params: Promise.resolve({ marca: 'markana', id, accion: 'publicada-manual' }) },
      );
      expect(r.status, String(enlace)).toBe(400);
      expect((await r.json()).error.codigo).toBe('ENLACE_INVALIDO');
    }
    expect((await admin.query('select estado from piezas where id = $1', [id])).rows[0].estado).toBe('aprobada');
  });

  it('Inicio cuenta los paquetes pendientes con la misma regla', async () => {
    await pieza('tiktok', '2026-12-14T11:00:00Z');
    await pieza('instagram', '2026-12-14T11:00:00Z', { manual: true });
    await pieza('instagram', '2026-12-14T11:00:00Z'); // automática: no cuenta
    await pieza('tiktok', '2026-12-15T11:00:00Z'); // todavía no es hora
    const r = await datosInicio(panel(), 'markana', AHORA);
    expect(r.paquetes_pendientes).toBe(2);
  });

  it('helpers: nombre de archivo y texto para copiar', () => {
    expect(Q.nombreArchivo('markana', new Date('2026-01-05T03:07:00Z'), 'whatsapp', 'a/b/foto.JPEG')).toBe('markana_20260104_2207_whatsapp.jpeg');
    expect(Q.textoParaCopiar('Hola\n\n#Uno #Dos', 'tiktok')).toBe('Hola\n\n#Uno #Dos');
    expect(Q.textoParaCopiar('Hola\n\n#Uno #Dos', 'google_business')).toBe('Hola');
    expect(Q.textoParaCopiar(null, 'tiktok')).toBe('');
  });
});
