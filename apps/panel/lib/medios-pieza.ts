// HU-23: ver y escuchar los medios de una pieza antes de aprobarla. GET /api/{marca}/piezas/{id}/medios
// da URLs firmadas de 15 minutos de la imagen (o del carrusel) o del video montado, con sus
// subtítulos WebVTT y los datos del montaje, más el guion con la voz de cada línea. También: el
// interruptor de la Etiqueta de IA (bloqueado salvo con la foto tal cual) y los botones Otra voz,
// Otra música y Volver a montar, que lanzan la tarea montaje del worker (D135).

import type pg from "pg";
import { esVideo } from "./archivos";
import { lanzarDesdeEntorno, type Lanzar } from "./ejecuciones";
import { ErrorApi } from "./errores";
import { grabacionesDePieza, lineasDeGuionVideo } from "./grabaciones";
import { urlFirmada } from "./firmas";
import type { Marca } from "./marcas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Un montaje «renderizando» por más de esto se da por caído. */
const MINUTOS_MONTAJE_CAIDO = 10;

/** D172: «mi_voz» monta el video con las grabaciones del dueño. */
export const PARTES = ["voz", "musica", "montaje", "mi_voz"] as const;
export type Parte = (typeof PARTES)[number];

export interface LineaGuion {
  voz: string;
  /** Quién es la voz (catálogo de Ajustes › Voces). */
  descripcion: string | null;
  texto: string;
  estilo: string | null;
}

export interface MediosPieza {
  tipo: "imagen" | "carrusel" | "video" | null;
  imagenes: { url: string }[];
  video: {
    url: string;
    subtitulos: string | null;
    duracion_s: number | null;
    lufs: number | null;
    alerta: string | null;
    origen: string;
    creado_en: string;
  } | null;
  /** El último montaje que se está haciendo o que falló (para avisar en el reproductor). */
  montaje_en_curso: boolean;
  error_montaje: string | null;
  guion: { lineas: LineaGuion[]; musica: string | null; duracion_s: number | null };
  etiqueta_ia: boolean;
  /** HU-23: con imagen o video generados, la etiqueta queda encendida y no se puede apagar. */
  etiqueta_bloqueada: boolean;
  acciones: { otra_voz: boolean; otra_musica: boolean; volver_a_montar: boolean; mi_voz: boolean };
  /** D172: cada línea del guion con su grabación del dueño (null si es imagen o no hay locución). */
  grabar_voz: { editable: boolean; completas: boolean; lineas: LineaParaGrabar[] } | null;
  expira_en: string;
}

export interface LineaParaGrabar {
  linea: number;
  voz: string;
  texto: string;
  grabacion: { url: string; creada_en: string } | null;
}

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
function json(v: unknown): Record<string, any> {
  if (!v) return {};
  try {
    const o = typeof v === "string" ? JSON.parse(v) : v;
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch {
    return {};
  }
}

function idValido(id: string) {
  if (!UUID.test(id)) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
}

/** Líneas del guion como las usa el worker: las del Productor de audio o la locución del guion. */
function lineasDelGuion(audio: Record<string, any>, guion: Record<string, any>) {
  if (audio.modo === "solo_musica") return [];
  const origen = Array.isArray(audio.lineas) && audio.lineas.length ? audio.lineas : Array.isArray(guion.locucion) ? guion.locucion : [];
  return origen
    .map((l: any) => ({ voz: texto(l?.voz), texto: texto(l?.texto), estilo: texto(l?.estilo) || texto(l?.intencion) || null }))
    .filter((l: { texto: string }) => l.texto);
}

export async function mediosDePieza(db: pg.Pool, marca: Marca, id: string, ahora = Date.now()): Promise<MediosPieza> {
  idValido(id);
  const { rows } = await db.query(
    `select estado, archivo, modo_fuente, etiqueta_ia, guion_video, medios_de from piezas where id = $1`,
    [id],
  );
  const p = rows[0];
  if (!p) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
  // D143: una alternativa que copió los medios de otra versión los lee de esa pieza; sus montajes
  // propios (si la volvieron a montar) van primero por fecha.
  const fuente: string = p.medios_de ?? id;
  const [imagenes, montajes, voces, grabadas] = await Promise.all([
    db.query(`select archivo from medios_generados where pieza_id = $1 and tipo = 'imagen' and estado = 'ok' and archivo is not null order by creado_en, id`, [fuente]),
    db.query(
      `select estado, archivo_final, subtitulos, duracion_s::float8 as duracion_s, lufs::float8 as lufs, alerta, error, origen, edl, creado_en
         from montajes where pieza_id = any($1::uuid[]) order by creado_en desc limit 5`,
      [[id, fuente]],
    ),
    db.query(`select clave, descripcion from voces`),
    grabacionesDePieza(db, marca, id, ahora),
  ]);
  const firmar = (ruta: string) => urlFirmada(marca, ruta, ahora);
  const listo = montajes.rows.find((m) => m.estado === "ok" && m.archivo_final);
  const ultimo = montajes.rows[0];
  const caido = (m: { creado_en: Date }) => ahora - new Date(m.creado_en).getTime() > MINUTOS_MONTAJE_CAIDO * 60_000;

  let tipo: MediosPieza["tipo"] = null;
  let video: MediosPieza["video"] = null;
  let fotos: { url: string }[] = [];
  if (listo) {
    tipo = "video";
    video = {
      url: firmar(listo.archivo_final),
      subtitulos: listo.subtitulos ? firmar(listo.subtitulos) : null,
      duracion_s: listo.duracion_s,
      lufs: listo.lufs,
      alerta: listo.alerta,
      origen: listo.origen,
      creado_en: new Date(listo.creado_en).toISOString(),
    };
  } else if (p.archivo && esVideo(p.archivo)) {
    // Un video de antes de E3 (sin montaje): se ve sin subtítulos.
    tipo = "video";
    video = { url: firmar(p.archivo), subtitulos: null, duracion_s: null, lufs: null, alerta: null, origen: "plan", creado_en: new Date(ahora).toISOString() };
  } else if (imagenes.rows.length) {
    fotos = imagenes.rows.map((r) => ({ url: firmar(r.archivo) }));
    tipo = fotos.length > 1 ? "carrusel" : "imagen";
  } else if (p.archivo) {
    // La foto tal cual o una plantilla: el archivo de la pieza.
    fotos = [{ url: firmar(p.archivo) }];
    tipo = "imagen";
  }

  // Guion: las voces que sonaron en el último montaje; si no hay, las que pide el guion.
  const g = json(p.guion_video);
  const descripcion = new Map<string, string>(voces.rows.map((v) => [v.clave, v.descripcion]));
  const delGuion = lineasDelGuion(json(g.audio), json(g.guion));
  const usadas = listo ? (listo.edl?.pistas_audio ?? []).filter((a: any) => a.tipo === "voz" && a.texto) : [];
  const lineas: LineaGuion[] = (usadas.length
    ? usadas.map((a: any, i: number) => ({ voz: a.voz ?? delGuion[i]?.voz ?? "", texto: a.texto, estilo: delGuion[i]?.estilo ?? null }))
    : delGuion
  ).map((l: { voz: string; texto: string; estilo: string | null }) => ({ ...l, descripcion: descripcion.get(l.voz) ?? null }));
  const audio = json(g.audio);
  const musica = texto(json(audio.musica).prompt) || texto(audio.musica) || texto(json(g.guion).musica) || null;
  const duracionGuion = Number(json(g.guion).duracion_s);

  // D172: las líneas del guion (las mismas que usa el worker) con la grabación del dueño, si la hay.
  const porLinea = new Map(grabadas.map((g) => [g.linea, { url: g.url, creada_en: g.creada_en }]));
  const paraGrabar: LineaParaGrabar[] =
    tipo === "video" ? delGuion.map((l: { voz: string; texto: string }, i: number) => ({ linea: i, voz: l.voz, texto: l.texto, grabacion: porLinea.get(i) ?? null })) : [];
  const completas = paraGrabar.length > 0 && paraGrabar.every((l) => l.grabacion);

  const enCurso = !!ultimo && ultimo.estado === "renderizando" && !caido(ultimo);
  const editable = p.estado === "borrador" && !!montajes.rows.length && !enCurso;
  return {
    tipo,
    imagenes: fotos,
    video,
    montaje_en_curso: enCurso,
    error_montaje: ultimo && ultimo.estado === "error" ? ultimo.error : null,
    guion: { lineas, musica, duracion_s: video?.duracion_s ?? (Number.isFinite(duracionGuion) && duracionGuion > 0 ? duracionGuion : null) },
    etiqueta_ia: p.etiqueta_ia,
    etiqueta_bloqueada: p.modo_fuente !== "foto_tal_cual",
    acciones: { otra_voz: editable && lineas.length > 0, otra_musica: editable && !!musica, volver_a_montar: editable, mi_voz: editable && completas },
    grabar_voz: paraGrabar.length ? { editable: p.estado === "borrador", completas, lineas: paraGrabar } : null,
    expira_en: new Date(ahora + 15 * 60_000).toISOString(),
  };
}

/** HU-23: la etiqueta de IA solo se cambia en una pieza con la foto tal cual. */
export async function cambiarEtiqueta(db: pg.Pool, id: string, cuerpo: Record<string, unknown>): Promise<{ etiqueta_ia: boolean }> {
  idValido(id);
  if (typeof cuerpo.activa !== "boolean") throw new ErrorApi(400, "DATOS_INVALIDOS", "Falta activa (true o false).");
  const { rows } = await db.query(`select modo_fuente, estado from piezas where id = $1`, [id]);
  if (!rows[0]) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
  if (rows[0].modo_fuente !== "foto_tal_cual") {
    throw new ErrorApi(409, "ETIQUETA_BLOQUEADA", "Esta pieza lleva imagen o video hechos con IA: la etiqueta no se puede apagar.");
  }
  if (!["borrador", "aprobada"].includes(rows[0].estado)) {
    throw new ErrorApi(409, "PIEZA_NO_EDITABLE", "La pieza ya se publicó o se descartó.");
  }
  await db.query(`update piezas set etiqueta_ia = $2 where id = $1`, [id, cuerpo.activa]);
  return { etiqueta_ia: cuerpo.activa };
}

/** Otra voz, Otra música o Volver a montar: lanza la tarea montaje del worker. */
export async function pedirMontaje(
  db: pg.Pool,
  marca: Marca,
  id: string,
  cuerpo: Record<string, unknown>,
  lanzar: Lanzar = lanzarDesdeEntorno,
  ahora = Date.now(),
): Promise<{ parte: Parte; pedido_en: string }> {
  idValido(id);
  const parte = cuerpo.parte as Parte;
  if (!PARTES.includes(parte)) throw new ErrorApi(400, "DATOS_INVALIDOS", "La parte debe ser voz, musica, montaje o mi_voz.");
  const { rows } = await db.query(`select estado, medios_de from piezas where id = $1`, [id]);
  if (!rows[0]) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
  if (rows[0].estado !== "borrador") throw new ErrorApi(409, "PIEZA_NO_EDITABLE", "Solo se rehace el video de una pieza en borrador.");
  const { rows: m } = await db.query(
    `select estado, creado_en from montajes where pieza_id = any($1::uuid[]) order by creado_en desc limit 1`,
    [[id, rows[0].medios_de ?? id]],
  );
  if (!m[0]) throw new ErrorApi(409, "SIN_MONTAJE", "Esta pieza todavía no tiene un video montado.");
  if (parte === "mi_voz") {
    // D172: hace falta una grabación por cada línea del guion.
    const { rows: g } = await db.query(`select guion_video from piezas where id = $1`, [id]);
    const lineas = lineasDeGuionVideo(g[0]?.guion_video);
    const { rows: hechas } = await db.query(`select linea from grabaciones_voz where pieza_id = $1`, [id]);
    const faltan = lineas.map((_, i) => i).filter((i) => !hechas.some((h) => h.linea === i));
    if (!lineas.length) throw new ErrorApi(409, "SIN_LOCUCION", "El guion de este video no tiene voces que grabar.");
    if (faltan.length) {
      throw new ErrorApi(409, "FALTAN_GRABACIONES", `Falta grabar ${faltan.length === 1 ? "la línea" : "las líneas"} ${faltan.map((i) => i + 1).join(", ")}.`);
    }
  }
  if (m[0].estado === "renderizando" && ahora - new Date(m[0].creado_en).getTime() <= MINUTOS_MONTAJE_CAIDO * 60_000) {
    throw new ErrorApi(409, "MONTAJE_EN_CURSO", "El video ya se está montando. Espera a que termine.");
  }
  try {
    await lanzar(marca, "montaje", { PIEZA_ID: id, PARTE: parte });
  } catch (e) {
    if (e instanceof ErrorApi) throw e;
    console.error("No pude lanzar montaje:", (e as Error).message);
    throw new ErrorApi(500, "LANZAMIENTO_FALLIDO", "No pude pedir el video. Revisa que el worker esté corriendo.");
  }
  return { parte, pedido_en: new Date(ahora).toISOString() };
}
