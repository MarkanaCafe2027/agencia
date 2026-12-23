// D175: Higgsfield (Seedance 2.0 y Kling 3.0 Turbo) como respaldo de video de Kling, con respuestas grabadas.

import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearAdaptador } from '../../src/medios/adaptadores.ts';
import { clipConAcercamiento, duracion } from '../../src/medios/ffmpeg.ts';
import { leerModeloHiggsfield, segundosHiggsfield } from '../../src/medios/higgsfield.ts';
import { ErrorMedios, type PedidoMedio, type Referencia } from '../../src/medios/tipos.ts';
import { leerGrabacion, reproducir, type Archivos, type Grabacion } from '../grabadora.ts';

const archivos: Archivos = {};
let referencia: Referencia;

beforeAll(async () => {
  const cuadro = await sharp({ create: { width: 360, height: 640, channels: 3, background: { r: 52, g: 194, b: 154 } } }).jpeg().toBuffer();
  archivos.video = await clipConAcercamiento(cuadro, 360, 640, 2);
  referencia = {
    ruta: 'marca/referencias/vaso_papel.png',
    bytes: await sharp({ create: { width: 2400, height: 2400, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } } }).png().toBuffer(),
  };
}, 30_000);

const video = (segundos: number, conReferencia = true): PedidoMedio => ({
  prompt: 'Steam rising from the cup. Camera: slow zoom in',
  tipo: 'video',
  formato: '9:16',
  segundos,
  ...(conReferencia ? { referencia } : {}),
});

function variante(cambios: (g: Grabacion) => void): Grabacion {
  const g = structuredClone(leerGrabacion('higgsfield_seedance'));
  cambios(g);
  return g;
}

const SUBIDA = 2; // los dos primeros intercambios: pedir la URL firmada y subir la foto
const PEDIDO = 2; // índice del pedido del video

describe('Higgsfield: Seedance 2.0', () => {
  it('sube la foto 9:16 sin la clave, pide el video sin audio, lo baja y borra el pedido', async () => {
    const { entorno, vistos, esperas, pendientes, proveedor } = reproducir(leerGrabacion('higgsfield_seedance'), archivos);
    const r = await crearAdaptador(proveedor, entorno).generar(video(2));
    expect(pendientes).toEqual([]);
    // 1. URL firmada, con la clave como «Key ID:SECRET».
    expect(vistos[0].cabeceras.authorization).toBe('Key id-de-prueba:secreto-de-prueba-hf');
    expect(vistos[0].cuerpo).toEqual({ content_type: 'image/png' });
    // 2. La subida lleva las cabeceras firmadas y nunca la clave.
    expect(vistos[1].metodo).toBe('PUT');
    expect(vistos[1].cabeceras).toMatchObject({ 'content-type': 'image/png', 'x-amz-tagging': 'retention=temporary' });
    expect(vistos[1].cabeceras).not.toHaveProperty('authorization');
    // 3. El pedido: la URL pública, 4 s (el mínimo de Seedance para 2 s pedidos), 720p y sin audio.
    expect(vistos[PEDIDO].cuerpo).toMatchObject({
      image_url: 'https://cdn.higgsfield.ai/input/5f0c2d1e-escena.png', duration: 4, resolution: '720p', generate_audio: false,
    });
    expect(vistos[PEDIDO].cuerpo.prompt).toMatch(/^Steam rising from the cup\. Camera: slow zoom in\nAvoid: .*sepia/);
    expect(vistos[PEDIDO].cuerpo).not.toHaveProperty('aspect_ratio');
    // 4. Consulta con la clave; 5. la descarga del video no la lleva; 6. se borra el pedido.
    expect(vistos[3].cabeceras.authorization).toBe('Key id-de-prueba:secreto-de-prueba-hf');
    expect(vistos[5].cabeceras).not.toHaveProperty('authorization');
    expect(vistos[6]).toMatchObject({ metodo: 'DELETE', url: 'https://api.higgsfield.ai/requests/d7e6c0f3-6699-4f6c-bb45-2ad7fd9158ff' });
    expect(esperas).toEqual([10_000, 10_000]);
    expect(r.costoUsd).toBeCloseTo(0.32);
    expect(r.mime).toBe('video/mp4');
    expect(await duracion(r.bytes)).toBeCloseTo(2, 1);
  }, 30_000);

  it('Kling 3.0 Turbo: otro endpoint, sin generate_audio y de 3 a 15 s', async () => {
    const g = variante((x) => {
      x.proveedor = { ...x.proveedor, clave: 'higgsfield_kling3', nombre: 'Kling 3.0 Turbo (Higgsfield)', modelo: 'kling-video/v3.0-turbo/image-to-video:1080p', costoUnidad: 0.105 };
      x.intercambios[PEDIDO].url = 'https://api.higgsfield.ai/kling-video/v3.0-turbo/image-to-video';
    });
    const { entorno, vistos, pendientes, proveedor } = reproducir(g, archivos);
    const r = await crearAdaptador(proveedor, entorno).generar(video(2));
    expect(pendientes).toEqual([]);
    expect(vistos[PEDIDO].cuerpo).toMatchObject({ duration: 3, resolution: '1080p' });
    expect(vistos[PEDIDO].cuerpo).not.toHaveProperty('generate_audio');
    expect(r.costoUsd).toBeCloseTo(0.315);
  }, 30_000);

  it.each([
    ['higgsfield_wan3', 'alibaba/wan-3.0/image-to-video', { duration: 5, resolution: '720p', generate_audio: false }],
    ['higgsfield_kling3_4k', 'kling-video/v3.0/4k/image-to-video', { duration: 5, sound: 'off' }],
  ])('%s: su endpoint y sus campos, sin audio (D178)', async (clave, modelo, campos) => {
    const g = variante((x) => {
      x.proveedor = { ...x.proveedor, clave, modelo };
      x.intercambios[PEDIDO].url = `https://api.higgsfield.ai/${modelo}`;
    });
    const { entorno, vistos, pendientes, proveedor } = reproducir(g, archivos);
    await crearAdaptador(proveedor, entorno).generar(video(5));
    expect(pendientes).toEqual([]);
    expect(vistos[PEDIDO].cuerpo).toMatchObject(campos);
    if (!('resolution' in campos)) expect(vistos[PEDIDO].cuerpo).not.toHaveProperty('resolution');
  }, 30_000);

  it('sin foto de la escena no llama a nadie y lo dice', async () => {
    const { entorno, vistos, proveedor } = reproducir(leerGrabacion('higgsfield_seedance'), archivos);
    await expect(crearAdaptador(proveedor, entorno).generar(video(5, false))).rejects.toThrow(/necesita una foto de referencia/);
    expect(vistos).toEqual([]);
  });

  it('nsfw y fallido dicen el motivo y el pedido se borra igual', async () => {
    for (const [estado, motivo] of [
      [{ status: 'nsfw', error: null }, /el filtro de contenido de Higgsfield bloqueó el video/],
      [{ status: 'failed', error: 'Generation failed' }, /el pedido terminó como fallido \(Generation failed\)/],
    ] as const) {
      const g = variante((x) => {
        x.intercambios[4].respuesta.json = { request_id: 'd7e6c0f3-6699-4f6c-bb45-2ad7fd9158ff', ...estado };
        x.intercambios.splice(5, 1); // no hay video que bajar
      });
      const { entorno, vistos, pendientes, proveedor } = reproducir(g, archivos);
      await expect(crearAdaptador(proveedor, entorno).generar(video(5))).rejects.toThrow(motivo);
      expect(pendientes).toEqual([]);
      expect(vistos.at(-1)!.metodo).toBe('DELETE');
    }
  });

  it('403 se explica como saldo o permiso, sin la clave en el mensaje', async () => {
    const g = variante((x) => {
      x.intercambios = [{ ...x.intercambios[0], respuesta: { status: 403, json: { detail: 'Not enough credits secreto-de-prueba-hf' } } }];
    });
    const { entorno, proveedor } = reproducir(g, archivos);
    const e = await crearAdaptador(proveedor, entorno).generar(video(5)).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorMedios);
    expect(e.message).toMatch(/no queda saldo en Higgsfield o la clave no tiene permiso \(403\)/);
    expect(e.message).not.toContain('secreto-de-prueba-hf');
  });

  it('cola llena (429) conserva el 429 para esperar y reintentar (D168)', async () => {
    const g = variante((x) => {
      x.intercambios = [...x.intercambios.slice(0, SUBIDA), { ...x.intercambios[PEDIDO], respuesta: { status: 429, json: { detail: { code: 'account_queue_full', retryable: true } } } }];
    });
    const { entorno, proveedor } = reproducir(g, archivos);
    const e = await crearAdaptador(proveedor, entorno).generar(video(5)).catch((x) => x);
    expect(e.estadoHttp).toBe(429);
  });

  it('una status_url que no es de api.higgsfield.ai no recibe la clave', async () => {
    const g = variante((x) => {
      x.intercambios[PEDIDO].respuesta.json.status_url = 'https://otro.example.com/status';
      x.intercambios = x.intercambios.slice(0, PEDIDO + 1);
    });
    const { entorno, vistos, proveedor } = reproducir(g, archivos);
    await expect(crearAdaptador(proveedor, entorno).generar(video(5))).rejects.toThrow(/no devolvió el pedido para consultarlo/);
    expect(vistos.some((v) => v.url.includes('otro.example.com'))).toBe(false);
  });

  it('la clave sin «ID:SECRET» o ausente no crea el adaptador', () => {
    const mala = reproducir({ ...leerGrabacion('higgsfield_seedance'), env: { MARKANA_HIGGSFIELD_KEY: 'solo-un-valor' } }, archivos);
    expect(() => crearAdaptador(mala.proveedor, mala.entorno)).toThrow(/va como «KEY_ID:KEY_SECRET»/);
    const sin = reproducir({ ...leerGrabacion('higgsfield_seedance'), env: {} }, archivos);
    expect(() => crearAdaptador(sin.proveedor, sin.entorno)).toThrow(/la variable MARKANA_HIGGSFIELD_KEY/);
  });
});

describe('modelos y segundos de Higgsfield', () => {
  it('Seedance cobra de 4 a 15 s enteros; Kling 3.0 Turbo, de 3 a 15', () => {
    expect([1, 4.2, 15, 20].map((s) => segundosHiggsfield('bytedance/seedance-2.0/image-to-video', s))).toEqual([4, 5, 15, 15]);
    expect([1, 6, 20].map((s) => segundosHiggsfield('kling-video/v3.0-turbo/image-to-video', s))).toEqual([3, 6, 15]);
  });

  it('720p por defecto y resoluciones que el modelo no hace', () => {
    expect(leerModeloHiggsfield('bytedance/seedance-2.0/image-to-video', 'H')).toMatchObject({ resolucion: '720p' });
    expect(() => leerModeloHiggsfield('kling-video/v3.0-turbo/image-to-video:4k', 'H')).toThrow(/no hace 4k/);
    expect(() => leerModeloHiggsfield('minimax/hailuo-2.3/standard/image-to-video', 'H')).toThrow(/no es uno de/);
  });

  it('la grabación dice de dónde sale', () => {
    expect(leerGrabacion('higgsfield_seedance').fuente).toMatch(/No es una llamada real/);
  });
});
