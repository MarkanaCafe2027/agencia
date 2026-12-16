// D163: Lyria solo acepta el prompt de la música en inglés.

import { describe, expect, it } from 'vitest';
import { lyria } from '../../src/audio/google.ts';
import { pareceIngles } from '../../src/audio/idioma.ts';
import { entornoMedios } from '../../src/medios/http.ts';
import { validarParte } from '../../src/plan-por-piezas.ts';

describe('pareceIngles', () => {
  it('acepta prompts de música en inglés', () => {
    for (const t of [
      'warm acoustic guitar and soft ukulele, 95 bpm, cheerful and relaxed, morning garden feel, 12 seconds',
      'Lo-fi, 85 bpm',
      'warm acoustic',
      'bossa nova',
      'cafe vibe with soft piano',
    ]) {
      expect(pareceIngles(t), t).toBe(true);
    }
  });

  it('rechaza prompts en español, con o sin acentos, y el texto vacío', () => {
    for (const t of [
      'Lo-fi cálido, 85 bpm, guitarra suave',
      'Acústico alegre',
      'acustico alegre',
      'jazz suave',
      'musica tranquila de fondo con guitarra',
      '¿algo festivo?',
      '',
      '   ',
    ]) {
      expect(pareceIngles(t), t).toBe(false);
    }
  });
});

describe('Productor de audio en el plan por piezas', () => {
  const video = { combinacion: 'texto_video' as const };

  it('pide la corrección si la música viene en español', () => {
    expect(validarParte('productor_audio', { modo: 'solo_musica', musica: { prompt: 'Acústico alegre', duracion_s: 12 } }, video)).toEqual({
      ok: false,
      error: 'el prompt de la música tiene que estar en inglés: el generador de música (Lyria) solo acepta inglés',
    });
    expect(validarParte('productor_audio', { audio: { musica: 'guitarra suave y alegre' } }, video).ok).toBe(false);
  });

  it('acepta la música en inglés y el audio sin música', () => {
    expect(validarParte('productor_audio', { modo: 'solo_musica', musica: { prompt: 'warm acoustic, 90 bpm', duracion_s: 12 } }, video).ok).toBe(true);
    expect(validarParte('productor_audio', { modo: 'una_voz', lineas: [] }, video).ok).toBe(true);
  });
});

describe('Lyria', () => {
  it('no llama a Vertex con un prompt en español y lo dice claro', async () => {
    let llamadas = 0;
    const entorno = entornoMedios({
      env: { GOOGLE_CLOUD_PROJECT: 'p' },
      fetch: (async () => {
        llamadas++;
        throw new Error('no debería llamar');
      }) as unknown as typeof fetch,
    });
    const g = lyria({ clave: 'vertex_lyria', nombre: 'Vertex AI Lyria', modelo: 'lyria-002', secreto: null, costoUnidad: 0.06 }, entorno);
    await expect(g.componer({ prompt: 'Lo-fi cálido, 85 bpm', segundos: 12 })).rejects.toThrow(
      'Vertex AI Lyria solo acepta el prompt de la música en inglés, y este no lo está: «Lo-fi cálido, 85 bpm»',
    );
    expect(llamadas).toBe(0);
  });
});
