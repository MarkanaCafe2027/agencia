// D173: Kling 4.0 Flash y Kling 4.0 por la API oficial, con respuestas grabadas.

import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearAdaptador } from '../../src/medios/adaptadores.ts';
import { clipConAcercamiento, duracion } from '../../src/medios/ffmpeg.ts';
import { estadoKling, leerModeloKling, segundosKlingOficial, tareaDe, videoDe } from '../../src/medios/kling_oficial.ts';
import { ErrorMedios, type PedidoMedio, type Referencia } from '../../src/medios/tipos.ts';
import { leerGrabacion, reproducir, type Archivos, type Grabacion } from '../grabadora.ts';

const archivos: Archivos = {};
let referencia: Referencia;

beforeAll(async () => {
  const cuadro = await sharp({ create: { width: 360, height: 640, channels: 3, background: { r: 52, g: 194, b: 154 } } }).jpeg().toBuffer();
  archivos.video = await clipConAcercamiento(cuadro, 360, 640, 2);
  // Una referencia cuadrada con fondo transparente, como las del libro de marca.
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

/** La grabación de Flash con otro proveedor u otras respuestas. */
function variante(cambios: (g: Grabacion) => void): Grabacion {
  const g = structuredClone(leerGrabacion('kling_4_flash'));
  cambios(g);
  return g;
}

function primerCuadro(mp4: Buffer): Promise<Buffer> {
  return import('node:child_process').then(({ spawnSync }) =>
    spawnSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-frames:v', '1', '-f', 'image2', '-c:v', 'png', 'pipe:1'], { input: mp4, maxBuffer: 50 * 1024 * 1024 }).stdout,
  );
}

describe('Kling 4.0 Flash por la API oficial', () => {
  it('manda la clave tal cual, la foto recortada a 9:16 y los segundos exactos; entrega 1080x1920 sin audio', async () => {
    const { entorno, vistos, esperas, pendientes, proveedor } = reproducir(leerGrabacion('kling_4_flash'), archivos);
    const r = await crearAdaptador(proveedor, entorno).generar(video(2));
    expect(pendientes).toEqual([]);
    expect(vistos[0].cabeceras.authorization).toBe('Bearer clave-de-prueba-kling');
    // 2 s pedidos: Flash cobra 3 como mínimo.
    expect(vistos[0].cuerpo.settings).toEqual({ resolution: '720p', duration: 3 });
    const [prompt, cuadro] = vistos[0].cuerpo.contents;
    expect(prompt.type).toBe('prompt');
    expect(prompt.text).toMatch(/^Steam rising from the cup\. Camera: slow zoom in\nAvoid: .*sepia/);
    expect(cuadro.type).toBe('first_frame');
    expect(cuadro.url).not.toMatch(/^data:/);
    const foto = await sharp(Buffer.from(cuadro.url, 'base64')).metadata();
    expect(foto).toMatchObject({ format: 'png', width: 864, height: 1536, hasAlpha: false });
    expect(vistos[0].cuerpo).not.toHaveProperty('negative_prompt');
    expect(esperas).toEqual([10_000, 10_000]);
    // Se cobra lo que Kling facturó (3 s).
    expect(r.costoUsd).toBeCloseTo(0.282);
    expect(r.mime).toBe('video/mp4');
    expect(await sharp(await primerCuadro(r.bytes)).metadata()).toMatchObject({ width: 1080, height: 1920 });
    expect(await duracion(r.bytes)).toBeCloseTo(2, 1);
  }, 30_000);

  it('Kling 4.0 de respaldo: misma API, otra ruta, 1080p y hasta 30 s', async () => {
    const g = variante((x) => {
      x.proveedor = { ...x.proveedor, clave: 'kling_4', nombre: 'Kling 4.0 (1080p)', modelo: 'kling-4.0:1080p', costoUnidad: 0.235 };
      x.intercambios[0].url = 'https://api-singapore.klingai.com/image-to-video/kling-4.0';
      x.intercambios[2].respuesta.json.data[0].usage.output_duration = '6';
    });
    const { entorno, vistos, pendientes, proveedor } = reproducir(g, archivos);
    const r = await crearAdaptador(proveedor, entorno).generar(video(5.4));
    expect(pendientes).toEqual([]);
    expect(vistos[0].cuerpo.settings).toEqual({ resolution: '1080p', duration: 6 });
    expect(r.costoUsd).toBeCloseTo(1.41);
  }, 30_000);

  it('sin foto de la escena no llama a nadie y lo dice', async () => {
    const { entorno, vistos, proveedor } = reproducir(leerGrabacion('kling_4_flash'), archivos);
    await expect(crearAdaptador(proveedor, entorno).generar(video(5, false))).rejects.toThrow(/necesita una foto de referencia/);
    expect(vistos).toEqual([]);
  });

  it('una tarea fallida dice el motivo de Kling', async () => {
    const g = variante((x) => {
      x.intercambios[2].respuesta.json.data[0] = { id: '873420001234567890', status: 'failed', message: 'Failure to pass the risk control system' };
      x.intercambios.pop();
    });
    const { entorno, proveedor } = reproducir(g, archivos);
    await expect(crearAdaptador(proveedor, entorno).generar(video(5))).rejects.toThrow(/Kling 4\.0 Flash: la tarea falló \(Failure to pass the risk control system\)/);
  });

  it('sin saldo (429 · 1102) no se trata como «espera y reintenta», y la clave no se filtra', async () => {
    const g = variante((x) => {
      x.intercambios = [{ ...x.intercambios[0], respuesta: { status: 429, json: { code: 1102, message: 'Resource pack exhausted clave-de-prueba-kling' } } }];
    });
    const { entorno, proveedor } = reproducir(g, archivos);
    const e = await crearAdaptador(proveedor, entorno).generar(video(5)).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorMedios);
    expect(e.message).toMatch(/no queda saldo o el paquete de recursos venció \(código 1102\)/);
    expect(e.estadoHttp).toBeUndefined();
    expect(e.message).not.toContain('clave-de-prueba-kling');
  });

  it('demasiadas tareas a la vez (429 · 1303) sí conserva el 429 para esperar (D168)', async () => {
    const g = variante((x) => {
      x.intercambios = [{ ...x.intercambios[0], respuesta: { status: 429, json: { code: 1303, message: 'parallel task over resource pack limit' } } }];
    });
    const { entorno, proveedor } = reproducir(g, archivos);
    const e = await crearAdaptador(proveedor, entorno).generar(video(5)).catch((x) => x);
    expect(e.estadoHttp).toBe(429);
  });

  it('acepta la otra forma de respuesta: data.tasks, task_status «succeed» y task_result.videos (D176)', async () => {
    const g = variante((x) => {
      const id = '873420001234567890';
      x.intercambios[1].respuesta.json.data = { tasks: [{ task_id: id, task_status: 'submitted' }] };
      x.intercambios[2].respuesta.json.data = {
        tasks: [{ task_id: id, task_status: 'succeed', task_result: { videos: [{ url: x.intercambios[3].url, duration: '3.04' }] } }],
      };
    });
    const { entorno, pendientes, proveedor } = reproducir(g, archivos);
    const r = await crearAdaptador(proveedor, entorno).generar(video(2));
    expect(pendientes).toEqual([]);
    expect(r.mime).toBe('video/mp4');
    // Sin usage.output_duration se cobra la duración del video que dio Kling.
    expect(r.costoUsd).toBeCloseTo(0.094 * 3.04);
  }, 30_000);

  it('si se acaba la espera, el error es TIEMPO y dice el último estado que dio Kling (D176)', async () => {
    const g = variante((x) => {
      x.intercambios = [x.intercambios[0], x.intercambios[1], x.intercambios[1], x.intercambios[1]];
    });
    const { entorno, proveedor } = reproducir(g, archivos, { sondeo: { imagen: { cadaMs: 2_000, veces: 3 }, video: { cadaMs: 10_000, veces: 3 } } });
    const e = await crearAdaptador(proveedor, entorno).generar(video(5)).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorMedios);
    expect(e.codigo).toBe('TIEMPO');
    expect(e.message).toMatch(/no terminó a tiempo \(30 s\); último estado: processing/);
  });

  it('sin MARKANA_KLING_KEY no se crea el adaptador', () => {
    const { entorno, proveedor } = reproducir({ ...leerGrabacion('kling_4_flash'), env: {} }, archivos);
    expect(() => crearAdaptador(proveedor, entorno)).toThrow(/Falta la clave de Kling 4\.0 Flash: la variable MARKANA_KLING_KEY/);
  });
});

describe('modelos y segundos de Kling 4', () => {
  it('Flash cobra de 3 a 20 s enteros; 4.0, de 3 a 30', () => {
    expect([1, 2.2, 5, 15, 25].map((s) => segundosKlingOficial('kling-4.0-flash', s))).toEqual([3, 3, 5, 15, 20]);
    expect([1, 25, 40].map((s) => segundosKlingOficial('kling-4.0:1080p', s))).toEqual([3, 25, 30]);
  });

  it('la resolución por defecto y las que no existen', () => {
    expect(leerModeloKling('kling-4.0-flash', 'K')).toMatchObject({ ruta: 'kling-4.0-flash', resolucion: '720p' });
    expect(leerModeloKling('kling-4.0', 'K')).toMatchObject({ ruta: 'kling-4.0', resolucion: '1080p' });
    expect(() => leerModeloKling('kling-4.0-flash:1080p', 'K')).toThrow(/no hace 1080p/);
    expect(() => leerModeloKling('kling-3.0-turbo', 'K')).toThrow(/no es uno de/);
  });

  it('lee la tarea y su estado en las formas conocidas (D176)', () => {
    expect(tareaDe([{ id: 'a', status: 'processing' }, { id: 'b', status: 'succeeded' }], 'b')).toMatchObject({ id: 'b' });
    expect(tareaDe({ list: [{ task_id: 'b' }] }, 'b')).toMatchObject({ task_id: 'b' });
    expect(tareaDe({ id: 'b', status: 'processing' }, 'b')).toMatchObject({ status: 'processing' });
    expect(tareaDe(null, 'b')).toBeUndefined();
    expect(tareaDe([], 'b')).toBeUndefined();
    expect(['succeeded', 'succeed', 'SUCCEED', 'completed'].map((s) => estadoKling({ status: s }))).toEqual(['listo', 'listo', 'listo', 'listo']);
    expect(estadoKling({ task_status: 'failed' })).toBe('fallo');
    expect(['submitted', 'processing', 'queued', undefined].map((s) => estadoKling({ status: s }))).toEqual(['sigue', 'sigue', 'sigue', 'sigue']);
    expect(videoDe({ outputs: [{ type: 'cover', url: 'https://x/c.jpg' }, { type: 'video', url: 'https://x/v.mp4' }], usage: { output_duration: '5' } })).toEqual({ url: 'https://x/v.mp4', segundos: 5 });
    expect(videoDe({})).toEqual({ url: undefined, segundos: undefined });
  });

  it('la grabación dice de dónde sale', () => {
    expect(leerGrabacion('kling_4_flash').fuente).toMatch(/No es una llamada real/);
  });
});
