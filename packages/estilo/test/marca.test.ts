import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COLOR, LETRA, SENAL_ESTADO, TINTA, TOKENS, mezclar } from '../src/index.ts';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));

// Carpetas con código que pinta algo: el panel, el worker y los paquetes.
const CARPETAS = [
  'apps/panel/app', 'apps/panel/components', 'apps/panel/lib',
  'apps/worker/src', 'apps/programador',
  'packages/estilo/src',
  'scripts',
];
const EXTENSIONES = /\.(ts|tsx|mts|js|mjs|css)$/;
const IGNORAR = new Set(['node_modules', '.next', 'dist', 'test', 'test-results', 'e2e']);
// Únicos archivos donde se permite escribir un hex: el que lee tokens.json y la copia del libro de marca.
const PERMITIDOS = new Set(['packages/estilo/src/marca.ts', 'packages/estilo/src/tokens.json']);
const HEX = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;

function archivos(dir: string): string[] {
  let st;
  try { st = statSync(dir); } catch { return []; }
  if (!st.isDirectory()) return EXTENSIONES.test(dir) ? [dir] : [];
  return readdirSync(dir).flatMap((n) => (IGNORAR.has(n) ? [] : archivos(join(dir, n))));
}

const colores = Object.values(TOKENS.colores).map((c) => c.hex.toUpperCase());

describe('tokens.json es la única fuente de colores', () => {
  it('la copia de packages/estilo es igual al libro de marca', () => {
    const libro = JSON.parse(readFileSync(join(RAIZ, 'markana_marca/tokens.json'), 'utf8'));
    expect(TOKENS).toEqual(libro);
  });

  it('ningún archivo de código escribe un hex propio', () => {
    const fuera: string[] = [];
    for (const carpeta of CARPETAS) {
      for (const ruta of archivos(join(RAIZ, carpeta))) {
        const rel = relative(RAIZ, ruta).replaceAll('\\', '/');
        if (PERMITIDOS.has(rel)) continue;
        for (const m of readFileSync(ruta, 'utf8').matchAll(HEX)) fuera.push(`${rel}: ${m[0]}`);
      }
    }
    expect(fuera, 'Usa COLOR, TINTA o SENAL_ESTADO de @agencia/estilo').toEqual([]);
  });

  it('marca.ts solo tiene hex de tokens.json o las señales de estado (D47)', () => {
    const texto = readFileSync(join(RAIZ, 'packages/estilo/src/marca.ts'), 'utf8');
    const permitidos = new Set([...colores, ...Object.values(SENAL_ESTADO)]);
    const extra = [...texto.matchAll(HEX)].map((m) => m[0].toUpperCase()).filter((h) => !permitidos.has(h));
    expect(extra).toEqual([]);
  });

  it('COLOR sale de tokens.json', () => {
    expect(COLOR.verdeMarkana).toBe('#34C29A');
    expect(Object.values(COLOR).every((h) => colores.includes(h.toUpperCase()))).toBe(true);
  });

  it('las letras salen de tokens.json', () => {
    expect(LETRA.titulos).toBe(TOKENS.tipografia.titulos.familia);
    expect(LETRA.textos).toBe(TOKENS.tipografia.textos.familia);
  });

  it('el panel carga las letras de tokens.json (next/font pide el nombre escrito)', () => {
    const layout = readFileSync(join(RAIZ, 'apps/panel/app/layout.tsx'), 'utf8');
    const importadas = layout.match(/import \{([^}]+)\} from "next\/font\/google"/)?.[1]
      .split(',').map((n) => n.trim().replaceAll('_', ' ')).sort();
    expect(importadas).toEqual([LETRA.titulos, LETRA.textos].sort());
  });
});

describe('mezclar y TINTA', () => {
  it('mezcla dos colores en la proporción pedida', () => {
    expect(mezclar('#000000', '#FFFFFF', 1)).toBe('#000000');
    expect(mezclar('#000000', '#FFFFFF', 0)).toBe('#FFFFFF');
    expect(mezclar('#000000', '#FFFFFF', 0.5)).toBe('#808080');
  });

  it('las tintas son el negro de marca aclarado con blanco', () => {
    expect(TINTA.secundaria).toBe(mezclar(COLOR.negro, COLOR.blanco, 0.72));
    expect(TINTA.apagada).toBe(mezclar(COLOR.negro, COLOR.blanco, 0.45));
    expect(TINTA.secundaria).toBe('#5B5B5B');
  });
});
