// Pruebas de los SKILL.md (C1a): que estén los 10, que solo usen marcadores
// que el worker sabe llenar y que respeten las reglas de marca de CLAUDE.md.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MARCADORES, marcadoresEn } from '../apps/worker/src/marcadores.ts';

const RAIZ = join(import.meta.dirname, '..');
const CLAVES = [
  'director', 'investigador', 'estratega', 'copywriter', 'director_arte',
  'productor_video', 'productor_audio', 'editor_video', 'community', 'analista',
];
const leer = (clave: string) => readFileSync(join(RAIZ, 'skills', clave, 'SKILL.md'), 'utf8');

describe.each(CLAVES)('skills/%s/SKILL.md', (clave) => {
  it('existe y su name coincide con la carpeta', () => {
    expect(existsSync(join(RAIZ, 'skills', clave, 'SKILL.md'))).toBe(true);
    expect(leer(clave)).toMatch(new RegExp(`^---\\r?\\nname: ${clave}\\r?\\n`));
  });

  it('solo usa marcadores {{...}} que el worker sabe llenar', () => {
    const desconocidos = marcadoresEn(leer(clave)).filter((m) => !(m in MARCADORES));
    expect(desconocidos, `marcadores sin fuente en ${clave}`).toEqual([]);
  });

  it('no trae reglas que contradicen el libro de marca', () => {
    const t = leer(clave).toLowerCase();
    expect(t).not.toContain('te esperamos hoy');
    expect(t).not.toContain('hasta las 11');
    expect(t).not.toMatch(/en min[uú]scula/);
    expect(t).not.toMatch(/visitas\|/);
    expect(t).not.toMatch(/15 a 30 segundos|de 30 segundos/);
  });
});

describe('marcadores', () => {
  it('detecta un marcador desconocido', () => {
    const texto = 'Hola {{marca}} y {{inventado}}';
    expect(marcadoresEn(texto).filter((m) => !(m in MARCADORES))).toEqual(['inventado']);
  });
});

describe('reglas puntuales de C1a', () => {
  it('el Director usa modo_fuente con libro_marca, foto_subida y foto_tal_cual', () => {
    const d = leer('director');
    expect(d).toContain('"modo_fuente": "libro_marca|foto_subida|foto_tal_cual"');
    expect(d).not.toMatch(/modo_medio|desde_foto/);
  });

  it('el Director usa el objetivo reservas y admite linkedin', () => {
    const d = leer('director');
    expect(d).toContain('"objetivo": "reservas|');
    expect(d).toContain('|linkedin"');
  });

  it('el Editor de video rechaza más de 15 segundos', () => {
    expect(leer('editor_video')).toContain('Nunca más de 15');
  });

  it('el Community manager usa máximo 1 emoji', () => {
    expect(leer('community')).toContain('Máximo 1 emoji');
  });
});
