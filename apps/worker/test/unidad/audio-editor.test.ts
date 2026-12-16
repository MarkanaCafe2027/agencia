// E3a: adaptadores de voz y música con respuestas grabadas, y las piezas del Editor de video
// (subtítulos, lista de edición y cierre). Nada sale a internet ni toca la base.

import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { COLOR } from '@agencia/estilo';
import { elevenlabs } from '../../src/audio/elevenlabs.ts';
import { chirp3, geminiTts, lyria } from '../../src/audio/google.ts';
import { musicaSimulada, vozSimulada } from '../../src/audio/simulado.ts';
import { FRASE_MUESTRA, type Voz } from '../../src/audio/tipos.ts';
import { CTA_POR_DEFECTO, ctaDeCierre, imagenDeCierre } from '../../src/editor/cierre.ts';
import { armarEdl, MAX_CONTENIDO, mezclaDe } from '../../src/editor/edl.ts';
import { lineasDeVoz, promptDeMusica } from '../../src/editor/index.ts';
import { assDe, bloquesDeSubtitulo, colorAss, subtitulosDeLinea, vttDe } from '../../src/editor/subtitulos.ts';
import { duracion } from '../../src/medios/ffmpeg.ts';
import { textoMedios } from '../../src/medios/index.ts';
import { desdeCarpeta } from '../../src/plantillas/recursos.ts';
import { leerGrabacion, reproducir, type Archivos } from '../grabadora.ts';
import { RAIZ } from '../ayuda.ts';

const archivos: Archivos = {};
const narradora: Voz = { clave: 'narradora', vozId: 'Kore', idioma: 'es-US', estilo: 'cálida y cercana' };

beforeAll(async () => {
  archivos.audio = (await vozSimulada().hablar({ texto: 'Hola', voz: narradora })).bytes;
  archivos.musica = (await musicaSimulada().componer({ prompt: 'x', segundos: 3 })).bytes;
}, 30_000);

describe('voces y música con respuestas grabadas', () => {
  it('Gemini-TTS: voz del catálogo en es-US, instrucción de estilo y costo por carácter', async () => {
    const { entorno, vistos, pendientes, proveedor } = reproducir(leerGrabacion('google_tts_gemini'), archivos);
    const r = await geminiTts(proveedor, entorno).hablar({ texto: FRASE_MUESTRA, voz: narradora, estilo: 'pausa antes de «reserva»' });
    expect(pendientes).toEqual([]);
    expect(r.mime).toBe('audio/wav');
    expect(r.costoUsd).toBeCloseTo(0.00002 * FRASE_MUESTRA.length, 8);
    const pedido = vistos.at(-1)!;
    expect(pedido.cabeceras.authorization).toBe('Bearer ya29.token-de-prueba');
    expect(pedido.cabeceras['x-goog-user-project']).toBe('agencia-agentes-123');
    expect(pedido.cuerpo).toEqual({
      input: { text: FRASE_MUESTRA, prompt: 'cálida y cercana. pausa antes de «reserva»' },
      voice: { languageCode: 'es-US', name: 'Kore', modelName: 'gemini-2.5-flash-tts' },
      audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 },
    });
    expect(await duracion(r.bytes)).toBeGreaterThan(0);
  });

  it('Chirp 3 HD: sin instrucción de estilo (no la acepta)', async () => {
    const { entorno, vistos, pendientes, proveedor } = reproducir(leerGrabacion('google_tts_chirp3'), archivos);
    await chirp3(proveedor, entorno).hablar({ texto: 'Arma tu evento', voz: { ...narradora, vozId: 'es-US-Chirp3-HD-Aoede' }, estilo: 'alegre' });
    expect(pendientes).toEqual([]);
    expect(vistos.at(-1)!.cuerpo.input).toEqual({ text: 'Arma tu evento' });
    expect(vistos.at(-1)!.cuerpo.voice).toEqual({ languageCode: 'es-US', name: 'es-US-Chirp3-HD-Aoede' });
  });

  it('ElevenLabs: la clave va en xi-api-key y nunca en la URL; devuelve MP3', async () => {
    const { entorno, vistos, pendientes, proveedor } = reproducir(leerGrabacion('elevenlabs'), archivos);
    const r = await elevenlabs(proveedor, entorno).hablar({ texto: 'Reserva tu fecha', voz: { ...narradora, vozId: 'voz-eleven-1' } });
    expect(pendientes).toEqual([]);
    expect(r).toMatchObject({ mime: 'audio/mpeg' });
    expect(r.costoUsd).toBeCloseTo(0.0001 * 'Reserva tu fecha'.length, 8);
    expect(vistos[0].cabeceras['xi-api-key']).toBe('sk-clave-de-prueba');
    expect(vistos[0].url).not.toContain('sk-clave');
    expect(vistos[0].cuerpo).toMatchObject({ model_id: 'eleven_multilingual_v2', language_code: 'es' });
  });

  it('ElevenLabs sin su clave no se puede crear (pasa al respaldo sin gastar intentos)', () => {
    const { entorno, proveedor } = reproducir({ ...leerGrabacion('elevenlabs'), env: {} }, archivos);
    expect(() => elevenlabs(proveedor, entorno)).toThrow(/MARKANA_ELEVENLABS_KEY/);
  });

  it('Lyria: siempre instrumental, sin voces, y se cobra por pista', async () => {
    const { entorno, vistos, pendientes, proveedor } = reproducir(leerGrabacion('vertex_lyria'), archivos);
    const r = await lyria(proveedor, entorno).componer({ prompt: 'Warm lo-fi, 85 bpm, soft guitar', segundos: 30 });
    expect(pendientes).toEqual([]);
    expect(r).toMatchObject({ mime: 'audio/wav', costoUsd: 0.06 });
    // Lyria 2 solo está en la región global (D155).
    expect(vistos.at(-1)!.url).toMatch(/^https:\/\/aiplatform\.googleapis\.com\/v1\/projects\/agencia-agentes-123\/locations\/global\/publishers\/google\/models\/lyria-002:predict$/);
    const inst = vistos.at(-1)!.cuerpo.instances[0];
    expect(inst.prompt).toMatch(/Instrumental only\.$/);
    expect(inst.negative_prompt).toMatch(/vocals/);
    // D163 y D164: el prompt va en inglés y cada llamada lleva su semilla, sin sample_count.
    expect(Number.isInteger(inst.seed)).toBe(true);
    expect(vistos.at(-1)!.cuerpo.parameters).toEqual({});
  });
});

describe('subtítulos (Paso 8.5)', () => {
  it('2 líneas de 32 caracteres como mucho, sin cortar palabras', () => {
    const bloques = bloquesDeSubtitulo('Hola, somos Markana. Llevamos el café a tu evento. Escríbenos por WhatsApp y reserva tu fecha.');
    for (const b of bloques) {
      const lineas = b.split('\n');
      expect(lineas.length).toBeLessThanOrEqual(2);
      for (const l of lineas) expect(l.length).toBeLessThanOrEqual(32);
    }
    expect(bloques.join(' ').replace(/\n/g, ' ')).toBe('Hola, somos Markana. Llevamos el café a tu evento. Escríbenos por WhatsApp y reserva tu fecha.');
  });

  it('reparte el tiempo de la línea y termina justo con la voz', () => {
    const s = subtitulosDeLinea('Un buen café donde estés. Arma tu evento con nosotros y celebra tranquilo.', 0.5, 5);
    expect(s[0].desde_s).toBe(0.5);
    expect(s.at(-1)!.hasta_s).toBe(5.5);
    for (let i = 1; i < s.length; i++) expect(s[i].desde_s).toBeCloseTo(s[i - 1].hasta_s, 1);
  });

  it('WebVTT para el panel y ASS con DM Sans en verde Markana sobre negro', () => {
    const subs = [{ desde_s: 0.5, hasta_s: 2.25, texto: 'Reserva tu fecha' }];
    expect(vttDe(subs)).toBe('WEBVTT\n\n1\n00:00:00.500 --> 00:00:02.250\nReserva tu fecha\n');
    const ass = assDe(subs, 1080, 1920);
    expect(ass).toContain(`Style: Marca,DM Sans Medium,63,${colorAss(COLOR.verdeMarkana)},${colorAss(COLOR.verdeMarkana)},${colorAss(COLOR.negro)}`);
    expect(ass).toContain('Dialogue: 0,0:00:00.50,0:00:02.25,Marca,,0,0,0,,Reserva tu fecha');
    expect(colorAss('#34C29A')).toBe('&H009AC234');
  });
});

describe('lista de edición (D129)', () => {
  const clips = [{ archivo: 'c1', segundos: 5 }, { archivo: 'c2', segundos: 5 }, { archivo: 'c3', segundos: 5 }];

  it('con voz: el video dura lo que la voz (más el cierre), recortando la escena más larga', () => {
    const edl = armarEdl({ clips, voces: [{ archivo: 'v1', segundos: 4, texto: 'Llevamos el café a tu evento.' }, { archivo: 'v2', segundos: 3, texto: 'Reserva tu fecha.' }], cta: 'Reserva tu fecha', logo: 'l' });
    // 0,5 + 4 + 0,3 + 3 + 0,5 de cola = 8,3 → mínimo 8,5; más 1,5 de cierre = 10.
    expect(edl.duracion_s).toBe(10);
    expect(edl.pistas_audio.map((a) => a.desde_s)).toEqual([0.5, 4.8]);
    const total = edl.pistas_video.reduce((s, p) => s + p.recorte[1] - p.recorte[0] + p.extender_s, 0);
    expect(total).toBeCloseTo(8.5, 2);
    expect(edl.subtitulos[0].desde_s).toBe(0.5);
    expect(edl.alerta).toBeNull();
  });

  it('sin voz: usa los clips (hasta 13,5 s) y el texto en pantalla como subtítulo', () => {
    const edl = armarEdl({ clips: clips.map((c, i) => ({ ...c, textoPantalla: `Escena ${i + 1}` })), voces: [], musica: { archivo: 'm' }, cta: 'x', logo: 'l' });
    expect(edl.duracion_s).toBe(15);
    expect(edl.pistas_video.reduce((s, p) => s + p.recorte[1], 0)).toBeCloseTo(MAX_CONTENIDO, 2);
    expect(edl.subtitulos.map((s) => s.texto)).toEqual(['Escena 1', 'Escena 2', 'Escena 3']);
    expect(edl.pistas_audio).toEqual([{ archivo: 'm', tipo: 'musica', desde_s: 0, volumen_db: -10 }]);
  });

  it('pocos clips: la última escena se alarga (cuadro fijo) hasta el mínimo de 10 s', () => {
    const edl = armarEdl({ clips: [{ archivo: 'c1', segundos: 3 }], voces: [], cta: 'x', logo: 'l' });
    expect(edl.pistas_video[0]).toMatchObject({ recorte: [0, 3], extender_s: 5.5 });
    expect(edl.duracion_s).toBe(10);
    expect(edl.alerta).toMatch(/subtítulos/);
  });

  it('nunca pasa de 15 s: la línea que no cabe se queda fuera con alerta (la voz no se acelera)', () => {
    const edl = armarEdl({ clips, voces: [{ archivo: 'v1', segundos: 9, texto: 'a' }, { archivo: 'v2', segundos: 6, texto: 'Esta línea ya no entra' }], cta: 'x', logo: 'l' });
    expect(edl.duracion_s).toBeLessThanOrEqual(15);
    expect(edl.pistas_audio.map((a) => a.archivo)).toEqual(['v1']);
    expect(edl.alerta).toMatch(/Esta línea ya no entra/);
  });

  it('la mezcla del Productor de audio se acota', () => {
    expect(mezclaDe({ musica_bajo_voz_db: -50, musica_sola_db: 6 })).toEqual({ musica_bajo_voz_db: -30, musica_sola_db: -3 });
    expect(mezclaDe(null)).toEqual({ musica_bajo_voz_db: -18, musica_sola_db: -10 });
  });
});

describe('guion, cierre y textos', () => {
  it('líneas del Productor de audio; si no hay, la locución del guion; solo_musica no lleva voz', () => {
    const guion = { locucion: [{ voz: 'barista', texto: 'Hola', intencion: 'cercano', desde_s: 1 }], musica: 'lo-fi' };
    expect(lineasDeVoz({}, guion)).toEqual([{ voz: 'barista', texto: 'Hola', estilo: 'cercano', desde_s: 1 }]);
    expect(lineasDeVoz({ lineas: [{ voz: 'narradora', texto: 'Arma tu evento', estilo: 'cálida' }] }, guion)[0]).toMatchObject({ voz: 'narradora', estilo: 'cálida' });
    expect(lineasDeVoz({ modo: 'solo_musica' }, guion)).toEqual([]);
    expect(promptDeMusica({ musica: { prompt: 'acústico' } }, guion)).toBe('acústico');
    expect(promptDeMusica({}, guion)).toBe('lo-fi');
  });

  it('el cierre lleva uno de los tres CTA de la marca; nunca «te esperamos hoy»', () => {
    expect(ctaDeCierre('¡Reserva tu fecha ya!')).toBe('Reserva tu fecha');
    expect(ctaDeCierre('escribenos por whatsapp')).toBe('Escríbenos por WhatsApp');
    expect(ctaDeCierre('Te esperamos hoy hasta las 11')).toBe(CTA_POR_DEFECTO);
    expect(ctaDeCierre(undefined)).toBe(CTA_POR_DEFECTO);
  });

  it('el cierre sin logo en el bucket sale solo con el CTA y lo avisa; con logo, lo pone', async () => {
    const sinLogo = await imagenDeCierre(async () => { throw new Error('no existe'); }, 1080, 1920, 'Arma tu evento');
    expect(sinLogo.sinLogo).toBe(true);
    expect((await sharp(sinLogo.imagen).metadata()).width).toBe(1080);
    try {
      const conLogo = await imagenDeCierre(desdeCarpeta(`${RAIZ}/markana_marca`), 1080, 1920, 'Arma tu evento');
      expect(conLogo.sinLogo).toBe(false);
    } catch {
      // Sin markana_marca/logos (no están en Git, D01): basta con el caso sin logo.
    }
  });

  it('el Director sabe si los videos van con voz y música (8.6)', () => {
    expect(textoMedios({ imagen: true, video: true, voz: false, musica: true })).toMatch(/sin locución/);
    expect(textoMedios({ imagen: true, video: true, voz: true, musica: false })).toMatch(/sin música/);
    expect(textoMedios({ imagen: true, video: false, voz: false, musica: false })).not.toMatch(/locución/);
  });
});
