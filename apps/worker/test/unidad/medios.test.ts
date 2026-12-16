// Paso 8.1 y 8.2 sin base: el proveedor simulado (sharp y FFmpeg), las escenas del video, el
// formato de cada pieza, el presupuesto y la guardia de la nube.

import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { duracion, unirClips } from '../../src/medios/ffmpeg.ts';
import { comprobarModoMedios, formatoDePieza, opcionesMediosDesdeEntorno } from '../../src/medios/index.ts';
import { escenasDeVideo, promptsDeArte, soloUuids } from '../../src/medios/piezas.ts';
import { costoEstimado, entraEnElLimite } from '../../src/medios/presupuesto.ts';
import { generadorSimulado, imagenSimulada } from '../../src/medios/simulado.ts';

describe('proveedor simulado (8.1)', () => {
  it('imagen de 1080x1350 o 1080x1920 en JPEG, sin costo', async () => {
    const g = generadorSimulado();
    for (const [formato, alto] of [['4:5', 1350], ['9:16', 1920], ['1:1', 1080]] as const) {
      const r = await g.generar({ prompt: 'Paper cup on a light wooden table, morning light', tipo: 'imagen', formato });
      expect(r).toMatchObject({ mime: 'image/jpeg', costoUsd: 0 });
      expect(await sharp(r.bytes).metadata()).toMatchObject({ format: 'jpeg', width: 1080, height: alto });
    }
  });

  it('usa la referencia y soporta un prompt larguísimo o con caracteres raros', async () => {
    const referencia = { ruta: 'marca/referencias/vaso.png', bytes: await sharp({ create: { width: 400, height: 400, channels: 3, background: { r: 250, g: 250, b: 250 } } }).png().toBuffer() };
    const img = await imagenSimulada({ prompt: `${'café ☕ 漢字 '.repeat(200)}`, formato: '4:5', referencia });
    expect((await sharp(img).metadata()).height).toBe(1350);
  });

  it('video de los segundos pedidos (como mucho 15), con acercamiento', async () => {
    const r = await generadorSimulado().generar({ prompt: 'Steam rising from a cup', tipo: 'video', formato: '9:16', segundos: 2 });
    expect(r).toMatchObject({ mime: 'video/mp4', costoUsd: 0 });
    expect(await duracion(r.bytes)).toBeCloseTo(2, 1);
  }, 30_000);

  it('une clips de distinto tamaño en uno del formato de la pieza', async () => {
    const g = generadorSimulado();
    const a = await g.generar({ prompt: 'A', tipo: 'video', formato: '9:16', segundos: 1 });
    const b = await g.generar({ prompt: 'B', tipo: 'video', formato: '4:5', segundos: 1 });
    const unido = await unirClips([a.bytes, b.bytes], 1080, 1920);
    expect(await duracion(unido)).toBeCloseTo(2, 1);
  }, 30_000);
});

describe('escenas y prompts', () => {
  it('toma los prompts del Director de arte y descarta los vacíos', () => {
    expect(promptsDeArte({ prompts: [{ prompt: ' cup ' }, { prompt: '' }, { nada: 1 }, 'x'] })).toEqual([{ prompt: 'cup', movimiento: '' }]);
    expect(promptsDeArte({})).toEqual([]);
  });

  it('el video no pasa de 15 segundos: la última escena se acorta', () => {
    const arte = { prompts: [{ prompt: 'a', movimiento: 'slow zoom in' }, { prompt: 'b' }, { prompt: 'c' }, { prompt: 'd' }] };
    const guion = { escenas: [{ segundos: 6 }, { segundos: 6 }, { segundos: 6 }, { segundos: 6 }] };
    const e = escenasDeVideo(arte, guion);
    expect(e.map((x) => x.segundos)).toEqual([6, 6, 3]);
    expect(e[0].prompt).toBe('a. Camera: slow zoom in');
  });

  it('sin segundos usa 5 por escena; sin prompt usa lo que se ve en la escena', () => {
    expect(escenasDeVideo({}, { escenas: [{ visual: 'Vaso frío en el jardín' }] })).toEqual([{ prompt: 'Vaso frío en el jardín', segundos: 5, indice: 0 }]);
  });

  it('formato: el del Director de arte, o 9:16 para historias y reels y 4:5 para el resto', () => {
    expect(formatoDePieza('imagen', '9:16')).toBe('9:16');
    expect(formatoDePieza('historia', undefined)).toBe('9:16');
    expect(formatoDePieza('reel', 'cualquier cosa')).toBe('9:16');
    expect(formatoDePieza('post', undefined)).toBe('4:5');
  });

  it('solo pasan los IDs que son UUID (el modelo puede inventar «ref_03»)', () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(soloUuids([id, 'ref_03', id, 3])).toEqual([id]);
  });
});

describe('presupuesto (HU-29)', () => {
  it('CA2: con US$4.80 gastados de US$5, un video de US$0.50 no entra', () => {
    expect(entraEnElLimite(4.8, 0.5, 5)).toBe(false);
    expect(entraEnElLimite(4.5, 0.5, 5)).toBe(true);
  });

  it('estima por imagen o por segundo de video; sin precio cargado, 0', () => {
    expect(costoEstimado(0.112, 'video', 5)).toBeCloseTo(0.56);
    expect(costoEstimado(0.014, 'imagen')).toBe(0.014);
    expect(costoEstimado(null, 'imagen')).toBe(0);
  });
});

describe('MEDIOS_MODO', () => {
  it('simulado solo con MEDIOS_MODO=simulado', () => {
    expect(opcionesMediosDesdeEntorno({ MEDIOS_MODO: 'simulado' }).modo).toBe('simulado');
    expect(opcionesMediosDesdeEntorno({}).modo).toBe('real');
  });

  it('en Cloud Run el simulado detiene el worker (K_SERVICE o CLOUD_RUN_JOB)', () => {
    expect(() => comprobarModoMedios({ MEDIOS_MODO: 'simulado' })).not.toThrow();
    expect(() => comprobarModoMedios({ MEDIOS_MODO: 'simulado', K_SERVICE: 'worker' })).toThrow(/Cloud Run/);
    expect(() => comprobarModoMedios({ MEDIOS_MODO: 'simulado', CLOUD_RUN_JOB: 'plan-markana' })).toThrow(/Cloud Run/);
    expect(() => comprobarModoMedios({ CLOUD_RUN_JOB: 'plan-markana' })).not.toThrow();
  });
});
