// Archivos de la Biblioteca: qué ruta tiene cada elemento y su miniatura de 400 px.
// Las fotos subidas guardan la suya (HU-20); el libro de marca y lo generado no la tienen, así que
// se hace al vuelo en WEBP, que conserva la transparencia de los logos (D121).

import type pg from "pg";
import sharp from "sharp";
import { almacenDe, esVideo, type AlmacenPanel } from "./archivos";
import { ErrorApi } from "./errores";
import type { Marca } from "./marcas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ANCHO = 400;

export async function rutasDe(db: pg.Pool, id: string): Promise<{ archivo: string; miniatura: string | null }> {
  if (!UUID.test(id)) throw new ErrorApi(404, "NO_EXISTE", "Ese elemento no está en la Biblioteca.");
  const { rows } = await db.query<{ archivo: string; miniatura: string | null }>(
    `select archivo, miniatura from referencias_marca where id = $1
     union all
     select archivo, null from medios_generados where id = $1 and estado = 'ok' and archivo is not null`,
    [id],
  );
  if (!rows[0]) throw new ErrorApi(404, "NO_EXISTE", "Ese elemento no está en la Biblioteca.");
  return rows[0];
}

export async function miniaturaDe(
  marca: Marca,
  archivo: string,
  miniatura: string | null,
  almacen: AlmacenPanel = almacenDe(marca),
): Promise<{ bytes: Buffer; tipo: string }> {
  if (miniatura) return { bytes: await almacen.leer(miniatura), tipo: "image/jpeg" };
  if (esVideo(archivo)) throw new ErrorApi(404, "SIN_MINIATURA", "Los videos se muestran con su reproductor.");
  const original = await almacen.leer(archivo);
  try {
    const bytes = await sharp(original).rotate().resize({ width: ANCHO, height: ANCHO, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    return { bytes, tipo: "image/webp" };
  } catch {
    throw new ErrorApi(422, "IMAGEN_ILEGIBLE", "No pude abrir esta imagen.");
  }
}
