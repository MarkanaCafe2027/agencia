// Lógica de «referencias:subir» sin efectos (D93): qué archivos subir y con qué ruta.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Carpetas del paquete de marca que van al bucket, bajo marca/<carpeta>/. */
export const CARPETAS_MARCA = ['logos', 'referencias', 'patrones'];

const TIPOS = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

/** Tipo de contenido por extensión; lo que no es imagen conocida va como binario. */
export function tipoDe(nombre) {
  const ext = nombre.slice(nombre.lastIndexOf('.')).toLowerCase();
  return TIPOS[ext] ?? 'application/octet-stream';
}

/** Lista { local, ruta, tipo } de cada archivo de las carpetas de marca (sin ocultos). */
export function archivosDeMarca(raizMarca) {
  const lista = [];
  for (const carpeta of CARPETAS_MARCA) {
    const dir = join(raizMarca, carpeta);
    let nombres = [];
    try { nombres = readdirSync(dir); } catch { continue; }
    for (const nombre of nombres.sort()) {
      if (nombre.startsWith('.')) continue;
      const local = join(dir, nombre);
      if (!statSync(local).isFile()) continue;
      lista.push({ local, ruta: `marca/${carpeta}/${nombre}`, tipo: tipoDe(nombre) });
    }
  }
  return lista;
}

/** Rutas marca/... que nombra referencias_marca.sql. */
export function rutasDelSql(sql) {
  return [...new Set([...sql.matchAll(/'(marca\/[^']+)'/g)].map((m) => m[1]))];
}

/** Rutas que el SQL nombra pero que no están entre los archivos a subir. */
export function faltantes(sql, archivos) {
  const hay = new Set(archivos.map((a) => a.ruta));
  return rutasDelSql(sql).filter((r) => !hay.has(r));
}

export function leerSql(raizMarca) {
  return readFileSync(join(raizMarca, 'referencias_marca.sql'), 'utf8');
}
