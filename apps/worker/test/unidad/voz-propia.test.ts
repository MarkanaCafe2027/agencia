// D172: «Grabar mi voz» en el worker, sin base ni ffmpeg.

import { describe, expect, it } from 'vitest';
import { AVISO_FALTA_VOZ, lineasSinGrabar, usaVozPropia, vocesDeGrabaciones } from '../../src/voz-propia.ts';

const lineas = [{ texto: 'Llevamos el café a tu evento.', desde_s: 0.5 }, { texto: 'Reserva tu fecha.' }, { texto: 'Escríbenos por WhatsApp.', desde_s: 9 }];

describe('usaVozPropia', () => {
  const db = (fila: unknown, error?: { code: string }) => ({
    query: async () => {
      if (error) throw Object.assign(new Error('x'), error);
      return { rows: fila ? [fila] : [] };
    },
  });

  it('lee marca.voces_propias', async () => {
    expect(await usaVozPropia(db({ voces_propias: true }))).toBe(true);
    expect(await usaVozPropia(db({ voces_propias: false }))).toBe(false);
    expect(await usaVozPropia(db(null))).toBe(false);
  });

  it('antes de 024 (sin la columna) es no; otro error se propaga', async () => {
    expect(await usaVozPropia(db(null, { code: '42703' }))).toBe(false);
    await expect(usaVozPropia(db(null, { code: '42P01' }))).rejects.toThrow('x');
  });
});

describe('líneas grabadas', () => {
  it('dice qué líneas faltan, por su posición', () => {
    expect(lineasSinGrabar(lineas, [])).toEqual([0, 1, 2]);
    expect(lineasSinGrabar(lineas, [{ linea: 2, archivo: 'c' }, { linea: 0, archivo: 'a' }])).toEqual([1]);
    expect(lineasSinGrabar(lineas, [0, 1, 2].map((linea) => ({ linea, archivo: `${linea}` })))).toEqual([]);
  });

  it('arma las pistas en el orden del guion, con el texto y el inicio de cada línea', () => {
    const grabaciones = [
      { linea: 2, archivo: 'grabaciones/p/2.webm' },
      { linea: 0, archivo: 'grabaciones/p/0.webm' },
      { linea: 1, archivo: 'grabaciones/p/1.m4a' },
      { linea: 7, archivo: 'grabaciones/p/7.webm' }, // una línea que ya no está en el guion
    ];
    const segundos = new Map([['grabaciones/p/0.webm', 2.4], ['grabaciones/p/1.m4a', 1.6], ['grabaciones/p/2.webm', 2.1]]);
    expect(vocesDeGrabaciones(lineas, grabaciones, segundos)).toEqual([
      { archivo: 'grabaciones/p/0.webm', segundos: 2.4, texto: 'Llevamos el café a tu evento.', desde_s: 0.5, voz: 'propia' },
      { archivo: 'grabaciones/p/1.m4a', segundos: 1.6, texto: 'Reserva tu fecha.', desde_s: undefined, voz: 'propia' },
      { archivo: 'grabaciones/p/2.webm', segundos: 2.1, texto: 'Escríbenos por WhatsApp.', desde_s: 9, voz: 'propia' },
    ]);
  });

  it('el aviso explica qué hacer', () => {
    expect(AVISO_FALTA_VOZ).toBe('Falta grabar tu voz: abre la pieza y usa «Grabar mi voz».');
  });
});
