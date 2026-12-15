// HU-20 y HU-21: subir una foto a la Biblioteca.
//   1. POST /api/{marca}/biblioteca/subidas { nombre, tipo, tamano } → { subida_id, url, expira }.
//   2. El navegador sube el archivo con PUT a esa url.
//   3. POST /api/{marca}/biblioteca/subidas/{id}/confirmar { modo, nota, ... }: convierte la foto
//      a JPG, crea la miniatura de 400 px y guarda la fila en referencias_marca (origen 'subida').
//      Con modo 'foto_tal_cual' además lanza la tarea pieza_foto del worker.
// En local, la «URL firmada» es una ruta del panel con una firma HMAC por marca que vence a los
// 10 minutos y solo acepta PUT (D119). En la nube será una URL firmada V4 de GCS (Paso 13).

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { COLOR } from "@agencia/estilo";
import type pg from "pg";
import sharp, { type Sharp } from "sharp";
import { almacenDe, type AlmacenPanel } from "./archivos";
import { lanzarDesdeEntorno, type Lanzar } from "./ejecuciones";
import { ErrorApi } from "./errores";
import type { Marca } from "./marcas";
import { LADO_CORTO_MIN, MAX_BYTES, MAX_NOTA, MENSAJE_TAMANO, MENSAJE_TIPO, TIPOS_SUBIDA, tipoDeSubida } from "./subidas-reglas";

export { LADO_CORTO_MIN, MAX_BYTES, MAX_NOTA, MENSAJE_TAMANO, MENSAJE_TIPO, TIPOS_SUBIDA, tipoDeSubida };
const LADO_LARGO_MAX = 4096;
const ANCHO_MINIATURA = 400;
const MINUTOS_URL = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Redes que publican una imagen (las mismas que FORMATO_FOTO del worker). */
export const REDES_FOTO = ["instagram", "facebook", "linkedin", "google_business", "whatsapp"] as const;

export const rutaPendiente = (id: string) => `subidas/pendientes/${id}`;

// ── Firma ──

/** Clave de firma de la marca: sale de su propia clave de base, así no se cruzan (D119). */
function claveFirma(marca: Marca): Buffer {
  const secreto = process.env[`DB_PASS_PANEL_${marca.toUpperCase()}`];
  if (!secreto) throw new ErrorApi(500, "SIN_CLAVE", `Falta DB_PASS_PANEL_${marca.toUpperCase()}.`);
  return createHmac("sha256", secreto).update("subidas-biblioteca").digest();
}

function firmar(marca: Marca, id: string, tipo: string, tamano: number, expira: number): string {
  return createHmac("sha256", claveFirma(marca)).update(`${marca}|${id}|${tipo}|${tamano}|${expira}`).digest("hex");
}

export function crearSubida(marca: Marca, cuerpo: Record<string, unknown>, ahora = Date.now()) {
  const nombre = typeof cuerpo.nombre === "string" ? cuerpo.nombre.trim() : "";
  if (!nombre || nombre.length > 200) throw new ErrorApi(400, "DATOS_INVALIDOS", "Falta el nombre del archivo.");
  const tipo = tipoDeSubida(nombre, typeof cuerpo.tipo === "string" ? cuerpo.tipo : "");
  if (!tipo) throw new ErrorApi(400, "TIPO_NO_PERMITIDO", MENSAJE_TIPO);
  const tamano = cuerpo.tamano;
  if (typeof tamano !== "number" || !Number.isInteger(tamano) || tamano <= 0) {
    throw new ErrorApi(400, "DATOS_INVALIDOS", "Falta el tamaño del archivo.");
  }
  if (tamano > MAX_BYTES) throw new ErrorApi(400, "ARCHIVO_GRANDE", MENSAJE_TAMANO);
  const id = randomUUID();
  const expira = ahora + MINUTOS_URL * 60_000;
  const q = new URLSearchParams({ tipo, tamano: String(tamano), expira: String(expira), firma: firmar(marca, id, tipo, tamano, expira) });
  return { subida_id: id, url: `/api/${marca}/biblioteca/subidas/${id}/archivo?${q}`, expira: new Date(expira).toISOString() };
}

/** PUT de la URL firmada: comprueba la firma, el vencimiento, el tipo y el tamaño, y guarda el pendiente. */
export async function recibirArchivo(
  marca: Marca,
  id: string,
  url: URL,
  tipoCabecera: string | null,
  cuerpo: ReadableStream<Uint8Array> | null,
  opciones: { almacen?: AlmacenPanel; ahora?: number } = {},
): Promise<{ ok: true }> {
  const p = url.searchParams;
  const tipo = p.get("tipo") ?? "";
  const tamano = Number(p.get("tamano"));
  const expira = Number(p.get("expira"));
  const firma = p.get("firma") ?? "";
  if (!UUID.test(id) || !Number.isInteger(tamano) || !Number.isInteger(expira)) {
    throw new ErrorApi(403, "FIRMA_INVALIDA", "La URL de subida no es válida.");
  }
  const esperada = Buffer.from(firmar(marca, id, tipo, tamano, expira), "hex");
  const recibida = Buffer.from(/^[0-9a-f]{64}$/.test(firma) ? firma : "", "hex");
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) {
    throw new ErrorApi(403, "FIRMA_INVALIDA", "La URL de subida no es válida.");
  }
  if ((opciones.ahora ?? Date.now()) > expira) {
    throw new ErrorApi(403, "URL_VENCIDA", "La URL de subida venció. Vuelve a elegir la foto.");
  }
  const cabecera = (tipoCabecera ?? "").split(";")[0].trim().toLowerCase();
  if (cabecera && tipoDeSubida("", cabecera) !== tipo) {
    throw new ErrorApi(400, "TIPO_NO_PERMITIDO", MENSAJE_TIPO);
  }
  if (!cuerpo) throw new ErrorApi(400, "DATOS_INVALIDOS", "La subida llegó vacía.");

  // Lee hasta el tamaño declarado: un byte más y se corta.
  const trozos: Uint8Array[] = [];
  let total = 0;
  const lector = cuerpo.getReader();
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.length;
    if (total > tamano) {
      await lector.cancel().catch(() => {});
      throw new ErrorApi(413, "ARCHIVO_GRANDE", MENSAJE_TAMANO);
    }
    trozos.push(value);
  }
  if (!total) throw new ErrorApi(400, "DATOS_INVALIDOS", "La subida llegó vacía.");
  await (opciones.almacen ?? almacenDe(marca)).escribir(rutaPendiente(id), Buffer.concat(trozos), tipo);
  return { ok: true };
}

// ── Conversión ──

/** Formato real por los primeros bytes (no por el nombre). */
export function formatoDe(b: Buffer): "jpeg" | "png" | "webp" | "heic" | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "webp";
  if (b.toString("latin1", 4, 8) === "ftyp") {
    const marcas = ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"];
    const fin = Math.min(b.readUInt32BE(0), b.length, 64);
    for (let i = 8; i + 4 <= fin; i += 4) if (marcas.includes(b.toString("latin1", i, i + 4))) return "heic";
  }
  return null;
}

/**
 * Cualquier foto aceptada → JPG sin metadatos (se van la ubicación GPS y los datos de la cámara),
 * girada según la cámara, sin transparencia y con el lado largo hasta 4096 px. Más su miniatura.
 * sharp no trae el decodificador de HEIC: lo abre heic-decode (D120).
 */
export async function convertirFoto(bytes: Buffer): Promise<{ jpg: Buffer; miniatura: Buffer; ancho: number; alto: number }> {
  const formato = formatoDe(bytes);
  if (!formato) throw new ErrorApi(400, "TIPO_NO_PERMITIDO", MENSAJE_TIPO);
  let entrada: Sharp;
  try {
    if (formato === "heic") {
      const { default: decodificar } = await import("heic-decode");
      const { width, height, data } = await decodificar({ buffer: bytes });
      entrada = sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels: 4 } });
    } else {
      entrada = sharp(bytes, { failOn: "error" });
    }
    const { data: jpg, info } = await entrada
      .rotate()
      .resize({ width: LADO_LARGO_MAX, height: LADO_LARGO_MAX, fit: "inside", withoutEnlargement: true })
      .flatten({ background: COLOR.blanco })
      .jpeg({ quality: 88 })
      .toBuffer({ resolveWithObject: true });
    const miniatura = await sharp(jpg).resize({ width: ANCHO_MINIATURA, height: ANCHO_MINIATURA, fit: "inside" }).jpeg({ quality: 80 }).toBuffer();
    return { jpg, miniatura, ancho: info.width, alto: info.height };
  } catch (e) {
    if (e instanceof ErrorApi) throw e;
    throw new ErrorApi(400, "FOTO_ILEGIBLE", "No pude abrir la foto. Puede estar dañada; prueba con otra.");
  }
}

// ── Confirmar y usar tal cual ──

export interface PedidoTalCual {
  programada_para: string;
  red: string | null;
}

/** Valida «¿Para cuándo?» y «¿En qué red?» del formulario de HU-21. */
export async function validarTalCual(db: pg.Pool, cuerpo: Record<string, unknown>, ahora = Date.now()): Promise<PedidoTalCual> {
  const fecha = typeof cuerpo.programada_para === "string" ? new Date(cuerpo.programada_para) : null;
  if (!fecha || Number.isNaN(fecha.getTime())) throw new ErrorApi(400, "DATOS_INVALIDOS", "Elige para cuándo es la publicación.");
  if (fecha.getTime() <= ahora) throw new ErrorApi(400, "FECHA_PASADA", "Esa fecha y hora ya pasaron. Elige una futura.");
  const red = cuerpo.red === null || cuerpo.red === undefined || cuerpo.red === "" ? null : cuerpo.red;
  const disponibles = await redesParaFoto(db);
  if (!disponibles.length) throw new ErrorApi(409, "SIN_CUENTAS", "No hay una cuenta activa que publique imágenes. Actívala en Ajustes.");
  if (red !== null && (typeof red !== "string" || !disponibles.includes(red))) {
    throw new ErrorApi(400, "RED_INVALIDA", "Esa red no tiene una cuenta activa que publique imágenes.");
  }
  return { programada_para: fecha.toISOString(), red };
}

/** Redes con una cuenta activa que publica imágenes, para «¿En qué red?». */
export async function redesParaFoto(db: pg.Pool): Promise<string[]> {
  const { rows } = await db.query<{ red: string }>(
    `select distinct red from cuentas_sociales where activa and red = any($1) order by red`,
    [REDES_FOTO],
  );
  return rows.map((r) => r.red);
}

export async function lanzarPiezaFoto(marca: Marca, referenciaId: string, pedido: PedidoTalCual, lanzar: Lanzar) {
  try {
    await lanzar(marca, "pieza_foto", { REFERENCIA_ID: referenciaId, PROGRAMADA_PARA: pedido.programada_para, RED: pedido.red ?? "" });
  } catch (e) {
    if (e instanceof ErrorApi) throw e;
    console.error("No pude lanzar pieza_foto:", (e as Error).message);
    throw new ErrorApi(500, "LANZAMIENTO_FALLIDO", "La foto quedó guardada, pero no pude pedir la pieza. Revisa que el worker esté corriendo y usa la foto desde Biblioteca.");
  }
}

export interface ResultadoConfirmar {
  id: string;
  archivo: string;
  miniatura: string;
  ancho: number;
  alto: number;
  aviso: string | null;
  pieza_en_camino: boolean;
}

export async function confirmarSubida(
  db: pg.Pool,
  marca: Marca,
  id: string,
  cuerpo: Record<string, unknown>,
  opciones: { almacen?: AlmacenPanel; lanzar?: Lanzar; ahora?: Date } = {},
): Promise<ResultadoConfirmar> {
  if (!UUID.test(id)) throw new ErrorApi(404, "SUBIDA_NO_EXISTE", "Esa subida no existe.");
  const modo = cuerpo.modo;
  if (modo !== "foto_subida" && modo !== "foto_tal_cual") {
    throw new ErrorApi(400, "DATOS_INVALIDOS", "Elige si la agencia genera a partir de la foto o la usa tal cual.");
  }
  if (cuerpo.nota !== undefined && cuerpo.nota !== null && typeof cuerpo.nota !== "string") {
    throw new ErrorApi(400, "DATOS_INVALIDOS", "La nota debe ser texto.");
  }
  const nota = typeof cuerpo.nota === "string" ? cuerpo.nota.trim() : "";
  if (nota.length > MAX_NOTA) throw new ErrorApi(400, "NOTA_LARGA", `La nota admite hasta ${MAX_NOTA} caracteres.`);
  const ahora = opciones.ahora ?? new Date();
  const talCual = modo === "foto_tal_cual" ? await validarTalCual(db, cuerpo, ahora.getTime()) : null;
  const almacen = opciones.almacen ?? almacenDe(marca);

  let bytes: Buffer;
  try {
    bytes = await almacen.leer(rutaPendiente(id));
  } catch (e) {
    if (e instanceof ErrorApi && e.codigo === "ARCHIVO_NO_EXISTE") {
      throw new ErrorApi(404, "SUBIDA_NO_EXISTE", "No encontré la foto subida. Vuelve a elegirla.");
    }
    throw e;
  }
  const { jpg, miniatura, ancho, alto } = await convertirFoto(bytes);

  const lima = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit" }).formatToParts(ahora);
  const anio = lima.find((p) => p.type === "year")!.value;
  const mes = lima.find((p) => p.type === "month")!.value;
  const archivo = `subidas/${anio}/${mes}/${id}.jpg`;
  const rutaMiniatura = `subidas/${anio}/${mes}/${id}_400.jpg`;
  await almacen.escribir(archivo, jpg, "image/jpeg");
  await almacen.escribir(rutaMiniatura, miniatura, "image/jpeg");

  const nombre = typeof cuerpo.nombre === "string" && cuerpo.nombre.trim() ? cuerpo.nombre.trim().slice(0, 120) : `foto del ${anio}-${mes}`;
  await db.query(
    `insert into referencias_marca (id, nombre, categoria, origen, archivo, miniatura, nota)
     values ($1, $2, 'foto', 'subida', $3, $4, $5)`,
    [id, nombre, archivo, rutaMiniatura, nota || null],
  );
  await almacen.borrar(rutaPendiente(id)).catch((e) => console.error("No pude borrar el pendiente:", (e as Error).message));

  if (talCual) await lanzarPiezaFoto(marca, id, talCual, opciones.lanzar ?? lanzarDesdeEntorno);

  const corto = Math.min(ancho, alto);
  return {
    id,
    archivo,
    miniatura: rutaMiniatura,
    ancho,
    alto,
    aviso: corto < LADO_CORTO_MIN ? `La foto mide ${corto} px en su lado corto (lo ideal son ${LADO_CORTO_MIN}): puede verse pixelada.` : null,
    pieza_en_camino: !!talCual,
  };
}
