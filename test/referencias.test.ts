import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: módulo .mjs sin tipos
import { archivosDeMarca, faltantes, leerSql, rutasDelSql, tipoDe } from '../scripts/lib/referencias.mjs';

const MARCA = fileURLToPath(new URL('../markana_marca/', import.meta.url));

describe('referencias:subir', () => {
  it('lleva cada archivo a marca/<carpeta>/<archivo>', () => {
    const dir = mkdtempSync(join(tmpdir(), 'marca-'));
    for (const c of ['logos', 'referencias', 'patrones']) mkdirSync(join(dir, c));
    writeFileSync(join(dir, 'logos', 'isotipo_verde.png'), 'x');
    writeFileSync(join(dir, 'logos', '.DS_Store'), 'x');
    writeFileSync(join(dir, 'patrones', 'patron.jpg'), 'x');
    writeFileSync(join(dir, 'LEEME.md'), 'x');
    expect(archivosDeMarca(dir).map((a: { ruta: string; tipo: string }) => [a.ruta, a.tipo])).toEqual([
      ['marca/logos/isotipo_verde.png', 'image/png'],
      ['marca/patrones/patron.jpg', 'image/jpeg'],
    ]);
  });

  it('lee las rutas del SQL y avisa de las que faltan', () => {
    const sql = "values ('a', 'logo', 'libro_marca', 'marca/logos/a.png', '1'), ('b', 'logo', 'libro_marca', 'marca/logos/b.png', '2');";
    expect(rutasDelSql(sql)).toEqual(['marca/logos/a.png', 'marca/logos/b.png']);
    expect(faltantes(sql, [{ ruta: 'marca/logos/a.png' }])).toEqual(['marca/logos/b.png']);
    expect(tipoDe('X.PNG')).toBe('image/png');
    expect(tipoDe('notas.txt')).toBe('application/octet-stream');
  });

  it('el paquete de marca tiene todos los archivos que nombra referencias_marca.sql', () => {
    const sql = leerSql(MARCA);
    const archivos = archivosDeMarca(MARCA);
    // Las imágenes no están en Git (D01): sin ellas esta prueba no aplica.
    if (archivos.length === 0) return;
    expect(rutasDelSql(sql)).toHaveLength(24);
    expect(faltantes(sql, archivos)).toEqual([]);
  });
});
