// D172: «Grabar mi voz». El dueño graba en el navegador (o sube) cada línea del guion de un video;
// el audio va al bucket de la marca y una fila por línea a grabaciones_voz. «Montar con mi voz»
// lanza la tarea montaje del worker con PARTE=mi_voz. «Grabo yo las voces» (marca.voces_propias)
// hace que el plan no genere voces con IA.
//   PUT    /api/{marca}/piezas/{id}/voz/{linea}   cuerpo: el audio, con su Content-Type
//   DELETE /api/{marca}/piezas/{id}/voz/{linea}
//   GET    /api/{marca}/voces/propias · PATCH { activo }

import { randomUUID } from "node:crypto";
import type pg from "pg";
import { almacenDe, type AlmacenPanel } from "./archivos";
import { ErrorApi } from "./errores";
import { urlFirmada } from "./firmas";
import type { Marca } from "./marcas";

export const MAX_BYTES_GRABACION = 10 * 1024 * 1024;
export const MIN_BYTES_GRABACION = 1024;
export const MAX_LINEAS = 50;

/** Formatos que graban los navegadores (webm en Chrome, mp4 en Safari) y los que se suben a mano. */
export const TIPOS_GRABACION: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El tipo del audio sin sus parámetros («audio/webm;codecs=opus» → audio/webm), o null si no sirve. */
export function tipoDeGrabacion(contentType: string | null): { mime: string; extension: string } | null {
  const mime = (contentType ?? "").split(";")[0].trim().toLowerCase();
  const extension = TIPOS_GRABACION[mime];
  return extension ? { mime, extension } : null;
}

/** La posición de la línea en el guion (desde 0). */
export function lineaValida(linea: string): number {
  const n = Number(linea);
  if (!/^\d+$/.test(linea) || !Number.isInteger(n) || n >= MAX_LINEAS) throw new ErrorApi(400, "LINEA_INVALIDA", "Esa línea del guion no existe.");
  return n;
}

/** Valida el audio antes de guardarlo. */
export function validarAudio(bytes: Buffer, contentType: string | null): { mime: string; extension: string } {
  const tipo = tipoDeGrabacion(contentType);
  if (!tipo) throw new ErrorApi(400, "AUDIO_INVALIDO", "Ese archivo no es un audio que podamos usar: sube MP3, M4A, WAV, OGG o WEBM.");
  if (bytes.length < MIN_BYTES_GRABACION) throw new ErrorApi(400, "AUDIO_VACIO", "La grabación salió vacía. Vuelve a grabarla.");
  if (bytes.length > MAX_BYTES_GRABACION) throw new ErrorApi(400, "AUDIO_GRANDE", "El audio pesa más de 10 MB. Graba solo la línea.");
  return tipo;
}

const json = (v: unknown): Record<string, any> => {
  if (!v) return {};
  try {
    const o = typeof v === "string" ? JSON.parse(v) : v;
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch {
    return {};
  }
};
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Las líneas de voz del guion, igual que las arma el worker (lineasDeVoz). */
export function lineasDeGuionVideo(guionVideo: unknown): { voz: string; texto: string }[] {
  const g = json(guionVideo);
  const audio = json(g.audio);
  const guion = json(g.guion);
  if (audio.modo === "solo_musica") return [];
  const origen = Array.isArray(audio.lineas) && audio.lineas.length ? audio.lineas : Array.isArray(guion.locucion) ? guion.locucion : [];
  return origen.map((l: any) => ({ voz: texto(l?.voz), texto: texto(l?.texto) })).filter((l: { texto: string }) => l.texto);
}

export interface GrabacionLinea {
  linea: number;
  url: string;
  creada_en: string;
}

async function piezaEditable(db: pg.Pool, id: string): Promise<{ voz: string; texto: string }[]> {
  if (!UUID.test(id)) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
  const { rows } = await db.query(`select estado, guion_video from piezas where id = $1`, [id]);
  if (!rows[0]) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
  if (rows[0].estado !== "borrador") throw new ErrorApi(409, "PIEZA_NO_EDITABLE", "Solo se graba la voz de una pieza en borrador.");
  return lineasDeGuionVideo(rows[0].guion_video);
}

export async function grabacionesDePieza(db: pg.Pool, marca: Marca, id: string, ahora = Date.now()): Promise<GrabacionLinea[]> {
  const { rows } = await db.query(`select linea, archivo, creada_en from grabaciones_voz where pieza_id = $1 order by linea`, [id]);
  return rows.map((r) => ({ linea: r.linea, url: urlFirmada(marca, r.archivo, ahora), creada_en: new Date(r.creada_en).toISOString() }));
}

export async function guardarGrabacion(
  db: pg.Pool,
  marca: Marca,
  id: string,
  lineaTexto: string,
  bytes: Buffer,
  contentType: string | null,
  almacen: AlmacenPanel = almacenDe(marca),
  ahora = Date.now(),
): Promise<GrabacionLinea> {
  const linea = lineaValida(lineaTexto);
  const tipo = validarAudio(bytes, contentType);
  const lineas = await piezaEditable(db, id);
  if (!lineas.length) throw new ErrorApi(409, "SIN_LOCUCION", "El guion de este video no tiene voces que grabar.");
  if (linea >= lineas.length) throw new ErrorApi(400, "LINEA_INVALIDA", "Esa línea del guion no existe.");

  const archivo = `grabaciones/${id}/${linea}-${randomUUID()}.${tipo.extension}`;
  await almacen.escribir(archivo, bytes, tipo.mime);
  const { rows: antes } = await db.query(`select archivo from grabaciones_voz where pieza_id = $1 and linea = $2`, [id, linea]);
  const { rows } = await db.query(
    `insert into grabaciones_voz (pieza_id, linea, texto, archivo, tipo, bytes) values ($1, $2, $3, $4, $5, $6)
     on conflict (pieza_id, linea) do update set texto = excluded.texto, archivo = excluded.archivo, tipo = excluded.tipo,
                                                 bytes = excluded.bytes, creada_en = now()
     returning creada_en`,
    [id, linea, lineas[linea].texto, archivo, tipo.mime, bytes.length],
  );
  // La grabación anterior de esa línea ya no se usa.
  if (antes[0]) await almacen.borrar(antes[0].archivo).catch((e) => console.error("No pude borrar la grabación anterior:", (e as Error).message));
  return { linea, url: urlFirmada(marca, archivo, ahora), creada_en: new Date(rows[0].creada_en).toISOString() };
}

export async function borrarGrabacion(
  db: pg.Pool,
  marca: Marca,
  id: string,
  lineaTexto: string,
  almacen: AlmacenPanel = almacenDe(marca),
): Promise<{ linea: number }> {
  const linea = lineaValida(lineaTexto);
  await piezaEditable(db, id);
  const { rows } = await db.query(`delete from grabaciones_voz where pieza_id = $1 and linea = $2 returning archivo`, [id, linea]);
  if (!rows[0]) throw new ErrorApi(404, "GRABACION_NO_EXISTE", "Esa línea todavía no tiene grabación.");
  await almacen.borrar(rows[0].archivo).catch((e) => console.error("No pude borrar la grabación:", (e as Error).message));
  return { linea };
}

/** ¿El dueño graba las voces? */
export async function leerVocesPropias(db: pg.Pool): Promise<boolean> {
  const { rows } = await db.query(`select voces_propias from marca limit 1`);
  return rows[0]?.voces_propias === true;
}

export async function cambiarVocesPropias(db: pg.Pool, cuerpo: Record<string, unknown>): Promise<{ activo: boolean }> {
  if (typeof cuerpo.activo !== "boolean") throw new ErrorApi(400, "DATOS_INVALIDOS", "Falta activo (true o false).");
  await db.query(`update marca set voces_propias = $1`, [cuerpo.activo]);
  return { activo: cuerpo.activo };
}
