// D172: «Grabar mi voz» en el panel: formatos, tamaño, líneas y el guion, sin base.

import { describe, expect, it } from 'vitest';
import { ErrorApi } from '../../lib/errores';
import { lineaValida, lineasDeGuionVideo, MAX_BYTES_GRABACION, tipoDeGrabacion, validarAudio } from '../../lib/grabaciones';

const falla = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e as ErrorApi;
  }
  throw new Error('no falló');
};

describe('formato del audio', () => {
  it('acepta lo que graban los navegadores y lo que se sube a mano, sin los parámetros', () => {
    expect(tipoDeGrabacion('audio/webm;codecs=opus')).toEqual({ mime: 'audio/webm', extension: 'webm' });
    expect(tipoDeGrabacion('audio/mp4')).toEqual({ mime: 'audio/mp4', extension: 'm4a' });
    expect(tipoDeGrabacion('AUDIO/MPEG')).toEqual({ mime: 'audio/mpeg', extension: 'mp3' });
    expect(tipoDeGrabacion('audio/x-wav')).toEqual({ mime: 'audio/x-wav', extension: 'wav' });
  });

  it('rechaza lo que no es audio', () => {
    expect(tipoDeGrabacion('video/mp4')).toBeNull();
    expect(tipoDeGrabacion(null)).toBeNull();
  });

  it('valida el tamaño: ni vacío ni más de 10 MB', () => {
    expect(validarAudio(Buffer.alloc(5000), 'audio/webm')).toEqual({ mime: 'audio/webm', extension: 'webm' });
    expect(falla(() => validarAudio(Buffer.alloc(10), 'audio/webm'))).toMatchObject({ estado: 400, codigo: 'AUDIO_VACIO' });
    expect(falla(() => validarAudio(Buffer.alloc(MAX_BYTES_GRABACION + 1), 'audio/webm'))).toMatchObject({ codigo: 'AUDIO_GRANDE' });
    expect(falla(() => validarAudio(Buffer.alloc(5000), 'image/png'))).toMatchObject({ codigo: 'AUDIO_INVALIDO' });
  });
});

describe('líneas del guion', () => {
  it('la línea es un número de 0 a 49', () => {
    expect(lineaValida('0')).toBe(0);
    expect(lineaValida('12')).toBe(12);
    for (const malo of ['-1', '1.5', 'a', '50', '']) expect(falla(() => lineaValida(malo))).toMatchObject({ codigo: 'LINEA_INVALIDA' });
  });

  it('las líneas son las del Productor de audio o, si no hay, la locución del guion; sin voz con solo música', () => {
    const conAudio = JSON.stringify({ audio: { lineas: [{ voz: 'narradora', texto: ' Hola ' }, { voz: 'barista', texto: '' }] }, guion: { locucion: [{ voz: 'x', texto: 'no' }] } });
    expect(lineasDeGuionVideo(conAudio)).toEqual([{ voz: 'narradora', texto: 'Hola' }]);
    expect(lineasDeGuionVideo({ guion: { locucion: [{ voz: 'cliente', texto: 'Reserva tu fecha.' }] } })).toEqual([{ voz: 'cliente', texto: 'Reserva tu fecha.' }]);
    expect(lineasDeGuionVideo({ audio: { modo: 'solo_musica', lineas: [{ texto: 'x' }] } })).toEqual([]);
    expect(lineasDeGuionVideo('no es json')).toEqual([]);
  });
});
