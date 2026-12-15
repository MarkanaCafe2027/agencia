// HU-22: Biblioteca. Tres pestañas: Libro de marca y Mis fotos (referencias_marca) y Generado
// (medios_generados que salieron bien). Cuadrícula de a 40, la más nueva primero.
// Archivar solo aplica a referencias: deja de ofrecerse a los agentes y el archivo no se borra.

import type pg from "pg";
import { ErrorApi } from "./errores";
import type { Lanzar } from "./ejecuciones";
import type { Marca } from "./marcas";
import { lanzarPiezaFoto, validarTalCual } from "./subidas";

export const POR_PAGINA = 40;
export const ORIGENES = ["libro_marca", "subida", "generado"] as const;
export type Origen = (typeof ORIGENES)[number];
/** Voz y música llegan con Text-to-Speech (11.3) y la música del Editor de video: hoy no hay filas. */
export const TIPOS = ["imagen", "video", "voz", "musica"] as const;
export type TipoMedio = (typeof TIPOS)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Elemento {
  id: string;
  clase: "referencia" | "generado";
  origen: Origen;
  tipo: TipoMedio;
  nombre: string;
  categoria: string | null;
  archivo: string;
  miniatura: string | null;
  nota: string | null;
  fecha: string;
  archivada: boolean;
  proveedor: string | null;
  costo_usd: number | null;
  segundos: number | null;
}

export interface PiezaQueUsa {
  id: string;
  idea: string | null;
  red: string;
  estado: string;
  programada_para: string | null;
}

export interface Pagina {
  elementos: Elemento[];
  pagina: number;
  por_pagina: number;
  total: number;
}

export interface Consulta {
  origen: Origen;
  tipo: TipoMedio | null;
  mes: string | null;
  pagina: number;
}

export function leerConsulta(p: URLSearchParams): Consulta {
  const origen = (p.get("origen") || "libro_marca") as Origen;
  if (!ORIGENES.includes(origen)) throw new ErrorApi(400, "DATOS_INVALIDOS", "El origen debe ser libro_marca, subida o generado.");
  const tipo = (p.get("tipo") || null) as TipoMedio | null;
  if (tipo !== null && !TIPOS.includes(tipo)) throw new ErrorApi(400, "DATOS_INVALIDOS", "El tipo debe ser imagen, video, voz o musica.");
  const mes = p.get("mes") || null;
  if (mes !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new ErrorApi(400, "DATOS_INVALIDOS", "El mes va como AAAA-MM.");
  const pagina = Number(p.get("pagina") || 1);
  if (!Number.isInteger(pagina) || pagina < 1 || pagina > 10_000) throw new ErrorApi(400, "DATOS_INVALIDOS", "La página debe ser un número desde 1.");
  return { origen, tipo, mes, pagina };
}

/** Mes AAAA-MM en hora de Lima → rango [desde, hasta). */
function rangoDeMes(mes: string): [string, string] {
  const [a, m] = mes.split("-").map(Number);
  const siguiente = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
  return [`${mes}-01T00:00:00-05:00`, `${siguiente}-01T00:00:00-05:00`];
}

const aNumero = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export async function listarBiblioteca(db: pg.Pool, c: Consulta): Promise<Pagina> {
  const desplazamiento = (c.pagina - 1) * POR_PAGINA;
  const [desde, hasta] = c.mes ? rangoDeMes(c.mes) : [null, null];

  if (c.origen === "generado") {
    // Solo lo que salió bien y tiene archivo. Voz y música todavía no existen (TIPOS).
    if (c.tipo === "voz" || c.tipo === "musica") return { elementos: [], pagina: c.pagina, por_pagina: POR_PAGINA, total: 0 };
    const filtro = `m.estado = 'ok' and m.archivo is not null
      and ($1::text is null or m.tipo = $1)
      and ($2::timestamptz is null or (m.creado_en >= $2 and m.creado_en < $3))`;
    const args = [c.tipo, desde, hasta];
    const [{ rows }, { rows: cuenta }] = await Promise.all([
      db.query(
        `select m.id, m.tipo, m.archivo, m.prompt, m.creado_en, m.costo_usd, m.segundos, p.nombre as proveedor
           from medios_generados m join proveedores_medios p on p.id = m.proveedor_id
          where ${filtro}
          order by m.creado_en desc, m.id
          limit ${POR_PAGINA} offset $4`,
        [...args, desplazamiento],
      ),
      db.query(`select count(*)::int as n from medios_generados m where ${filtro}`, args),
    ]);
    return {
      elementos: rows.map((r) => ({
        id: r.id,
        clase: "generado",
        origen: "generado",
        tipo: r.tipo,
        nombre: r.prompt.length > 80 ? `${r.prompt.slice(0, 79)}…` : r.prompt,
        categoria: null,
        archivo: r.archivo,
        miniatura: null,
        nota: null,
        fecha: r.creado_en.toISOString(),
        archivada: false,
        proveedor: r.proveedor,
        costo_usd: aNumero(r.costo_usd),
        segundos: r.segundos,
      })),
      pagina: c.pagina,
      por_pagina: POR_PAGINA,
      total: cuenta[0].n,
    };
  }

  // Referencias: todas son imágenes.
  if (c.tipo && c.tipo !== "imagen") return { elementos: [], pagina: c.pagina, por_pagina: POR_PAGINA, total: 0 };
  const filtro = `origen = $1 and ($2::timestamptz is null or (creada_en >= $2 and creada_en < $3))`;
  const args = [c.origen, desde, hasta];
  const orden = c.origen === "libro_marca" ? "activa desc, categoria, nombre, id" : "creada_en desc, id";
  const [{ rows }, { rows: cuenta }] = await Promise.all([
    db.query(
      `select id, nombre, categoria, origen, archivo, miniatura, nota, creada_en, activa
         from referencias_marca where ${filtro}
        order by ${orden}
        limit ${POR_PAGINA} offset $4`,
      [...args, desplazamiento],
    ),
    db.query(`select count(*)::int as n from referencias_marca where ${filtro}`, args),
  ]);
  return {
    elementos: rows.map((r) => ({
      id: r.id,
      clase: "referencia",
      origen: r.origen,
      tipo: "imagen",
      nombre: r.nombre,
      categoria: r.categoria,
      archivo: r.archivo,
      miniatura: r.miniatura,
      nota: r.nota,
      fecha: r.creada_en.toISOString(),
      archivada: !r.activa,
      proveedor: null,
      costo_usd: null,
      segundos: null,
    })),
    pagina: c.pagina,
    por_pagina: POR_PAGINA,
    total: cuenta[0].n,
  };
}

/** Un elemento con las piezas que lo usan (como foto base, referencia o medio generado). */
export async function detalleBiblioteca(db: pg.Pool, id: string): Promise<Elemento & { piezas: PiezaQueUsa[] }> {
  if (!UUID.test(id)) throw new ErrorApi(404, "NO_EXISTE", "Ese elemento no está en la Biblioteca.");
  const piezas = (filtro: string) =>
    db.query<PiezaQueUsa>(
      `select p.id, p.idea, c.red, p.estado, p.programada_para
         from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
        where ${filtro}
        order by p.programada_para desc nulls last, p.id
        limit 50`,
      [id],
    );
  const { rows: ref } = await db.query(
    `select id, nombre, categoria, origen, archivo, miniatura, nota, creada_en, activa from referencias_marca where id = $1`,
    [id],
  );
  if (ref[0]) {
    const r = ref[0];
    const { rows } = await piezas(`p.foto_base = $1 or $1 = any(p.referencias)`);
    return {
      id: r.id, clase: "referencia", origen: r.origen, tipo: "imagen", nombre: r.nombre, categoria: r.categoria,
      archivo: r.archivo, miniatura: r.miniatura, nota: r.nota, fecha: r.creada_en.toISOString(), archivada: !r.activa,
      proveedor: null, costo_usd: null, segundos: null, piezas: rows,
    };
  }
  const { rows: gen } = await db.query(
    `select m.id, m.tipo, m.archivo, m.prompt, m.creado_en, m.costo_usd, m.segundos, p.nombre as proveedor
       from medios_generados m join proveedores_medios p on p.id = m.proveedor_id
      where m.id = $1 and m.estado = 'ok' and m.archivo is not null`,
    [id],
  );
  const g = gen[0];
  if (!g) throw new ErrorApi(404, "NO_EXISTE", "Ese elemento no está en la Biblioteca.");
  const { rows } = await piezas(`p.id = (select pieza_id from medios_generados where id = $1)`);
  return {
    id: g.id, clase: "generado", origen: "generado", tipo: g.tipo, nombre: g.prompt, categoria: null,
    archivo: g.archivo, miniatura: null, nota: null, fecha: g.creado_en.toISOString(), archivada: false,
    proveedor: g.proveedor, costo_usd: aNumero(g.costo_usd), segundos: g.segundos, piezas: rows,
  };
}

/** PATCH { archivada }: solo referencias. Archivada = activa false (HU-22 CA2). */
export async function archivar(db: pg.Pool, id: string, cuerpo: Record<string, unknown>): Promise<{ id: string; archivada: boolean }> {
  if (typeof cuerpo.archivada !== "boolean") throw new ErrorApi(400, "DATOS_INVALIDOS", "Indica archivada: true o false.");
  if (!UUID.test(id)) throw new ErrorApi(404, "NO_EXISTE", "Ese elemento no está en la Biblioteca.");
  const { rowCount } = await db.query(`update referencias_marca set activa = $2 where id = $1`, [id, !cuerpo.archivada]);
  if (!rowCount) {
    const { rowCount: generado } = await db.query(`select 1 from medios_generados where id = $1`, [id]);
    if (generado) throw new ErrorApi(400, "NO_ARCHIVABLE", "Lo generado no se archiva: ya está en su pieza.");
    throw new ErrorApi(404, "NO_EXISTE", "Ese elemento no está en la Biblioteca.");
  }
  return { id, archivada: cuerpo.archivada };
}

/** HU-21 desde la Biblioteca: «Usar en una pieza nueva» con una foto o imagen del libro de marca. */
export async function usarEnPieza(
  db: pg.Pool,
  marca: Marca,
  id: string,
  cuerpo: Record<string, unknown>,
  lanzar: Lanzar,
  ahora = Date.now(),
): Promise<{ id: string; pieza_en_camino: true }> {
  if (!UUID.test(id)) throw new ErrorApi(404, "NO_EXISTE", "Ese elemento no está en la Biblioteca.");
  const { rows } = await db.query(`select activa from referencias_marca where id = $1`, [id]);
  if (!rows[0]) throw new ErrorApi(404, "NO_EXISTE", "Solo se puede usar una foto o una imagen del libro de marca.");
  if (!rows[0].activa) throw new ErrorApi(409, "ARCHIVADA", "Esta imagen está archivada. Desarchívala para usarla.");
  const pedido = await validarTalCual(db, cuerpo, ahora);
  await lanzarPiezaFoto(marca, id, pedido, lanzar);
  return { id, pieza_en_camino: true };
}
