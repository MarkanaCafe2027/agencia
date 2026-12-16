// D166: cada prompt con sus referencias (nunca el logo), sin cierre ni logo generados con IA,
// varias referencias en Gemini y Veo en 1080p. Sin red: fetch falsos.

import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { entornoMedios, variableDeSecreto } from '../../src/medios/http.ts';
import { escenasDeVideo } from '../../src/medios/piezas.ts';
import {
  MAX_REFERENCIAS_IMAGEN, pideCierreOLogo, referenciasDePrompt, uuidsEnTexto, type FilaReferencia,
} from '../../src/medios/referencias.ts';
import { esFotoDelDueno, textoReferencias, vertexGeminiImagen, vertexVeo } from '../../src/medios/vertex.ts';
import { validarParte } from '../../src/plan-por-piezas.ts';

const LOGO = 'f964d03b-9568-4af2-b1e6-6e6a83f1a05b';
const CARRITO = '27b4fae2-255d-4a09-8d8c-66af6062fb32';
const VASO = '4aefbb97-d7a7-4ec5-be99-526614fa81ab';
const NINOS = '8ebcff64-70ee-4f0c-9bcf-6e9181f9d0aa';
const FRIO = '186f325e-e214-4c37-be95-50536c22f055';
const PATRON = '0a1b2c3d-1111-4222-8333-944455556666';
const SUBIDA = '9f9f9f9f-2222-4333-8444-955566667777';

const fila = (id: string, categoria: string, origen = 'libro_marca'): FilaReferencia => ({ id, archivo: `marca/${id}.png`, origen, categoria });
// Como en la pieza que salió mal: el logo es la primera de la lista.
const FILAS = [fila(LOGO, 'logo'), fila(CARRITO, 'producto'), fila(VASO, 'producto'), fila(NINOS, 'producto'), fila(FRIO, 'producto'), fila(PATRON, 'patron')];

describe('referenciasDePrompt (D166)', () => {
  it('manda la que nombra el prompt, no la primera de la lista (que era el logo)', () => {
    const r = referenciasDePrompt(`Front view of the coffee cart with umbrella from reference ${CARRITO} on fresh grass, no text, no logo`, FILAS, MAX_REFERENCIAS_IMAGEN);
    expect(r.ids).toEqual([CARRITO]);
    expect(r.prompt).toBe('Front view of the coffee cart with umbrella from reference image 1 on fresh grass, no text, no logo');
  });

  it('varias referencias en su orden, y el texto dice «reference image N»', () => {
    const r = referenciasDePrompt(`A paper cup from reference ${VASO} next to the kids cup from reference ${NINOS}, no text, no logo`, FILAS, 3);
    expect(r.ids).toEqual([VASO, NINOS]);
    expect(r.prompt).toBe('A paper cup from reference image 1 next to the kids cup from reference image 2, no text, no logo');
  });

  it('nunca manda un logo ni un patrón, y los quita del texto', () => {
    const r = referenciasDePrompt(`The cart from reference ${CARRITO} with the logo from reference ${LOGO} and pattern ${PATRON}, no text`, FILAS, 3);
    expect(r.ids).toEqual([CARRITO]);
    expect(r.prompt).not.toMatch(/[0-9a-f]{8}-/);
    expect(r.prompt).toBe('The cart from reference image 1 with the logo and pattern, no text');
  });

  it('respeta el máximo (1 en video) y quita del texto las que no entran', () => {
    const r = referenciasDePrompt(`Cup from reference ${FRIO} beside cup from reference ${NINOS}`, FILAS, 1);
    expect(r.ids).toEqual([FRIO]);
    expect(r.prompt).toBe('Cup from reference image 1 beside cup');
  });

  it('sin referencias en el prompt usa el primer producto de la pieza, no el logo', () => {
    expect(referenciasDePrompt('Iced latte on a wooden table, no text, no logo', FILAS, 3).ids).toEqual([CARRITO]);
    expect(referenciasDePrompt('Iced latte', [fila(LOGO, 'logo'), fila(PATRON, 'patron')], 3)).toEqual({ prompt: 'Iced latte', ids: [] });
  });

  it('D168: del libro de marca no van sus fotos de estilo; las del dueño sí', () => {
    const ESTILO = '5a5a5a5a-3333-4444-8555-966677778888';
    const filas = [fila(ESTILO, 'foto'), ...FILAS];
    const r = referenciasDePrompt(`Cups from reference ${VASO}, inspired by the composition of reference ${ESTILO}`, filas, 3);
    expect(r.ids).toEqual([VASO]);
    expect(r.prompt).not.toMatch(/[0-9a-f]{8}-/);
    expect(referenciasDePrompt(`Event from reference ${SUBIDA}`, [fila(SUBIDA, 'foto', 'subida')], 3).ids).toEqual([SUBIDA]);
  });

  it('con foto_subida, la foto del dueño va primero', () => {
    const filas = [fila(SUBIDA, 'foto', 'subida'), ...FILAS];
    expect(referenciasDePrompt(`Cup from reference ${VASO}`, filas, 3, SUBIDA).ids).toEqual([SUBIDA, VASO]);
  });

  it('reconoce los códigos en mayúsculas y entre paréntesis', () => {
    const r = referenciasDePrompt(`Cup (${VASO.toUpperCase()}) on linen`, FILAS, 3);
    expect(r.ids).toEqual([VASO]);
    expect(r.prompt).toBe('Cup reference image 1 on linen');
    expect(uuidsEnTexto(`a ${VASO} b ${VASO.toUpperCase()}`)).toEqual([VASO]);
  });
});

describe('pideCierreOLogo (D166)', () => {
  it('detecta la tarjeta final y el logo pedidos a la IA', () => {
    for (const t of [
      `2D post-production graphic end card from 13.7 to 15.0 seconds: solid off-white background with the official green circle logo from reference ${LOGO} centered`,
      'Closing card with the brand logo animated',
      'Cierre con logo de Markana y el llamado',
      'Tarjeta final con el logo',
      'Title card: Markana Café',
    ]) {
      expect(pideCierreOLogo(t), t).toBe(true);
    }
  });

  it('no confunde «no logo», «no text» ni «unbranded»', () => {
    for (const t of [
      'Professional commercial beverage photography of an iced latte, no people, no faces, no text, no logo',
      'Two unbranded cups side by side on linen, no logo',
      'Paper cup with latte art on a wooden table without any text or logo',
      'Manos que entregan un vaso frío en el jardín',
    ]) {
      expect(pideCierreOLogo(t), t).toBe(false);
    }
  });
});

describe('escenas del video sin el cierre (D166)', () => {
  it('salta la escena del cierre y conserva el índice de las demás', () => {
    const arte = {
      prompts: [
        { prompt: 'Iced latte hero shot, no text, no logo' },
        { prompt: 'Hands pouring milk, no text, no logo' },
        { prompt: 'End card with the official green circle logo centered' },
      ],
    };
    const guion = { escenas: [{ segundos: 5 }, { segundos: 5 }, { segundos: 2 }] };
    expect(escenasDeVideo(arte, guion)).toEqual([
      { prompt: 'Iced latte hero shot, no text, no logo', segundos: 5, indice: 0 },
      { prompt: 'Hands pouring milk, no text, no logo', segundos: 5, indice: 1 },
    ]);
  });
});

describe('el plan por piezas pide quitar el cierre con logo (D166)', () => {
  const video = { combinacion: 'texto_video' as const };

  it('Director de arte: un prompt con la tarjeta final pide corrección', () => {
    const r = validarParte('director_arte', { prompts: [{ prompt: 'Iced latte, no text, no logo' }, { prompt: 'End card with the official logo' }] }, video);
    expect(r).toEqual({ ok: false, error: 'un prompt pide el logo o la tarjeta de cierre: el editor pone el cierre con el logo oficial; quita ese prompt' });
    expect(validarParte('director_arte', { prompts: [{ prompt: 'Iced latte, no text, no logo' }] }, video).ok).toBe(true);
  });

  it('Productor de video: una escena de cierre con logo pide corrección', () => {
    const r = validarParte('productor_video', { duracion_s: 12, escenas: [{ visual: 'Vaso frío en el jardín' }, { visual: 'Cierre con logo de Markana' }] }, video);
    expect(r).toEqual({ ok: false, error: 'una escena es el cierre con el logo: el cierre no es una escena, va en "cierre" y lo arma el editor' });
    expect(validarParte('productor_video', { duracion_s: 12, escenas: [{ visual: 'Vaso frío en el jardín' }], cierre: 'Reserva tu fecha' }, video).ok).toBe(true);
  });
});

describe('Gemini con varias referencias y Veo en 1080p (D166)', () => {
  const proveedor = (clave: string, modelo: string) => ({ clave, nombre: clave, modelo, secreto: null, costoUnidad: 0.2 });

  function vertexFalso(respuestas: unknown[]) {
    const cuerpos: any[] = [];
    const fetch = (async (url: string, init: RequestInit) => {
      if (String(url).includes('metadata.google.internal')) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), { status: 200 });
      cuerpos.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify(respuestas.shift()), { status: 200 });
    }) as unknown as typeof globalThis.fetch;
    return { entorno: entornoMedios({ env: { GOOGLE_CLOUD_PROJECT: 'p' }, fetch, esperar: async () => {} }), cuerpos };
  }

  it('Gemini recibe todas las referencias del prompt, en orden', async () => {
    const png = await sharp({ create: { width: 8, height: 10, channels: 3, background: '#ffffff' } }).png().toBuffer();
    const { entorno, cuerpos } = vertexFalso([{ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: png.toString('base64') } }] } }] }]);
    const g = vertexGeminiImagen(proveedor('vertex_gemini_imagen', 'gemini-2.5-flash-image'), entorno);
    const refs = [{ ruta: 'marca/a.png', bytes: png }, { ruta: 'marca/b.png', bytes: png }];
    await g.generar({ prompt: 'Cup from reference image 1 next to cup from reference image 2', tipo: 'imagen', formato: '4:5', referencia: refs[0], referencias: refs });
    const partes = cuerpos[0].contents[0].parts;
    expect(partes.filter((x: any) => x.inlineData)).toHaveLength(2);
    expect(partes.at(-1).text).toContain("Reference images 1 to 2 are given in that order; match each product's shape, material, size and colors to its reference image");
    // D168: vasos lisos, sin el logo impreso.
    expect(partes.at(-1).text).toContain('leave any printed logo, label or text on it blank (a plain, unbranded surface)');
  });

  it('Veo 3 pide 1080p (y VEO_RESOLUCION lo cambia)', async () => {
    for (const [env, esperado] of [[{}, '1080p'], [{ VEO_RESOLUCION: '720p' }, '720p']] as const) {
      const { entorno, cuerpos } = vertexFalso([{ name: 'op-1' }, { done: true, error: { message: 'corte de la prueba' } }]);
      entorno.env = { ...entorno.env, ...env };
      const g = vertexVeo(proveedor('vertex_veo', 'veo-3.1-generate-001'), entorno);
      await expect(g.generar({ prompt: 'Iced latte, slow push-in', tipo: 'video', formato: '9:16', segundos: 4 })).rejects.toThrow('corte de la prueba');
      expect(cuerpos[0].parameters).toMatchObject({ aspectRatio: '9:16', durationSeconds: 4, generateAudio: false, resolution: esperado });
    }
  });
});

describe('fotos del dueño con su diseño impreso (D169)', () => {
  const libro = { ruta: 'marca/referencias/vaso_papel_8-12oz.png' };
  const dueno = { ruta: 'subidas/2026/12/vaso-impreso.jpg' };

  it('reconoce las fotos que subió el dueño por su ruta', () => {
    expect(esFotoDelDueno(dueno)).toBe(true);
    expect(esFotoDelDueno(libro)).toBe(false);
  });

  it('una foto del dueño conserva su diseño; una del libro sale lisa', () => {
    expect(textoReferencias([dueno])).toBe(
      ". Match the product's shape, material, size and colors to the reference image, but keep its printed design, logo and text exactly as in the photo (it is our real product)",
    );
    expect(textoReferencias([libro])).toBe(
      ". Match the product's shape, material, size and colors to the reference image, but leave any printed logo, label or text on it blank (a plain, unbranded surface)",
    );
    expect(textoReferencias([])).toBe('');
  });

  it('mezcladas: cada regla nombra sus referencias', () => {
    const t = textoReferencias([dueno, libro, libro]);
    expect(t).toContain('Reference images 1 to 3 are given in that order');
    expect(t).toContain('For reference image 1, keep its printed design, logo and text exactly as in the photo');
    expect(t).toContain('For reference images 2 and 3, leave any printed logo, label or text on it blank');
  });
});

describe('ElevenLabs en la nube (D169)', () => {
  it('el secreto markana-elevenlabs-key llega como MARKANA_ELEVENLABS_KEY, la variable que lee el adaptador', () => {
    expect(variableDeSecreto('markana-elevenlabs-key')).toBe('MARKANA_ELEVENLABS_KEY');
  });
});
