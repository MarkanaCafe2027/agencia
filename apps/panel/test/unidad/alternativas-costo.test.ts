// HU-12 (D143): casillas que aplican a cada combinación y costo estimado del formulario.
import { describe, expect, it } from 'vitest';
import { cambiablesDe, efectivos, estimarCosto, textoCosto, type DatosCosto } from '../../lib/alternativas-costo';

const base = (c: Partial<DatosCosto>): DatosCosto => ({
  combinacion: 'texto_video',
  cambiables: cambiablesDe('texto_video', 'libro_marca'),
  imagenes: 1,
  segundos_video: 12,
  caracteres_voz: 100,
  precios: { llamada: 0.01, imagen: 0.04, video_segundo: 0.5, voz_caracter: 0.0001, musica_pista: 0.06 },
  especialistas: { texto: 1, imagen: 1, video: 4, audio: 2, formato: 4, red: 2, horario: 1 },
  ...c,
});

describe('alternativas: costo estimado', () => {
  it('solo se muestran las casillas que aplican', () => {
    expect(cambiablesDe('solo_texto', 'libro_marca')).toEqual(['texto', 'formato', 'red', 'horario']);
    expect(cambiablesDe('texto_imagen', 'foto_tal_cual')).toEqual(['texto', 'formato', 'red', 'horario']);
    expect(efectivos([], ['texto', 'red'])).toEqual(['texto', 'red']);
    expect(efectivos(['red'], ['texto', 'red'])).toEqual(['red']);
  });

  it('2 videos nuevos: modelos más 12 s de video, voz y música por alternativa', () => {
    const e = estimarCosto(base({}), ['video'], 2);
    // (2 + 4·2) llamadas · 0.01 + 2 · (12·0.5 + 100·0.0001 + 0.06)
    expect(e).toEqual({ usd: 12.24, imagenes: 0, videos: 2, audios: 0 });
    expect(textoCosto(e)).toBe('≈ US$12.24, incluye 2 videos');
  });

  it('solo texto no gasta en medios', () => {
    const e = estimarCosto(base({ combinacion: 'texto_imagen', cambiables: cambiablesDe('texto_imagen', null) }), ['texto'], 3);
    expect(e).toEqual({ usd: 0.05, imagenes: 0, videos: 0, audios: 0 });
    expect(textoCosto(e)).toBe('≈ US$0.05, solo modelos');
    expect(textoCosto(estimarCosto(base({ combinacion: 'texto_carrusel', cambiables: cambiablesDe('texto_carrusel', null), imagenes: 3 }), ['imagen'], 2))).toBe('≈ US$0.28, incluye 6 imágenes');
  });
});
