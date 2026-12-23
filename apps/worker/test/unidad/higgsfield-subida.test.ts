// D180: la subida de la foto a Higgsfield lleva las cabeceras firmadas tal cual. No usa ffmpeg.

import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { crearAdaptador } from '../../src/medios/adaptadores.ts';
import { leerGrabacion, reproducir } from '../grabadora.ts';

describe('Higgsfield: subida de la foto', () => {
  it('manda un solo content-type, el que firmó Higgsfield', async () => {
    const g = structuredClone(leerGrabacion('higgsfield_seedance'));
    // El pedido del video se rechaza: aquí solo interesa la subida.
    g.intercambios[2].respuesta = { status: 400, json: { detail: 'corte de la prueba' } };
    const { entorno, vistos, proveedor } = reproducir(g, {});
    const bytes = await sharp({ create: { width: 360, height: 640, channels: 3, background: '#34C29A' } }).png().toBuffer();
    await expect(
      crearAdaptador(proveedor, entorno).generar({
        prompt: 'Steam', tipo: 'video', formato: '9:16', segundos: 5, referencia: { ruta: 'marca/referencias/vaso_papel.png', bytes },
      }),
    ).rejects.toThrow();
    expect(vistos[1].metodo).toBe('PUT');
    expect(vistos[1].cabeceras).toEqual({ 'content-type': 'image/png', 'x-amz-tagging': 'retention=temporary' });
  }, 60_000);
});
