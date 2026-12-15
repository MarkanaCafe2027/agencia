// F3b (D142): Ajustes › Público (HU-16), Calendario (HU-17) y Temas vetados (HU-19).
// Distritos de la zona de servicio, fechas clave y temas que la agencia nunca toca.

import type pg from "pg";
import { z } from "zod";
import { ErrorApi } from "./errores";
import { esFecha } from "./hora";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function idValido(id: string, codigo: string, mensaje: string) {
  if (!UUID.test(id)) throw new ErrorApi(404, codigo, mensaje);
}

/** Lee la entrada con zod. El primer campo con error decide el código (COORDENADAS para lat/lng). */
function leer<T>(esquema: z.ZodType<T>, entrada: unknown, codigos: Record<string, string> = {}): T {
  const r = esquema.safeParse(entrada);
  if (r.success) return r.data;
  const primero = r.error.issues[0];
  const campo = String(primero.path[0] ?? "");
  const mensajes = r.error.issues.map((i) => (i.code === "unrecognized_keys" ? `No se puede cambiar ${i.keys.join(", ")}.` : i.message));
  throw new ErrorApi(400, codigos[campo] ?? "DATOS_INVALIDOS", [...new Set(mensajes)].join(" "));
}

const esRepetido = (e: unknown) => (e as { code?: string })?.code === "23505";

// ---------- HU-16 · Distritos ----------

export interface Distrito {
  id: string;
  nombre: string;
  /** Prioridad de 1 a 5 (columna `peso`). */
  prioridad: number;
  latitud: number | null;
  longitud: number | null;
  notas: string | null;
  activo: boolean;
  /** Fechas clave que lo usan: no se puede borrar, se desactiva. */
  fechas: number;
}

const COORDENADAS = "Las coordenadas deben caer en el Perú: latitud entre −18.5 y 0, longitud entre −82 y −68.";

const camposDistrito = {
  nombre: z.string({ error: "El nombre es un texto." }).trim().min(2, "El nombre tiene al menos 2 letras.").max(80, "El nombre tiene como máximo 80 caracteres."),
  prioridad: z.number({ error: "La prioridad va de 1 a 5." }).int("La prioridad va de 1 a 5.").min(1, "La prioridad va de 1 a 5.").max(5, "La prioridad va de 1 a 5."),
  latitud: z.number({ error: COORDENADAS }).min(-18.5, COORDENADAS).max(0, COORDENADAS).nullable(),
  longitud: z.number({ error: COORDENADAS }).min(-82, COORDENADAS).max(-68, COORDENADAS).nullable(),
  notas: z.string({ error: "Las notas son un texto." }).trim().max(500, "Las notas tienen como máximo 500 caracteres.").nullable(),
  activo: z.boolean({ error: "activo es sí o no." }),
};
const CODIGOS_DISTRITO = { latitud: "COORDENADAS", longitud: "COORDENADAS", prioridad: "PRIORIDAD" };
const esquemaNuevoDistrito = z
  .object({ ...camposDistrito, prioridad: camposDistrito.prioridad.default(3), latitud: camposDistrito.latitud.default(null), longitud: camposDistrito.longitud.default(null), notas: camposDistrito.notas.default(null), activo: camposDistrito.activo.default(true) })
  .strict();
const esquemaCambioDistrito = z.object(camposDistrito).partial().strict();

const SELECT_DISTRITO = `select d.id, d.nombre, d.peso as prioridad, d.latitud::float8 as latitud, d.longitud::float8 as longitud,
       d.notas, d.activo, (select count(*)::int from fechas_clave f where f.distrito_id = d.id) as fechas
  from distritos_objetivo d`;

export async function listarDistritos(db: pg.Pool): Promise<Distrito[]> {
  return (await db.query(`${SELECT_DISTRITO} order by d.activo desc, d.peso desc, d.nombre`)).rows;
}

async function distrito(db: pg.Pool, id: string): Promise<Distrito> {
  const { rows } = await db.query(`${SELECT_DISTRITO} where d.id = $1`, [id]);
  if (!rows[0]) throw new ErrorApi(404, "DISTRITO_NO_EXISTE", "Ese distrito no existe.");
  return rows[0];
}

const repetidoDistrito = (nombre: string) => new ErrorApi(409, "DISTRITO_REPETIDO", `${nombre} ya está en tu lista.`);

export async function crearDistrito(db: pg.Pool, entrada: unknown): Promise<Distrito> {
  const d = leer(esquemaNuevoDistrito, entrada, CODIGOS_DISTRITO);
  try {
    const { rows } = await db.query(
      `insert into distritos_objetivo (nombre, peso, latitud, longitud, notas, activo) values ($1, $2, $3, $4, $5, $6) returning id`,
      [d.nombre, d.prioridad, d.latitud, d.longitud, d.notas || null, d.activo],
    );
    return distrito(db, rows[0].id);
  } catch (e) {
    if (esRepetido(e)) throw repetidoDistrito(d.nombre);
    throw e;
  }
}

export async function cambiarDistrito(db: pg.Pool, id: string, entrada: unknown): Promise<Distrito> {
  idValido(id, "DISTRITO_NO_EXISTE", "Ese distrito no existe.");
  const c = leer(esquemaCambioDistrito, entrada, CODIGOS_DISTRITO);
  const actual = await distrito(db, id);
  const v = { ...actual, ...c };
  try {
    await db.query(
      `update distritos_objetivo set nombre = $2, peso = $3, latitud = $4, longitud = $5, notas = $6, activo = $7 where id = $1`,
      [id, v.nombre, v.prioridad, v.latitud, v.longitud, v.notas || null, v.activo],
    );
  } catch (e) {
    if (esRepetido(e)) throw repetidoDistrito(v.nombre);
    throw e;
  }
  return distrito(db, id);
}

/** Borra el distrito; si una fecha clave lo usa, lo desactiva (HU-16). */
export async function borrarDistrito(db: pg.Pool, id: string): Promise<{ borrado: boolean; desactivado: boolean }> {
  idValido(id, "DISTRITO_NO_EXISTE", "Ese distrito no existe.");
  const d = await distrito(db, id);
  if (d.fechas > 0) {
    await db.query(`update distritos_objetivo set activo = false where id = $1`, [id]);
    return { borrado: false, desactivado: true };
  }
  await db.query(`delete from distritos_objetivo where id = $1`, [id]);
  return { borrado: true, desactivado: false };
}

export async function hayDistritosActivos(db: pg.Pool): Promise<boolean> {
  const { rows } = await db.query(`select exists (select 1 from distritos_objetivo where activo) as hay`);
  return rows[0].hay;
}

// ---------- HU-17 · Calendario ----------

export const TIPOS_FECHA = ["feriado", "comercial", "local", "marca", "empresa"] as const;

export interface FechaClave {
  id: string;
  fecha: string;
  nombre: string;
  tipo: (typeof TIPOS_FECHA)[number];
  relevancia: number;
  distrito_id: string | null;
  distrito: string | null;
  idea_base: string | null;
}

const fechaValida = z.string({ error: "La fecha va como AAAA-MM-DD." }).refine(esFecha, "La fecha va como AAAA-MM-DD.");
const camposFecha = {
  fecha: fechaValida,
  nombre: z.string({ error: "El nombre es obligatorio." }).trim().min(2, "El nombre es obligatorio.").max(120, "El nombre tiene como máximo 120 caracteres."),
  tipo: z.enum(TIPOS_FECHA, { error: "El tipo es feriado, comercial, local, marca o empresa." }),
  relevancia: z.number({ error: "La relevancia va de 1 a 5." }).int("La relevancia va de 1 a 5.").min(1, "La relevancia va de 1 a 5.").max(5, "La relevancia va de 1 a 5."),
  distrito_id: z.string().regex(UUID, "Ese distrito no existe.").nullable(),
  idea_base: z.string({ error: "La idea base es un texto." }).trim().max(500, "La idea base tiene como máximo 500 caracteres.").nullable(),
};
const esquemaNuevaFecha = z
  .object({
    ...camposFecha,
    relevancia: camposFecha.relevancia.default(3),
    distrito_id: camposFecha.distrito_id.default(null),
    idea_base: camposFecha.idea_base.default(null),
    repetir_cada_anio: z.boolean({ error: "repetir_cada_anio es sí o no." }).default(false),
  })
  .strict();
const esquemaCambioFecha = z.object(camposFecha).partial().strict();
const CODIGOS_FECHA = { fecha: "FECHA_INVALIDA", tipo: "TIPO_INVALIDO", relevancia: "RELEVANCIA", distrito_id: "DISTRITO_NO_EXISTE" };

const SELECT_FECHA = `select f.id, f.fecha::text as fecha, f.nombre, f.tipo, f.relevancia, f.distrito_id, d.nombre as distrito, f.idea_base
  from fechas_clave f left join distritos_objetivo d on d.id = f.distrito_id`;

export async function listarFechas(db: pg.Pool, desde: string, hasta: string): Promise<FechaClave[]> {
  if (!esFecha(desde) || !esFecha(hasta)) throw new ErrorApi(400, "FECHA_INVALIDA", "desde y hasta van como AAAA-MM-DD.");
  if (hasta < desde) throw new ErrorApi(400, "FECHA_INVALIDA", "hasta no puede ser antes que desde.");
  return (await db.query(`${SELECT_FECHA} where f.fecha between $1::date and $2::date order by f.fecha, f.relevancia desc, f.nombre`, [desde, hasta])).rows;
}

async function fechaClave(db: pg.Pool | pg.PoolClient, id: string): Promise<FechaClave> {
  const { rows } = await db.query(`${SELECT_FECHA} where f.id = $1`, [id]);
  if (!rows[0]) throw new ErrorApi(404, "FECHA_NO_EXISTE", "Esa fecha no existe.");
  return rows[0];
}

function revisarLocal(tipo: string, distritoId: string | null) {
  if (tipo === "local" && !distritoId) {
    throw new ErrorApi(400, "DISTRITO_OBLIGATORIO", "Una fecha local necesita su distrito.");
  }
}

function errorDeFecha(e: unknown, nombre: string, fecha: string): never {
  if (esRepetido(e)) throw new ErrorApi(409, "FECHA_REPETIDA", `Ya tienes «${nombre}» el ${fecha}.`);
  if ((e as { code?: string })?.code === "23503") throw new ErrorApi(400, "DISTRITO_NO_EXISTE", "Ese distrito no existe.");
  throw e;
}

/** Fecha AAAA-MM-DD un año después (el 29 de febrero pasa al 28). */
export function mismoDiaAnioSiguiente(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const dia = m === 2 && d === 29 ? 28 : d;
  return `${a + 1}-${String(m).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** POST: con repetir_cada_anio crea también la del año siguiente (si ya existe, la deja). */
export async function crearFecha(db: pg.Pool, entrada: unknown): Promise<FechaClave[]> {
  const f = leer(esquemaNuevaFecha, entrada, CODIGOS_FECHA);
  revisarLocal(f.tipo, f.distrito_id);
  const fechas = f.repetir_cada_anio ? [f.fecha, mismoDiaAnioSiguiente(f.fecha)] : [f.fecha];
  const c = await db.connect();
  try {
    await c.query("begin");
    const ids: string[] = [];
    for (const [i, dia] of fechas.entries()) {
      const { rows } = await c.query(
        `insert into fechas_clave (fecha, nombre, tipo, relevancia, distrito_id, idea_base) values ($1, $2, $3, $4, $5, $6)
         on conflict (fecha, nombre) do nothing returning id`,
        [dia, f.nombre, f.tipo, f.relevancia, f.distrito_id, f.idea_base || null],
      );
      if (!rows[0] && i === 0) throw Object.assign(new Error("repetida"), { code: "23505" });
      if (rows[0]) ids.push(rows[0].id);
    }
    const creadas = [];
    for (const id of ids) creadas.push(await fechaClave(c, id));
    await c.query("commit");
    return creadas;
  } catch (e) {
    await c.query("rollback");
    errorDeFecha(e, f.nombre, f.fecha);
  } finally {
    c.release();
  }
}

export async function cambiarFecha(db: pg.Pool, id: string, entrada: unknown): Promise<FechaClave> {
  idValido(id, "FECHA_NO_EXISTE", "Esa fecha no existe.");
  const c = leer(esquemaCambioFecha, entrada, CODIGOS_FECHA);
  const v = { ...(await fechaClave(db, id)), ...c };
  revisarLocal(v.tipo, v.distrito_id);
  try {
    await db.query(
      `update fechas_clave set fecha = $2, nombre = $3, tipo = $4, relevancia = $5, distrito_id = $6, idea_base = $7 where id = $1`,
      [id, v.fecha, v.nombre, v.tipo, v.relevancia, v.distrito_id, v.idea_base || null],
    );
  } catch (e) {
    errorDeFecha(e, v.nombre, v.fecha);
  }
  return fechaClave(db, id);
}

export async function borrarFecha(db: pg.Pool, id: string): Promise<{ borrada: true }> {
  idValido(id, "FECHA_NO_EXISTE", "Esa fecha no existe.");
  const { rowCount } = await db.query(`delete from fechas_clave where id = $1`, [id]);
  if (!rowCount) throw new ErrorApi(404, "FECHA_NO_EXISTE", "Esa fecha no existe.");
  return { borrada: true };
}

/** HU-17: desde el 1 de diciembre, si no hay fechas del año siguiente, Inicio avisa. */
export async function faltaCalendarioDe(db: pg.Pool, hoy: string): Promise<number | null> {
  const [anio, mes] = hoy.split("-").map(Number);
  if (mes !== 12) return null;
  const siguiente = anio + 1;
  const { rows } = await db.query(
    `select exists (select 1 from fechas_clave where fecha between make_date($1, 1, 1) and make_date($1, 12, 31)) as hay`,
    [siguiente],
  );
  return rows[0].hay ? null : siguiente;
}

// ---------- HU-19 · Temas vetados ----------

export interface TemaVetado {
  id: string;
  tema: string;
  palabras: string[];
  activo: boolean;
}

const camposTema = {
  tema: z.string({ error: "El tema es un texto." }).trim().min(3, "El tema tiene de 3 a 120 caracteres.").max(120, "El tema tiene de 3 a 120 caracteres."),
  palabras: z
    .array(
      z.string({ error: "Cada palabra clave es un texto." }).trim().min(2, "Cada palabra clave tiene al menos 2 letras.").max(60, "Cada palabra clave tiene como máximo 60 caracteres."),
      { error: "palabras es una lista de textos." },
    )
    .max(40, "Un tema tiene como máximo 40 palabras clave."),
  activo: z.boolean({ error: "activo es sí o no." }),
};
const esquemaNuevoTema = z.object({ ...camposTema, palabras: camposTema.palabras.default([]), activo: camposTema.activo.default(true) }).strict();
const esquemaCambioTema = z.object(camposTema).partial().strict();

const sinRepetir = (palabras: string[]) => {
  const vistas = new Set<string>();
  return palabras.filter((p) => {
    const k = p.toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu, "");
    return !vistas.has(k) && vistas.add(k);
  });
};

export async function listarTemas(db: pg.Pool): Promise<TemaVetado[]> {
  return (await db.query(`select id, tema, palabras, activo from temas_vetados order by activo desc, tema`)).rows;
}

const repetidoTema = (tema: string) => new ErrorApi(409, "TEMA_REPETIDO", `«${tema}» ya está en la lista.`);

export async function crearTema(db: pg.Pool, entrada: unknown): Promise<TemaVetado> {
  const t = leer(esquemaNuevoTema, entrada, { tema: "TEMA_INVALIDO" });
  try {
    const { rows } = await db.query(
      `insert into temas_vetados (tema, palabras, activo) values ($1, $2, $3) returning id, tema, palabras, activo`,
      [t.tema, sinRepetir(t.palabras), t.activo],
    );
    return rows[0];
  } catch (e) {
    if (esRepetido(e)) throw repetidoTema(t.tema);
    throw e;
  }
}

export async function cambiarTema(db: pg.Pool, id: string, entrada: unknown): Promise<TemaVetado> {
  idValido(id, "TEMA_NO_EXISTE", "Ese tema no existe.");
  const c = leer(esquemaCambioTema, entrada, { tema: "TEMA_INVALIDO" });
  const { rows: actual } = await db.query(`select tema, palabras, activo from temas_vetados where id = $1`, [id]);
  if (!actual[0]) throw new ErrorApi(404, "TEMA_NO_EXISTE", "Ese tema no existe.");
  const v = { ...actual[0], ...c };
  try {
    const { rows } = await db.query(
      `update temas_vetados set tema = $2, palabras = $3, activo = $4 where id = $1 returning id, tema, palabras, activo`,
      [id, v.tema, sinRepetir(v.palabras), v.activo],
    );
    return rows[0];
  } catch (e) {
    if (esRepetido(e)) throw repetidoTema(v.tema);
    throw e;
  }
}

export async function borrarTema(db: pg.Pool, id: string): Promise<{ borrado: true }> {
  idValido(id, "TEMA_NO_EXISTE", "Ese tema no existe.");
  const { rowCount } = await db.query(`delete from temas_vetados where id = $1`, [id]);
  if (!rowCount) throw new ErrorApi(404, "TEMA_NO_EXISTE", "Ese tema no existe.");
  return { borrado: true };
}
