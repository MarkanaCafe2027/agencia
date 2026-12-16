// E2b: los adaptadores reales (Vertex, FLUX, Kling por FAL y Runway) con respuestas grabadas.
// Nada sale a internet: el fetch reproduce test/grabaciones/*.json en orden.

import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { crearAdaptador } from '../../src/medios/adaptadores.ts';
import { clipConAcercamiento, duracion } from '../../src/medios/ffmpeg.ts';
import { variableDeSecreto } from '../../src/medios/http.ts';
import { segundosKling } from '../../src/medios/kling.ts';
import { segundosRunway } from '../../src/medios/runway.ts';
import type { PedidoMedio, Referencia } from '../../src/medios/tipos.ts';
import { segundosVeo } from '../../src/medios/vertex.ts';
import { leerGrabacion, reproducir, type Archivos } from '../grabadora.ts';

const archivos: Archivos = {};
let referencia: Referencia;

beforeAll(async () => {
  // Lo que «devuelve» el proveedor: una imagen 3:4 y un clip vertical de 2 s.
  archivos.imagen = await sharp({ create: { width: 1536, height: 2048, channels: 3, background: { r: 221, g: 245, b: 236 } } }).jpeg().toBuffer();
  const cuadro = await sharp({ create: { width: 360, height: 640, channels: 3, background: { r: 52, g: 194, b: 154 } } }).jpeg().toBuffer();
  archivos.video = await clipConAcercamiento(cuadro, 360, 640, 2);
  referencia = {
    ruta: 'marca/referencias/vaso_papel.png',
    bytes: await sharp({ create: { width: 2400, height: 2400, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } } }).png().toBuffer(),
  };
}, 30_000);

const imagen = (formato: PedidoMedio['formato'] = '4:5'): PedidoMedio => ({
  prompt: 'Paper cup from reference vaso_papel on a light wooden table in a garden, morning natural light, white and green tones, no text, no logo',
  tipo: 'imagen',
  formato,
  referencia,
});
const video = (segundos: number): PedidoMedio => ({ prompt: 'Steam rising from the cup. Camera: slow zoom in', tipo: 'video', formato: '9:16', segundos, referencia });

async function medidas(bytes: Buffer) {
  const m = await sharp(bytes).metadata();
  return { format: m.format, width: m.width, height: m.height };
}

describe('respuestas grabadas: cada adaptador entrega lo mismo que el simulado', () => {
  it('Vertex Imagen: 3:4 recortado a 1080x1350, con la referencia del producto y el token de la cuenta de servicio', async () => {
    const g = leerGrabacion('vertex_imagen');
    const { entorno, vistos, pendientes, proveedor } = reproducir(g, archivos);
    const r = await crearAdaptador(proveedor, entorno).generar(imagen());
    expect(pendientes).toEqual([]);
    expect(r).toMatchObject({ mime: 'image/jpeg', costoUsd: 0.04 });
    expect(await medidas(r.bytes)).toEqual({ format: 'jpeg', width: 1080, height: 1350 });
    expect(vistos[0].cabeceras['metadata-flavor']).toBe('Google');
    const pedido = vistos[2];
    expect(pedido.cabeceras.authorization).toBe('Bearer ya29.token-de-prueba');
    expect(pedido.cuerpo.parameters).toEqual({ sampleCount: 1, aspectRatio: '3:4' });
    expect(pedido.cuerpo.instances[0].referenceImages[0]).toMatchObject({ referenceType: 'REFERENCE_TYPE_SUBJECT', referenceId: 1 });
    // La referencia va como PNG de 1536 px como mucho.
    const ref = Buffer.from(pedido.cuerpo.instances[0].referenceImages[0].referenceImage.bytesBase64Encoded, 'base64');
    expect(await medidas(ref)).toEqual({ format: 'png', width: 1536, height: 1536 });
  });

  it('Gemini 2.5 Flash Image (D155): región global, la referencia como imagen de entrada, 4:5 directo y el negativo en el texto', async () => {
    const g = leerGrabacion('vertex_gemini_imagen');
    const { entorno, vistos, pendientes, proveedor } = reproducir(g, archivos);
    const r = await crearAdaptador(proveedor, entorno).generar(imagen());
    expect(pendientes).toEqual([]);
    expect(r).toMatchObject({ mime: 'image/jpeg', costoUsd: 0.039 });
    expect(await medidas(r.bytes)).toEqual({ format: 'jpeg', width: 1080, height: 1350 });
    const pedido = vistos[2];
    expect(pedido.url).toMatch(/^https:\/\/aiplatform\.googleapis\.com\/v1\/projects\/agencia-agentes-123\/locations\/global\//);
    expect(pedido.cabeceras.authorization).toBe('Bearer ya29.token-de-prueba');
    expect(pedido.cuerpo.generationConfig).toEqual({ responseModalities: ['IMAGE'], candidateCount: 1, imageConfig: { aspectRatio: '4:5' } });
    const [ref, texto] = pedido.cuerpo.contents[0].parts;
    expect(ref.inlineData.mimeType).toBe('image/png');
    expect(await medidas(Buffer.from(ref.inlineData.data, 'base64'))).toEqual({ format: 'png', width: 1536, height: 1536 });
    expect(texto.text).toMatch(/exactly like the reference image\. Avoid: text, logo, watermark/);
  });

  it('Gemini Image sin referencia manda solo el texto; GEMINI_REGION cambia la región', async () => {
    const g = leerGrabacion('vertex_gemini_imagen');
    g.intercambios[2].url = g.intercambios[2].url.replace('https://aiplatform', 'https://us-central1-aiplatform').replace('/global/', '/us-central1/');
    const { entorno, vistos, pendientes, proveedor } = reproducir(g, archivos, { env: { GEMINI_REGION: 'us-central1' } });
    await crearAdaptador(proveedor, entorno).generar({ ...imagen('1:1'), referencia: undefined });
    expect(pendientes).toEqual([]);
    expect(vistos[2].cuerpo.contents[0].parts).toHaveLength(1);
    expect(vistos[2].cuerpo.generationConfig.imageConfig.aspectRatio).toBe('1:1');
  });

  it('Vertex Veo: pide 4 s para 3 s, sin audio, consulta cada 10 s y recorta a lo pedido', async () => {
    const g = leerGrabacion('vertex_veo');
    const { entorno, vistos, esperas, pendientes, proveedor } = reproducir(g, archivos);
    const gen = crearAdaptador(proveedor, entorno);
    expect(gen.segundosCobrados?.(3)).toBe(4);
    const r = await gen.generar({ ...video(1), segundos: 1 });
    expect(pendientes).toEqual([]);
    expect(r.mime).toBe('video/mp4');
    expect(r.costoUsd).toBeCloseTo(0.6);
    expect(await duracion(r.bytes)).toBeCloseTo(1, 1);
    const inicio = vistos[1].cuerpo;
    expect(inicio.parameters).toMatchObject({ aspectRatio: '9:16', durationSeconds: 4, generateAudio: false, sampleCount: 1, resolution: '1080p' });
    expect(inicio.parameters.negativePrompt).toMatch(/logo/);
    expect(inicio.instances[0].image.mimeType).toBe('image/png');
    expect(vistos[2].cuerpo.operationName).toMatch(/operations\//);
    expect(esperas).toEqual([10_000, 10_000]);
    // El token se pide una sola vez y se reutiliza mientras no vence.
    expect(vistos.filter((v) => v.url.includes('/token'))).toHaveLength(1);
  }, 30_000);

  it('FLUX: proporción 4:5 y la referencia; la clave va en x-key y nunca a la URL de descarga', async () => {
    const { entorno, vistos, esperas, pendientes, proveedor } = reproducir(leerGrabacion('flux'), archivos);
    const r = await crearAdaptador(proveedor, entorno).generar(imagen());
    expect(pendientes).toEqual([]);
    expect(r).toMatchObject({ mime: 'image/jpeg', costoUsd: 0.04 });
    expect(await medidas(r.bytes)).toEqual({ format: 'jpeg', width: 1080, height: 1350 });
    expect(vistos[0].cabeceras['x-key']).toBe('clave-de-prueba-flux');
    expect(vistos[0].cuerpo).toMatchObject({ aspect_ratio: '4:5', output_format: 'jpeg' });
    expect(typeof vistos[0].cuerpo.input_image).toBe('string');
    expect(vistos[1].cabeceras['x-key']).toBe('clave-de-prueba-flux');
    expect(vistos[3].cabeceras).toEqual({});
    expect(esperas).toEqual([2_000, 2_000]);
  });

  it('Kling Image por FAL: 3:4 con la referencia en data URI y la clave de FAL', async () => {
    const { entorno, vistos, pendientes, proveedor } = reproducir(leerGrabacion('kling_imagen'), archivos);
    const r = await crearAdaptador(proveedor, entorno).generar(imagen('9:16'));
    expect(pendientes).toEqual([]);
    expect(r.costoUsd).toBeCloseTo(0.063);
    expect(await medidas(r.bytes)).toEqual({ format: 'jpeg', width: 1080, height: 1920 });
    expect(vistos[0].cabeceras.authorization).toBe('Key clave-de-prueba-fal');
    expect(vistos[0].cuerpo).toMatchObject({ aspect_ratio: '9:16', num_images: 1 });
    expect(vistos[0].cuerpo.image_url).toMatch(/^data:image\/png;base64,/);
  });

  it('Kling video por FAL: cobra 5 s, anima la referencia y entrega lo pedido', async () => {
    const { entorno, vistos, esperas, pendientes, proveedor } = reproducir(leerGrabacion('kling_video'), archivos);
    const r = await crearAdaptador(proveedor, entorno).generar(video(2));
    expect(pendientes).toEqual([]);
    expect(r.costoUsd).toBeCloseTo(0.56);
    expect(await medidas(await firstFrame(r.bytes))).toMatchObject({ width: 1080, height: 1920 });
    expect(await duracion(r.bytes)).toBeCloseTo(2, 1);
    expect(vistos[0].cuerpo).toMatchObject({ duration: '5', aspect_ratio: '9:16' });
    expect(vistos[0].cuerpo.negative_prompt).toMatch(/sepia/);
    expect(esperas).toEqual([10_000, 10_000, 10_000]);
  }, 30_000);

  it('Runway: image_to_video con la versión de la API, 720:1280 y 5 s', async () => {
    const { entorno, vistos, pendientes, proveedor } = reproducir(leerGrabacion('runway'), archivos);
    const r = await crearAdaptador(proveedor, entorno).generar(video(2));
    expect(pendientes).toEqual([]);
    expect(r).toMatchObject({ mime: 'video/mp4' });
    expect(r.costoUsd).toBeCloseTo(0.25);
    expect(vistos[0].cabeceras).toMatchObject({ authorization: 'Bearer clave-de-prueba-runway', 'x-runway-version': '2024-11-06' });
    expect(vistos[0].cuerpo).toMatchObject({ model: 'gen4_turbo', ratio: '720:1280', duration: 5 });
    expect(vistos[0].cuerpo.promptImage).toMatch(/^data:image\/png;base64,/);
  }, 30_000);
});

/** Primer cuadro de un MP4, para medir su tamaño con sharp. */
async function firstFrame(mp4: Buffer): Promise<Buffer> {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-frames:v', '1', '-f', 'image2', '-c:v', 'png', 'pipe:1'], { input: mp4, maxBuffer: 50 * 1024 * 1024 });
  return r.stdout;
}

describe('errores: claros, en español y sin filtrar la clave', () => {
  it('sin la variable del secreto no llama a nadie y dice cuál falta', async () => {
    const g = leerGrabacion('flux');
    const { entorno, vistos, proveedor } = reproducir({ ...g, env: {} }, archivos);
    expect(() => crearAdaptador(proveedor, entorno)).toThrow(/Falta la clave de FLUX \(Black Forest Labs\): la variable MARKANA_FLUX_KEY/);
    for (const n of ['kling_imagen', 'kling_video', 'runway']) {
      const otro = reproducir({ ...leerGrabacion(n), env: { MARKANA_FLUX_KEY: 'x' } }, archivos);
      expect(() => crearAdaptador(otro.proveedor, otro.entorno)).toThrow(/Falta la clave/);
    }
    expect(vistos).toEqual([]);
  });

  it('con el modelo de ejemplo (MODELO_FLUX) no se crea el adaptador', () => {
    const g = leerGrabacion('flux');
    const { entorno } = reproducir(g, archivos);
    expect(() => crearAdaptador({ ...g.proveedor, modelo: 'MODELO_FLUX' }, entorno)).toThrow(/Falta el ID del modelo de FLUX/);
    expect(() => crearAdaptador({ ...g.proveedor, clave: 'otro' }, entorno)).toThrow(/No hay adaptador/);
  });

  it('un 401 que repite la clave no la deja en el mensaje', async () => {
    const g = leerGrabacion('flux');
    g.intercambios = [{ metodo: 'POST', url: g.intercambios[0].url, respuesta: { status: 401, json: { detail: 'Invalid key clave-de-prueba-flux' } } }];
    const { entorno, proveedor } = reproducir(g, archivos);
    const e = await crearAdaptador(proveedor, entorno).generar(imagen()).catch((x) => x);
    expect(e.message).toMatch(/la clave no es válida/);
    expect(e.message).not.toContain('clave-de-prueba-flux');
    expect(e.message).toContain('***');
  });

  it('402 y 429 se explican', async () => {
    for (const [status, texto] of [[402, 'no queda saldo'], [429, 'demasiados pedidos']] as const) {
      const g = leerGrabacion('kling_imagen');
      g.intercambios = [{ ...g.intercambios[0], respuesta: { status, json: { detail: 'x' } } }];
      const { entorno, proveedor } = reproducir(g, archivos);
      await expect(crearAdaptador(proveedor, entorno).generar(imagen())).rejects.toThrow(texto);
    }
  });

  it('FLUX moderado: el filtro de seguridad bloqueó la imagen', async () => {
    const g = leerGrabacion('flux');
    g.intercambios = [g.intercambios[0], { ...g.intercambios[1], respuesta: { status: 200, json: { status: 'Content Moderated' } } }];
    const { entorno, proveedor } = reproducir(g, archivos);
    await expect(crearAdaptador(proveedor, entorno).generar(imagen())).rejects.toThrow(/filtro de seguridad/);
  });

  it('FLUX: si la URL de consulta no es de BFL no se manda la clave', async () => {
    const g = leerGrabacion('flux');
    g.intercambios = [{ ...g.intercambios[0], respuesta: { status: 200, json: { id: 'x', polling_url: 'https://otro-sitio.example/robar' } } }];
    const { entorno, vistos, proveedor } = reproducir(g, archivos);
    await expect(crearAdaptador(proveedor, entorno).generar(imagen())).rejects.toThrow(/no devolvió una dirección/);
    expect(vistos).toHaveLength(1);
  });

  it('Kling: la cola nunca termina y se corta a tiempo', async () => {
    const g = leerGrabacion('kling_video');
    const sigue = g.intercambios[2];
    g.intercambios = [g.intercambios[0], sigue, sigue, sigue];
    const { entorno, proveedor } = reproducir(g, archivos, { sondeo: { imagen: { cadaMs: 2_000, veces: 3 }, video: { cadaMs: 10_000, veces: 3 } } });
    await expect(crearAdaptador(proveedor, entorno).generar(video(5))).rejects.toThrow(/no terminó a tiempo \(30 s\)/);
  });

  it('Runway: sin referencia no llama; una tarea fallida trae su motivo', async () => {
    const g = leerGrabacion('runway');
    const uno = reproducir(g, archivos);
    await expect(crearAdaptador(uno.proveedor, uno.entorno).generar({ ...video(5), referencia: undefined })).rejects.toThrow(/necesita una imagen de partida/);
    expect(uno.vistos).toEqual([]);
    g.intercambios = [g.intercambios[0], { ...g.intercambios[1], respuesta: { status: 200, json: { id: 'x', status: 'FAILED', failure: 'Prompt rechazado por moderación' } } }];
    const dos = reproducir(g, archivos);
    await expect(crearAdaptador(dos.proveedor, dos.entorno).generar(video(5))).rejects.toThrow(/la tarea falló \(Prompt rechazado/);
  });

  it('Vertex Imagen sin imagen por el filtro de seguridad', async () => {
    const g = leerGrabacion('vertex_imagen');
    g.intercambios[2] = { ...g.intercambios[2], respuesta: { status: 200, json: { predictions: [{ raiFilteredReason: 'Contiene personas' }] } } };
    const { entorno, proveedor } = reproducir(g, archivos);
    await expect(crearAdaptador(proveedor, entorno).generar(imagen())).rejects.toThrow(/filtro de seguridad la bloqueó \(Contiene personas\)/);
  });

  it('Gemini Image bloqueada por el filtro', async () => {
    const g = leerGrabacion('vertex_gemini_imagen');
    g.intercambios[2] = { ...g.intercambios[2], respuesta: { status: 200, json: { promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } } } };
    const { entorno, proveedor } = reproducir(g, archivos);
    await expect(crearAdaptador(proveedor, entorno).generar(imagen())).rejects.toThrow(/Gemini 2.5 Flash Image \(Vertex AI\) no devolvió imagen: el filtro de seguridad la bloqueó \(PROHIBITED_CONTENT\)/);
  });

  it('Veo con error en la operación', async () => {
    const g = leerGrabacion('vertex_veo');
    g.intercambios = [...g.intercambios.slice(0, 2), { ...g.intercambios[2], respuesta: { status: 200, json: { done: true, error: { code: 3, message: 'Image is not supported' } } } }];
    const { entorno, proveedor } = reproducir(g, archivos);
    await expect(crearAdaptador(proveedor, entorno).generar(video(5))).rejects.toThrow(/Vertex AI Veo: Image is not supported/);
  });

  it('Kling: un resultado que no es https no se baja', async () => {
    const g = leerGrabacion('kling_imagen');
    g.intercambios[3] = { ...g.intercambios[3], respuesta: { status: 200, json: { images: [{ url: 'http://v3.fal.media/x.jpeg' }] } } };
    g.intercambios.pop();
    const { entorno, proveedor } = reproducir(g, archivos);
    await expect(crearAdaptador(proveedor, entorno).generar(imagen())).rejects.toThrow(/no es https/);
  });
});

describe('segundos que cobra cada proveedor', () => {
  it('Veo 3: 4, 6 u 8; Veo 2: de 5 a 8; Kling y Runway: 5 o 10', () => {
    expect([1, 4, 5, 7, 8, 12].map((s) => segundosVeo('veo-3.0-generate-001', s))).toEqual([4, 4, 6, 8, 8, 8]);
    expect([1, 6, 12].map((s) => segundosVeo('veo-2.0-generate-001', s))).toEqual([5, 6, 8]);
    expect([1, 5, 5.5, 10, 15].map(segundosKling)).toEqual([5, 5, 10, 10, 10]);
    expect([3, 7].map(segundosRunway)).toEqual([5, 10]);
  });

  it('la variable de un secreto es su nombre en mayúsculas', () => {
    expect(variableDeSecreto('markana-flux-key')).toBe('MARKANA_FLUX_KEY');
    expect(variableDeSecreto('consultora-fal-key')).toBe('CONSULTORA_FAL_KEY');
  });

  it('las grabaciones dicen de dónde salen', () => {
    for (const n of ['vertex_gemini_imagen', 'vertex_imagen', 'vertex_veo', 'flux', 'kling_imagen', 'kling_video', 'runway']) {
      expect(leerGrabacion(n).fuente).toMatch(/No es una llamada real/);
    }
  });
});
