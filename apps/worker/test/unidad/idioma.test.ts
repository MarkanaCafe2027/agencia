// D163: Lyria solo acepta el prompt de la música en inglés. D164: semilla y bloqueo por «recitation checks».

import { describe, expect, it } from 'vitest';
import { INTENTOS_LYRIA_RECITACION, lyria, semillaAlAzar } from '../../src/audio/google.ts';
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

  it('D174: un acento no descarta un prompt en inglés (la marca o una frase suelta)', () => {
    for (const t of [
      'Warm instrumental lo-fi, 86 bpm, acoustic guitar, soft kalimba and light percussion for a year-end gathering at Markana Café',
      'Cheerful acoustic guitar and soft piano with light percussion, festive mood for a fin de año celebration',
      'Markana Café morning vibe, soft piano',
    ]) {
      expect(pareceIngles(t), t).toBe(true);
    }
  });

  it('D174: un prompt en español con una palabra en inglés sigue sin pasar', () => {
    for (const t of ['Lo-fi cálido para una reunión de fin de año', 'música acústica con piano', 'Música navideña, alegre y suave']) {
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

describe('Lyria: semilla y bloqueo por «recitation checks» (D164)', () => {
  const proveedor = { clave: 'vertex_lyria', nombre: 'Vertex AI Lyria', modelo: 'lyria-002', secreto: null, costoUnidad: 0.06 };
  const BLOQUEO = { error: { code: 400, message: 'Audio generation failed with the following error: All responses were blocked by recitation checks. Please modify your prompt and try again.', status: 'INVALID_ARGUMENT' } };
  const AUDIO = { predictions: [{ bytesBase64Encoded: Buffer.from('wav').toString('base64') }] };

  /** Responde el token de los metadatos y, en orden, las respuestas de Lyria. */
  function vertexFalso(respuestas: { estado: number; cuerpo: unknown }[]) {
    const cuerpos: any[] = [];
    const fetch = (async (url: string, init: RequestInit) => {
      if (String(url).includes('metadata.google.internal')) {
        return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), { status: 200 });
      }
      cuerpos.push(JSON.parse(String(init.body)));
      const r = respuestas.shift()!;
      return new Response(JSON.stringify(r.cuerpo), { status: r.estado });
    }) as unknown as typeof globalThis.fetch;
    return { entorno: entornoMedios({ env: { GOOGLE_CLOUD_PROJECT: 'p' }, fetch }), cuerpos };
  }
  const semillas = () => {
    let n = 100;
    return () => ++n;
  };

  it('cada llamada lleva una semilla distinta y ya no manda sample_count', async () => {
    const { entorno, cuerpos } = vertexFalso([{ estado: 200, cuerpo: AUDIO }, { estado: 200, cuerpo: AUDIO }]);
    const g = lyria(proveedor, entorno, semillas());
    const r = await g.componer({ prompt: 'warm acoustic guitar, 90 bpm', segundos: 12 });
    await g.componer({ prompt: 'warm acoustic guitar, 90 bpm', segundos: 12 });
    expect(r).toMatchObject({ mime: 'audio/wav', costoUsd: 0.06 });
    expect(cuerpos.map((c) => c.instances[0].seed)).toEqual([101, 102]);
    expect(cuerpos[0].parameters).toEqual({});
    expect(cuerpos[0].instances[0].prompt).toBe('warm acoustic guitar, 90 bpm. Instrumental only.');
  });

  it('si Lyria bloquea su música, prueba otra vez con otra semilla', async () => {
    const { entorno, cuerpos } = vertexFalso([{ estado: 400, cuerpo: BLOQUEO }, { estado: 200, cuerpo: AUDIO }]);
    const r = await lyria(proveedor, entorno, semillas()).componer({ prompt: 'warm acoustic guitar', segundos: 12 });
    expect(r.bytes.toString()).toBe('wav');
    expect(cuerpos.map((c) => c.instances[0].seed)).toEqual([101, 102]);
  });

  it(`con ${INTENTOS_LYRIA_RECITACION} bloqueos seguidos, da el error`, async () => {
    const { entorno, cuerpos } = vertexFalso([{ estado: 400, cuerpo: BLOQUEO }, { estado: 400, cuerpo: BLOQUEO }]);
    await expect(lyria(proveedor, entorno, semillas()).componer({ prompt: 'warm acoustic guitar', segundos: 12 })).rejects.toThrow(/recitation checks/);
    expect(cuerpos).toHaveLength(INTENTOS_LYRIA_RECITACION);
  });

  it('otro error no se reintenta aquí', async () => {
    const { entorno, cuerpos } = vertexFalso([{ estado: 400, cuerpo: { error: { message: 'Invalid argument' } } }]);
    await expect(lyria(proveedor, entorno, semillas()).componer({ prompt: 'warm acoustic guitar', segundos: 12 })).rejects.toThrow(/respondió 400/);
    expect(cuerpos).toHaveLength(1);
  });

  it('la semilla al azar va de 1 a 2^31 - 1', () => {
    for (let i = 0; i < 50; i++) {
      const s = semillaAlAzar();
      expect(Number.isInteger(s) && s >= 1 && s < 2 ** 31).toBe(true);
    }
  });
});
