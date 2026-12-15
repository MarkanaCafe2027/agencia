// J1 (D161): esqueleto del plan, esquemas de cada especialista, orden por combinación y revisión.

import { describe, expect, it } from 'vitest';
import { fallosDeFicha, validarEsqueleto, type Ficha } from '../../src/piezas.ts';
import {
  TOPE_TOKENS_PIEZA, armar, conTope, especialistasDe, validarParte, validarRevision,
} from '../../src/plan-por-piezas.ts';
import { EQUIPO_ESQUELETO, protocoloEquipo } from '../../src/orquestador.ts';
import type { ConfigAgente } from '../../src/tipos.ts';

const HOY = '2026-12-14';

function ficha(n: number, cambios: Partial<Ficha> = {}): Ficha {
  const combinaciones = ['texto_imagen', 'texto_carrusel', 'solo_texto', 'texto_imagen', 'texto_imagen'] as const;
  return {
    fecha: `2026-12-${15 + (n % 5)}`,
    hora: '12:30',
    combinacion: combinaciones[n % 5],
    red: 'instagram',
    formato: 'imagen',
    redes_extra: [],
    motivo: 'Una sola idea que se entiende de un vistazo.',
    contexto: { tipo: 'fecha', referencia: 'Navidad', distritos: [] },
    objetivo: 'reservas',
    idea: `Idea ${n + 1}`,
    modo_fuente: 'libro_marca',
    referencias: [],
    encargo: 'Que se note el café hecho al momento.',
    ...cambios,
  };
}
const esqueleto = (piezas = [0, 1, 2, 3, 4].map((n) => ficha(n))) => ({ semana: HOY, resumen: 'Semana de fin de año.', piezas });

describe('validarEsqueleto', () => {
  it('acepta de 5 a 10 piezas dentro de los 7 días, con 3 combinaciones', () => {
    const r = validarEsqueleto(esqueleto(), HOY);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.esqueleto.piezas[0].encargo).toBe('Que se note el café hecho al momento.');
  });

  it('ignora los textos y partes si el Director los manda igual', () => {
    const conTexto = esqueleto().piezas.map((p) => ({ ...p, texto: 'Hola', arte: { prompts: [] } }));
    const r = validarEsqueleto(esqueleto(conTexto), HOY);
    expect(r.ok && r.esqueleto.piezas[0]).not.toHaveProperty('texto');
  });

  it('el encargo es opcional y corto', () => {
    const sin = esqueleto().piezas.map(({ encargo: _e, ...p }) => p);
    expect(validarEsqueleto(esqueleto(sin as Ficha[]), HOY).ok).toBe(true);
    const largo = validarEsqueleto(esqueleto([ficha(0, { encargo: 'x'.repeat(601) }), ...[1, 2, 3, 4].map((n) => ficha(n))]), HOY);
    expect(!largo.ok && largo.error).toContain('una o dos frases');
  });

  it('rechaza menos de 5 piezas, fechas fuera de la semana y menos de 3 combinaciones', () => {
    const pocas = validarEsqueleto(esqueleto([0, 1, 2].map((n) => ficha(n))), HOY);
    expect(!pocas.ok && pocas.error).toContain('al menos 5 piezas');
    const fuera = validarEsqueleto(esqueleto([ficha(0, { fecha: '2027-01-30' }), ...[1, 2, 3, 4].map((n) => ficha(n))]), HOY);
    expect(!fuera.ok && fuera.error).toContain('fuera de 2026-12-14 a 2026-12-21');
    const iguales = validarEsqueleto(esqueleto([0, 1, 2, 3, 4].map((n) => ficha(n, { combinacion: 'texto_imagen' }))), HOY);
    expect(!iguales.ok && iguales.error).toContain('mezcla al menos 3 distintas');
  });

  it('pide una pieza por cada fecha de relevancia 5', () => {
    const r = validarEsqueleto(esqueleto(), HOY, { fechas: [{ fecha: '2026-12-20', nombre: 'Día del Cafetero' }] });
    expect(!r.ok && r.error).toContain('Día del Cafetero (2026-12-20)');
  });

  it('con el video apagado no admite piezas de video', () => {
    const conVideo = esqueleto([ficha(0, { combinacion: 'solo_video', formato: 'reel' }), ...[1, 2, 3, 4].map((n) => ficha(n))]);
    expect(validarEsqueleto(conVideo, HOY).ok).toBe(true);
    const r = validarEsqueleto(conVideo, HOY, { video: false });
    expect(!r.ok && r.error).toContain('el video está apagado en Ajustes › Medios: piezas.0 (solo_video)');
  });
});

describe('fallosDeFicha', () => {
  it('pide motivo de 20 caracteres, contexto y la foto de la foto tal cual', () => {
    expect(fallosDeFicha(ficha(0))).toEqual([]);
    expect(fallosDeFicha(ficha(0, { motivo: 'Porque sí.' }))[0]).toContain('El motivo tiene 10 caracteres');
    expect(fallosDeFicha(ficha(0, { contexto: null }))[0]).toContain('Falta el contexto');
    expect(fallosDeFicha(ficha(0, { modo_fuente: 'foto_tal_cual' }))[0]).toContain('referencias vacío');
  });
});

describe('especialistasDe', () => {
  it('llama a cada especialista según la combinación, en orden', () => {
    expect(especialistasDe({ combinacion: 'solo_texto', modo_fuente: 'libro_marca' })).toEqual(['copywriter']);
    expect(especialistasDe({ combinacion: 'texto_imagen', modo_fuente: 'libro_marca' })).toEqual(['copywriter', 'director_arte']);
    expect(especialistasDe({ combinacion: 'texto_carrusel', modo_fuente: 'foto_subida' })).toEqual(['copywriter', 'director_arte']);
    const video = ['copywriter', 'productor_video', 'director_arte', 'productor_audio', 'editor_video'];
    expect(especialistasDe({ combinacion: 'texto_video', modo_fuente: 'libro_marca' })).toEqual(video);
    expect(especialistasDe({ combinacion: 'solo_video', modo_fuente: 'libro_marca' })).toEqual(video);
  });

  it('con la foto tal cual solo hace falta el texto', () => {
    expect(especialistasDe({ combinacion: 'texto_imagen', modo_fuente: 'foto_tal_cual' })).toEqual(['copywriter']);
  });
});

describe('validarParte', () => {
  const imagen = { combinacion: 'texto_imagen' as const };

  it('Copywriter: texto de 1 a 2200 caracteres, hashtags y textos de las redes extra', () => {
    const r = validarParte('copywriter', { texto: 'Hola. Reserva tu fecha.', variante_b: 'otra' }, imagen);
    expect(r).toEqual({ ok: true, valor: { texto: 'Hola. Reserva tu fecha.', hashtags: [], redes_extra: [] } });
    expect(validarParte('copywriter', { texto: '' }, imagen)).toMatchObject({ ok: false, error: 'texto: falta el texto' });
    expect(validarParte('copywriter', { texto: 'x'.repeat(2201) }, imagen).ok).toBe(false);
  });

  it('Director de arte: al menos un prompt; un carrusel, de 3 a 10', () => {
    const prompts = (n: number) => ({ prompts: Array.from({ length: n }, (_, i) => ({ escena: i + 1, prompt: 'Cup in a garden' })) });
    expect(validarParte('director_arte', prompts(1), imagen).ok).toBe(true);
    expect(validarParte('director_arte', {}, imagen)).toMatchObject({ ok: false, error: 'prompts: faltan los prompts' });
    expect(validarParte('director_arte', prompts(2), { combinacion: 'texto_carrusel' })).toMatchObject({
      ok: false, error: 'un carrusel necesita de 3 a 10 prompts; trae 2',
    });
    expect(validarParte('director_arte', prompts(3), { combinacion: 'texto_carrusel' }).ok).toBe(true);
  });

  it('acepta la parte envuelta en su nombre', () => {
    const r = validarParte('director_arte', { arte: { prompts: [{ prompt: 'Cup' }], formato: '4:5' } }, imagen);
    expect(r).toEqual({ ok: true, valor: { prompts: [{ prompt: 'Cup' }], formato: '4:5' } });
  });

  it('Productor de video: escenas y de 10 a 15 segundos', () => {
    const video = { combinacion: 'texto_video' as const };
    expect(validarParte('productor_video', { duracion_s: 12, escenas: [{ visual: 'Manos con un frappé' }] }, video).ok).toBe(true);
    expect(validarParte('productor_video', { duracion_s: 12 }, video)).toMatchObject({ ok: false, error: 'escenas: faltan las escenas' });
    expect(validarParte('productor_video', { duracion_s: 20, escenas: [{ visual: 'x' }] }, video)).toMatchObject({
      ok: false, error: 'el video dura 20 s: tiene que durar de 10 a 15 segundos',
    });
  });

  it('Productor de audio y Editor de video: un objeto JSON', () => {
    expect(validarParte('productor_audio', { modo: 'solo_musica' }, imagen).ok).toBe(true);
    expect(validarParte('editor_video', [1, 2], imagen)).toMatchObject({ ok: false, error: 'la respuesta tiene que ser un objeto JSON' });
  });
});

describe('validarRevision', () => {
  const agentes = ['copywriter', 'director_arte'] as const;

  it('ok, o cambios para los especialistas de la pieza', () => {
    expect(validarRevision({ ok: true }, [...agentes])).toEqual({ ok: true, valor: { ok: true } });
    const r = validarRevision({ cambios: [{ agente: 'copywriter', instruccion: 'Más corto.' }], alerta: 'Revisar' }, [...agentes]);
    expect(r).toEqual({ ok: true, valor: { ok: false, cambios: [{ agente: 'copywriter', instruccion: 'Más corto.' }], alerta: 'Revisar' } });
  });

  it('rechaza un agente que no trabaja en la pieza y cambios vacíos', () => {
    const r = validarRevision({ cambios: [{ agente: 'productor_video', instruccion: 'x' }] }, [...agentes]);
    expect(!r.ok && r.error).toContain('agente tiene que ser uno de: copywriter, director_arte');
    expect(validarRevision({ cambios: [] }, [...agentes]).ok).toBe(false);
    expect(validarRevision('ok', [...agentes]).ok).toBe(false);
  });
});

describe('armar y tope de tokens', () => {
  it('junta la ficha con las partes y los textos de las redes extra', () => {
    const f = ficha(0, { redes_extra: [{ red: 'facebook', formato: 'imagen' }, { red: 'linkedin', formato: 'post' }] });
    const p = armar(f, { copy: { texto: 'Hola.', hashtags: ['#MarkanaCafe'], redes_extra: [{ red: 'facebook', texto: 'Para tu casa.' }] }, arte: { prompts: [{ prompt: 'Cup' }] } }, null);
    expect(p).toMatchObject({ texto: 'Hola.', hashtags: ['#MarkanaCafe'], arte: { prompts: [{ prompt: 'Cup' }] }, guion: {}, publicacion: 'auto', alerta: null });
    expect(p.redes_extra).toEqual([{ red: 'facebook', formato: 'imagen', texto: 'Para tu casa.' }, { red: 'linkedin', formato: 'post' }]);
    expect(p).not.toHaveProperty('encargo');
  });

  it(`las etapas 2 y 3 nunca piden más de ${TOPE_TOKENS_PIEZA} tokens`, () => {
    const agente = { maxTokensSalida: 32000 } as ConfigAgente;
    expect(conTope(agente).maxTokensSalida).toBe(8000);
    expect(conTope({ ...agente, maxTokensSalida: 4000 }).maxTokensSalida).toBe(4000);
  });

  it('el Director del esqueleto solo tiene al Investigador y al Estratega', () => {
    expect(EQUIPO_ESQUELETO).toEqual(['investigador', 'estratega']);
    expect(protocoloEquipo([], 'Entrega el esqueleto.')).toContain('Entrega el esqueleto.');
  });
});
