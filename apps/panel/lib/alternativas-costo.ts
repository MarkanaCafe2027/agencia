// HU-12: qué se puede cambiar según la combinación y el costo estimado de pedir alternativas.
// Sin dependencias de servidor: lo usan la API y el formulario del navegador (D143).

export const CAMBIABLES = ["texto", "imagen", "video", "audio", "formato", "red", "horario"] as const;
export type Cambiable = (typeof CAMBIABLES)[number];
export const MAX_RONDAS = 3;
export const NOMBRE_CAMBIABLE: Record<Cambiable, string> = {
  texto: "Texto",
  imagen: "Imagen",
  video: "Video",
  audio: "Audio",
  formato: "Formato",
  red: "Red",
  horario: "Horario",
};
const VIDEO = ["texto_video", "solo_video"];
const IMAGEN = ["texto_imagen", "texto_carrusel"];

/** Solo lo que aplica a la combinación: imagen si lleva imagen, video y audio si lleva video. */
export function cambiablesDe(combinacion: string | null, modoFuente: string | null): Cambiable[] {
  const c = combinacion ?? "";
  const talCual = modoFuente === "foto_tal_cual";
  return CAMBIABLES.filter((x) => {
    if (x === "imagen") return IMAGEN.includes(c) && !talCual;
    if (x === "video" || x === "audio") return VIDEO.includes(c) && !talCual;
    return true;
  });
}

/** Lo que hace falta para estimar: la pieza y los precios vigentes (US$). */
export interface DatosCosto {
  combinacion: string | null;
  cambiables: Cambiable[];
  imagenes: number;
  segundos_video: number;
  caracteres_voz: number;
  precios: { llamada: number; imagen: number; video_segundo: number; voz_caracter: number; musica_pista: number };
  /** Cuántos especialistas corre cada cosa marcada (como el worker). */
  especialistas: Record<Cambiable, number>;
}

export interface Estimado {
  usd: number;
  imagenes: number;
  videos: number;
  audios: number;
}

/** Lo marcado que aplica; nada marcado es todo lo que aplica. */
export function efectivos(cambiar: readonly string[], cambiables: readonly Cambiable[]): Cambiable[] {
  const marcados = cambiables.filter((c) => cambiar.includes(c));
  return marcados.length && !cambiar.includes("todo") ? marcados : [...cambiables];
}

/** Suma aproximada de modelos y medios para `n` alternativas (HU-12: «≈ US$0.40, incluye 2 videos»). */
export function estimarCosto(d: DatosCosto, cambiar: readonly string[], n: number): Estimado {
  const m = efectivos(cambiar, d.cambiables);
  const llamadas = 2 + m.reduce((s, c) => s + d.especialistas[c], 0) * n;
  let usd = llamadas * d.precios.llamada;
  let imagenes = 0;
  let videos = 0;
  let audios = 0;
  const audio = d.caracteres_voz * d.precios.voz_caracter + d.precios.musica_pista;
  if (IMAGEN.includes(d.combinacion ?? "") && m.includes("imagen")) {
    imagenes = d.imagenes * n;
    usd += imagenes * d.precios.imagen;
  } else if (VIDEO.includes(d.combinacion ?? "") && m.includes("video")) {
    videos = n;
    usd += n * (d.segundos_video * d.precios.video_segundo + audio);
  } else if (VIDEO.includes(d.combinacion ?? "") && m.includes("audio")) {
    audios = n;
    usd += n * audio;
  }
  return { usd: Math.round(usd * 100) / 100, imagenes, videos, audios };
}

/** «≈ US$0.40, incluye 2 videos». */
export function textoCosto(e: Estimado): string {
  const partes: string[] = [];
  if (e.imagenes) partes.push(`${e.imagenes} ${e.imagenes === 1 ? "imagen" : "imágenes"}`);
  if (e.videos) partes.push(`${e.videos} ${e.videos === 1 ? "video" : "videos"}`);
  if (e.audios) partes.push(`${e.audios} ${e.audios === 1 ? "audio nuevo" : "audios nuevos"}`);
  const base = `≈ US$${e.usd.toFixed(2)}`;
  return partes.length ? `${base}, incluye ${partes.join(" y ")}` : `${base}, solo modelos`;
}
