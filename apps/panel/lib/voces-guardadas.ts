// D170: «Mis voces» en Ajustes › Voces. Cada voz de un proveedor (sobre todo ElevenLabs, con IDs
// como 2mx3Z5l1ddYI8j80m20D) se guarda con un nombre y una nota. La pantalla muestra el nombre y
// nunca el ID. Una voz que usa algún papel (narradora, barista, cliente) no se puede borrar.
//   POST   /api/{marca}/voces/guardadas       { proveedor, voz_id, nombre, nota? }
//   PATCH  /api/{marca}/voces/guardadas/{id}  { nombre?, nota? }
//   DELETE /api/{marca}/voces/guardadas/{id}

import type pg from "pg";
import { ErrorApi } from "./errores";
import type { ProveedorVoz } from "./voces";

export const MAX_NOMBRE_VOZ = 80;
export const MAX_NOTA_VOZ = 200;
export const MAX_ID_VOZ = 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOMBRE_PAPEL: Record<string, string> = { narradora: "Narradora", barista: "Barista", cliente: "Cliente" };

export interface VozGuardada {
  id: string;
  proveedor: string;
  proveedor_nombre: string;
  /** Va al servidor para usar la voz, pero la pantalla no lo muestra. */
  voz_id: string;
  nombre: string;
  nota: string | null;
  /** Los papeles que la usan hoy (claves de voces). */
  en_uso: string[];
}

export interface DatosVozGuardada {
  proveedor?: string;
  voz_id?: string;
  nombre?: string;
  nota?: string | null;
}

function texto(v: unknown, campo: string, max: number, obligatorio: boolean): string | null | undefined {
  if (v === undefined) {
    if (obligatorio) throw new ErrorApi(400, "DATOS_INVALIDOS", `Falta ${campo}.`);
    return undefined;
  }
  if (v === null && !obligatorio) return null;
  if (typeof v !== "string") throw new ErrorApi(400, "DATOS_INVALIDOS", `${campo[0].toUpperCase()}${campo.slice(1)} va como texto.`);
  const t = v.trim();
  if (!t) {
    if (obligatorio) throw new ErrorApi(400, "DATOS_INVALIDOS", `Escribe ${campo}.`);
    return null;
  }
  if ([...t].length > max) throw new ErrorApi(400, "DATOS_INVALIDOS", `${campo[0].toUpperCase()}${campo.slice(1)} admite hasta ${max} caracteres.`);
  return t;
}

/** Valida el cuerpo. `nueva` pide proveedor, ID y nombre; al cambiar, solo nombre y nota. */
export function leerVozGuardada(cuerpo: Record<string, unknown>, nueva: boolean): DatosVozGuardada {
  const permitidos = nueva ? ["proveedor", "voz_id", "nombre", "nota"] : ["nombre", "nota"];
  const otros = Object.keys(cuerpo).filter((k) => !permitidos.includes(k));
  if (otros.length) throw new ErrorApi(400, "DATOS_INVALIDOS", `No se puede cambiar: ${otros.join(", ")}.`);
  const datos: DatosVozGuardada = {};
  if (nueva) {
    datos.proveedor = texto(cuerpo.proveedor, "el proveedor", 60, true)!;
    const id = texto(cuerpo.voz_id, "el ID de la voz", MAX_ID_VOZ, true)!;
    if (/\s/.test(id)) throw new ErrorApi(400, "DATOS_INVALIDOS", "El ID de la voz no lleva espacios.");
    datos.voz_id = id;
  }
  const nombre = texto(cuerpo.nombre, "el nombre", MAX_NOMBRE_VOZ, nueva);
  if (nombre !== undefined) {
    if (nombre === null) throw new ErrorApi(400, "DATOS_INVALIDOS", "Escribe el nombre.");
    datos.nombre = nombre;
  }
  const nota = texto(cuerpo.nota, "la nota", MAX_NOTA_VOZ, false);
  if (nota !== undefined) datos.nota = nota;
  if (!nueva && !Object.keys(datos).length) throw new ErrorApi(400, "DATOS_INVALIDOS", "No llegó ningún cambio.");
  return datos;
}

const SELECT = `select g.id, p.clave as proveedor, p.nombre as proveedor_nombre, g.voz_id, g.nombre, g.nota,
                       array(select v.clave from voces v where v.activa and v.proveedor_id = g.proveedor_id and v.voz_id = g.voz_id
                              order by case v.clave when 'narradora' then 1 when 'barista' then 2 when 'cliente' then 3 else 4 end) as en_uso
                  from voces_guardadas g join proveedores_medios p on p.id = g.proveedor_id`;

export async function listarGuardadas(db: pg.Pool): Promise<VozGuardada[]> {
  const { rows } = await db.query<VozGuardada>(`${SELECT} order by lower(g.nombre)`);
  return rows;
}

async function una(db: pg.Pool, id: string): Promise<VozGuardada> {
  if (!UUID.test(id)) throw new ErrorApi(404, "VOZ_NO_EXISTE", "Esa voz no está en Mis voces.");
  const { rows } = await db.query<VozGuardada>(`${SELECT} where g.id = $1`, [id]);
  if (!rows[0]) throw new ErrorApi(404, "VOZ_NO_EXISTE", "Esa voz no está en Mis voces.");
  return rows[0];
}

/** Traduce los choques de unicidad a mensajes para el dueño. */
async function repetida(db: pg.Pool, e: unknown, datos: DatosVozGuardada): Promise<never> {
  const err = e as { code?: string; constraint?: string };
  if (err.code === "23505" && err.constraint === "voces_guardadas_nombre_unico") {
    throw new ErrorApi(409, "NOMBRE_REPETIDO", `Ya tienes una voz llamada «${datos.nombre}».`);
  }
  if (err.code === "23505" && err.constraint === "voces_guardadas_voz_unica") {
    const { rows } = await db.query(
      `select g.nombre from voces_guardadas g join proveedores_medios p on p.id = g.proveedor_id where p.clave = $1 and g.voz_id = $2`,
      [datos.proveedor, datos.voz_id],
    );
    throw new ErrorApi(409, "VOZ_REPETIDA", `Esa voz ya está guardada como «${rows[0]?.nombre ?? "otra"}».`);
  }
  throw e;
}

export async function crearGuardada(db: pg.Pool, cuerpo: Record<string, unknown>): Promise<VozGuardada> {
  const datos = leerVozGuardada(cuerpo, true);
  const { rows: prov } = await db.query(
    `select id from proveedores_medios where clave = $1 and tipo = 'voz' and activo and clave not like 'simulado\\_%'`,
    [datos.proveedor],
  );
  if (!prov[0]) throw new ErrorApi(400, "PROVEEDOR_INVALIDO", `«${datos.proveedor}» no es un proveedor de voz activo.`);
  let id: string;
  try {
    const { rows } = await db.query(
      `insert into voces_guardadas (proveedor_id, voz_id, nombre, nota) values ($1, $2, $3, $4) returning id`,
      [prov[0].id, datos.voz_id, datos.nombre, datos.nota ?? null],
    );
    id = rows[0].id;
  } catch (e) {
    return repetida(db, e, datos);
  }
  return una(db, id);
}

export async function cambiarGuardada(db: pg.Pool, id: string, cuerpo: Record<string, unknown>): Promise<VozGuardada> {
  const actual = await una(db, id);
  const datos = leerVozGuardada(cuerpo, false);
  try {
    await db.query(`update voces_guardadas set nombre = coalesce($2::text, nombre), nota = case when $3::boolean then $4::text else nota end where id = $1`, [
      id,
      datos.nombre ?? null,
      datos.nota !== undefined,
      datos.nota ?? null,
    ]);
  } catch (e) {
    return repetida(db, e, { ...datos, proveedor: actual.proveedor, voz_id: actual.voz_id });
  }
  return una(db, id);
}

export async function borrarGuardada(db: pg.Pool, id: string): Promise<{ id: string }> {
  const actual = await una(db, id);
  if (actual.en_uso.length) {
    const papeles = actual.en_uso.map((c) => NOMBRE_PAPEL[c] ?? c).join(", ");
    throw new ErrorApi(409, "VOZ_EN_USO", `«${actual.nombre}» la usa: ${papeles}. Cámbiala ahí antes de borrarla.`);
  }
  await db.query(`delete from voces_guardadas where id = $1`, [id]);
  return { id };
}

interface Opcion {
  valor: string;
  texto: string;
}

/** D170: las voces que se pueden elegir con un proveedor: las guardadas por su nombre y las sugeridas. */
export function opcionesDeVoz(proveedor: ProveedorVoz | undefined, guardadas: VozGuardada[], actual: string | null): Opcion[] {
  if (!proveedor) return [];
  const propias = guardadas.filter((g) => g.proveedor === proveedor.clave).map((g) => ({ valor: g.voz_id, texto: g.nombre }));
  const sugeridas = proveedor.sugeridas.filter((s) => !propias.some((p) => p.valor === s)).map((s) => ({ valor: s, texto: s }));
  const opciones = [...propias, ...sugeridas];
  if (actual && !opciones.some((o) => o.valor === actual)) opciones.unshift({ valor: actual, texto: "Voz sin nombre: guárdala en Mis voces" });
  return opciones;
}
