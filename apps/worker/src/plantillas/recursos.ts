// Archivos del libro de marca que usan las plantillas (E1b). Se leen con la misma ruta que tienen
// en el bucket de la marca (marca/..., D94): del bucket en el worker, o de markana_marca/ en local.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Las versiones del logo que usan las plantillas, según el fondo (tokens.json, «logo.color»). */
export const LOGOS = {
  /** Negro sobre claro y sobre verde. */
  negro: 'marca/logos/logo_horizontal_negro.png',
  /** Blanco sobre oscuro. */
  blanco: 'marca/logos/logo_horizontal_blanco.png',
  /** Sobre fotos: el círculo verde con su borde negro. */
  circulo: 'marca/logos/logo_circulo_verde_principal.png',
} as const;

export const PATRON_VERDE = 'marca/patrones/patron_iconos_verde.png';

/** Fotos del libro que se usan cuando la pieza no trae la suya. */
export const FOTOS_POR_DEFECTO = {
  carrito: 'marca/referencias/carrito_frente.png',
  vaso: 'marca/referencias/vaso_papel_8-12oz.png',
} as const;

export type LeerArchivo = (ruta: string) => Promise<Buffer>;

/** Lee marca/<carpeta>/<archivo> desde una carpeta local con logos/, referencias/ y patrones/. */
export function desdeCarpeta(carpeta: string): LeerArchivo {
  return (ruta) => {
    if (!ruta.startsWith('marca/') || ruta.includes('..')) throw new Error(`Ruta de marca inválida: ${ruta}`);
    return readFile(join(carpeta, ruta.slice('marca/'.length)));
  };
}

/** Guarda lo ya leído: cada plantilla pide el logo, y no hace falta bajarlo cada vez. */
export function conMemoria(leer: LeerArchivo): LeerArchivo {
  const leidos = new Map<string, Promise<Buffer>>();
  return (ruta) => {
    let p = leidos.get(ruta);
    if (!p) {
      p = leer(ruta);
      p.catch(() => leidos.delete(ruta));
      leidos.set(ruta, p);
    }
    return p;
  };
}
