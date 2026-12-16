// HU-31: Ajustes › Voces. Una fila por voz del catálogo (narradora, barista y cliente) con su
// proveedor, su voz y su estilo. Cambiarla usa usar_voz, y el siguiente video ya sale con ella
// (CA2). La muestra dice una frase fija de la marca: la genera el worker (tarea muestra_voz) y
// queda en caché en el bucket mientras la voz no cambie (D136).

import { createHash } from "node:crypto";
import type pg from "pg";
import { almacenDe, type AlmacenPanel } from "./archivos";
import { lanzarDesdeEntorno, type Lanzar } from "./ejecuciones";
import { ErrorApi } from "./errores";
import { urlFirmada } from "./firmas";
import type { Marca } from "./marcas";
import { leerVocesPropias } from "./grabaciones";
import { listarGuardadas, type VozGuardada } from "./voces-guardadas";

/** Si el worker no responde en este tiempo, la muestra se da por fallida. */
const SEGUNDOS_MUESTRA_MAX = 120;
const MAX_ESTILO = 300;
const MAX_VOZ_ID = 100;

/** Voces sugeridas en el selector de cada proveedor (se puede escribir otra: ElevenLabs usa IDs). */
export const VOCES_SUGERIDAS: Record<string, string[]> = {
  google_tts_gemini: ["Kore", "Aoede", "Leda", "Zephyr", "Puck", "Charon", "Fenrir", "Orus"],
  // Chirp 3 HD tiene 30 voces es-US (D155): las mujeres primero y después los hombres.
  google_tts_chirp3: [
    "es-US-Chirp3-HD-Kore",
    "es-US-Chirp3-HD-Aoede",
    "es-US-Chirp3-HD-Leda",
    "es-US-Chirp3-HD-Zephyr",
    "es-US-Chirp3-HD-Despina",
    "es-US-Chirp3-HD-Callirrhoe",
    "es-US-Chirp3-HD-Sulafat",
    "es-US-Chirp3-HD-Achernar",
    "es-US-Chirp3-HD-Puck",
    "es-US-Chirp3-HD-Charon",
    "es-US-Chirp3-HD-Orus",
    "es-US-Chirp3-HD-Fenrir",
    "es-US-Chirp3-HD-Achird",
    "es-US-Chirp3-HD-Algieba",
    "es-US-Chirp3-HD-Iapetus",
    "es-US-Chirp3-HD-Umbriel",
  ],
  elevenlabs: [],
};

export type EstadoMuestra = "ninguna" | "generando" | "ok" | "error";

export interface Muestra {
  estado: EstadoMuestra;
  url: string | null;
  error: string | null;
}

export interface FilaVoz {
  clave: string;
  descripcion: string;
  proveedor: string;
  proveedor_nombre: string;
  voz_id: string;
  /** D170: el nombre de la voz en «Mis voces», si está guardada. */
  nombre_voz: string | null;
  idioma: string;
  estilo: string | null;
  muestra: Muestra;
}

export interface ProveedorVoz {
  clave: string;
  nombre: string;
  sugeridas: string[];
  /** Lo que falta para usarlo de verdad (como en Ajustes › Medios). */
  falta: string | null;
}

interface Fila {
  clave: string;
  descripcion: string;
  proveedor: string;
  proveedor_nombre: string;
  voz_id: string;
  nombre_voz: string | null;
  idioma: string;
  estilo: string | null;
  muestra_firma: string | null;
  muestra_archivo: string | null;
  muestra_estado: "generando" | "ok" | "error" | null;
  muestra_error: string | null;
  muestra_pedida_en: Date | null;
}

const SELECT = `select v.clave, v.descripcion, p.clave as proveedor, p.nombre as proveedor_nombre, v.voz_id, g.nombre as nombre_voz, v.idioma, v.estilo,
                       v.muestra_firma, v.muestra_archivo, v.muestra_estado, v.muestra_error, v.muestra_pedida_en
                  from voces v join proveedores_medios p on p.id = v.proveedor_id
                  left join voces_guardadas g on g.proveedor_id = v.proveedor_id and g.voz_id = v.voz_id
                 where v.activa`;

/** Resumen de la voz actual: si cambia el proveedor, la voz, el idioma o el estilo, la muestra vieja no vale. */
export function firmaDe(v: Pick<Fila, "proveedor" | "voz_id" | "idioma" | "estilo">): string {
  return createHash("sha256").update(`${v.proveedor}|${v.voz_id}|${v.idioma}|${v.estilo ?? ""}`).digest("hex").slice(0, 32);
}

function muestraDe(marca: Marca, f: Fila, ahora: number): Muestra {
  if (!f.muestra_estado || f.muestra_firma !== firmaDe(f)) return { estado: "ninguna", url: null, error: null };
  if (f.muestra_estado === "ok" && f.muestra_archivo) return { estado: "ok", url: urlFirmada(marca, f.muestra_archivo, ahora), error: null };
  if (f.muestra_estado === "generando") {
    const vencida = !f.muestra_pedida_en || ahora - f.muestra_pedida_en.getTime() > SEGUNDOS_MUESTRA_MAX * 1000;
    return vencida
      ? { estado: "error", url: null, error: "La muestra tardó demasiado. Revisa que el worker esté corriendo y vuelve a pedirla." }
      : { estado: "generando", url: null, error: null };
  }
  return { estado: "error", url: null, error: f.muestra_error ?? "No se pudo generar la muestra." };
}

const aFila = (marca: Marca, f: Fila, ahora: number): FilaVoz => ({
  clave: f.clave,
  descripcion: f.descripcion,
  proveedor: f.proveedor,
  proveedor_nombre: f.proveedor_nombre,
  voz_id: f.voz_id,
  nombre_voz: f.nombre_voz,
  idioma: f.idioma,
  estilo: f.estilo,
  muestra: muestraDe(marca, f, ahora),
});

async function fila(db: pg.Pool, clave: string): Promise<Fila> {
  const { rows } = await db.query<Fila>(`${SELECT} and v.clave = $1`, [clave]);
  if (!rows[0]) throw new ErrorApi(404, "VOZ_NO_EXISTE", `No existe la voz «${clave}».`);
  return rows[0];
}

export async function listarVoces(
  db: pg.Pool,
  marca: Marca,
  ahora = Date.now(),
): Promise<{ voces: FilaVoz[]; proveedores: ProveedorVoz[]; guardadas: VozGuardada[]; voces_propias: boolean }> {
  const [voces, proveedores, guardadas, vocesPropias] = await Promise.all([
    db.query<Fila>(`${SELECT} order by case v.clave when 'narradora' then 1 when 'barista' then 2 when 'cliente' then 3 else 4 end, v.clave`),
    db.query(
      `select clave, nombre, modelo, costo_unidad_usd from proveedores_medios
        where tipo = 'voz' and activo and clave not like 'simulado\\_%' order by nombre`,
    ),
    listarGuardadas(db),
    leerVocesPropias(db),
  ]);
  return {
    voces: voces.rows.map((f) => aFila(marca, f, ahora)),
    guardadas,
    voces_propias: vocesPropias,
    proveedores: proveedores.rows.map((p) => {
      const faltas = [
        !p.modelo || /^MODELO_/.test(p.modelo) ? "falta el ID del modelo" : null,
        p.costo_unidad_usd === null ? "falta su costo" : null,
      ].filter(Boolean);
      return { clave: p.clave, nombre: p.nombre, sugeridas: VOCES_SUGERIDAS[p.clave] ?? [], falta: faltas.length ? `Antes de usarlo: ${faltas.join(" y ")}.` : null };
    }),
  };
}

/** PATCH /voces/{clave} { proveedor, voz_id, estilo? }: usar_voz y el estilo por defecto. */
export async function cambiarVoz(db: pg.Pool, marca: Marca, clave: string, cuerpo: Record<string, unknown>, ahora = Date.now()): Promise<FilaVoz> {
  const actual = await fila(db, clave);
  const proveedor = cuerpo.proveedor ?? actual.proveedor;
  const vozId = cuerpo.voz_id ?? actual.voz_id;
  if (typeof proveedor !== "string" || typeof vozId !== "string") throw new ErrorApi(400, "DATOS_INVALIDOS", "El proveedor y la voz van como texto.");
  if (!vozId.trim()) throw new ErrorApi(400, "VOZ_VACIA", "Escribe o elige la voz del proveedor.");
  if (vozId.trim().length > MAX_VOZ_ID) throw new ErrorApi(400, "DATOS_INVALIDOS", `La voz admite hasta ${MAX_VOZ_ID} caracteres.`);
  let estilo: string | null | undefined;
  if (cuerpo.estilo !== undefined) {
    if (cuerpo.estilo !== null && typeof cuerpo.estilo !== "string") throw new ErrorApi(400, "DATOS_INVALIDOS", "El estilo va como texto.");
    estilo = typeof cuerpo.estilo === "string" ? cuerpo.estilo.trim() || null : null;
    if (estilo && estilo.length > MAX_ESTILO) throw new ErrorApi(400, "ESTILO_LARGO", `El estilo admite hasta ${MAX_ESTILO} caracteres.`);
  }
  const c = await db.connect();
  try {
    await c.query("begin");
    try {
      await c.query("select usar_voz($1, $2, $3)", [clave, proveedor, vozId.trim()]);
    } catch (e) {
      if (/proveedor de voz activo/.test((e as Error).message)) {
        throw new ErrorApi(400, "PROVEEDOR_INVALIDO", `«${proveedor}» no es un proveedor de voz activo.`);
      }
      throw e;
    }
    if (estilo !== undefined) await c.query("update voces set estilo = $2 where clave = $1", [clave, estilo]);
    await c.query("commit");
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  return aFila(marca, await fila(db, clave), ahora);
}

/** GET /voces/{clave}/muestra: en qué va la muestra de la voz actual. */
export async function estadoMuestra(db: pg.Pool, marca: Marca, clave: string, ahora = Date.now()): Promise<Muestra> {
  return muestraDe(marca, await fila(db, clave), ahora);
}

/**
 * POST /voces/{clave}/muestra: la devuelve al instante si ya está en caché (CA1); si no, la pide al
 * worker y responde «generando» (el panel vuelve a preguntar con GET).
 */
export async function pedirMuestra(
  db: pg.Pool,
  marca: Marca,
  clave: string,
  opciones: { lanzar?: Lanzar; almacen?: AlmacenPanel; ahora?: number } = {},
): Promise<Muestra> {
  const ahora = opciones.ahora ?? Date.now();
  const f = await fila(db, clave);
  const actual = muestraDe(marca, f, ahora);
  if (actual.estado === "generando") return actual;
  if (actual.estado === "ok") {
    // Si el archivo se borró del bucket, se vuelve a generar.
    const almacen = opciones.almacen ?? almacenDe(marca);
    const existe = await almacen.leer(f.muestra_archivo!).then(() => true, () => false);
    if (existe) return actual;
  }
  const firma = firmaDe(f);
  await db.query(
    `update voces set muestra_firma = $2, muestra_estado = 'generando', muestra_error = null, muestra_pedida_en = $3 where clave = $1`,
    [clave, firma, new Date(ahora)],
  );
  try {
    await (opciones.lanzar ?? lanzarDesdeEntorno)(marca, "muestra_voz", { CLAVE: clave });
  } catch (e) {
    const mensaje = e instanceof ErrorApi ? e.message : "No pude pedir la muestra. Revisa que el worker esté corriendo.";
    if (!(e instanceof ErrorApi)) console.error("No pude lanzar muestra_voz:", (e as Error).message);
    await db.query(`update voces set muestra_estado = 'error', muestra_error = $2 where clave = $1`, [clave, mensaje]);
    throw new ErrorApi(500, "LANZAMIENTO_FALLIDO", mensaje);
  }
  return { estado: "generando", url: null, error: null };
}
