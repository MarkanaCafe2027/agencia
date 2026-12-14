// HU-33: Registro. Ejecuciones con sus pasos y costos, filtros, totales del mes y CSV.
// El costo de medios de una ejecución suma medios_generados de sus piezas (cuando exista, Paso 8).

import type pg from "pg";
import { ErrorApi } from "./errores";
import { gastoDelMes, tablaExiste, type GastoMes } from "./gasto";
import { esFecha } from "./hora";

export const TIPOS_EJECUCION = ["plan_semanal", "metricas", "respuestas"] as const;
export const ESTADOS_EJECUCION = ["en_curso", "ok", "error"] as const;
export const POR_PAGINA = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FiltrosRegistro {
  desde?: string;
  hasta?: string;
  tipo?: string;
  estado?: string;
  agente?: string;
  pagina: number;
}

export function leerFiltrosRegistro(p: URLSearchParams | Record<string, string | string[] | undefined>): FiltrosRegistro {
  const valor = (k: string) => {
    const v = p instanceof URLSearchParams ? p.get(k) : p[k];
    return typeof v === "string" && v ? v : undefined;
  };
  const f: FiltrosRegistro = {
    desde: valor("desde"),
    hasta: valor("hasta"),
    tipo: valor("tipo"),
    estado: valor("estado"),
    agente: valor("agente"),
    pagina: Number(valor("pagina") ?? 1),
  };
  const invalido = (m: string) => new ErrorApi(400, "FILTRO_INVALIDO", m);
  if (f.desde && !esFecha(f.desde)) throw invalido("desde debe ser una fecha AAAA-MM-DD.");
  if (f.hasta && !esFecha(f.hasta)) throw invalido("hasta debe ser una fecha AAAA-MM-DD.");
  if (f.tipo && !(TIPOS_EJECUCION as readonly string[]).includes(f.tipo)) throw invalido(`El tipo "${f.tipo}" no existe.`);
  if (f.estado && !(ESTADOS_EJECUCION as readonly string[]).includes(f.estado)) throw invalido(`El estado "${f.estado}" no existe.`);
  if (f.agente && !/^[a-z_]{1,40}$/.test(f.agente)) throw invalido("El agente no es válido.");
  if (!Number.isInteger(f.pagina) || f.pagina < 1 || f.pagina > 10000) throw invalido("La página no es válida.");
  return f;
}

/** Condición SQL de los filtros sobre la tabla e (ejecuciones). Los valores van como parámetros. */
function donde(f: FiltrosRegistro, valores: unknown[]): string {
  const partes: string[] = [];
  const agregar = (sql: string, valor: unknown) => {
    valores.push(valor);
    partes.push(sql.replace("?", `$${valores.length}`));
  };
  if (f.desde) agregar(`(e.iniciada_en at time zone 'America/Lima')::date >= ?::date`, f.desde);
  if (f.hasta) agregar(`(e.iniciada_en at time zone 'America/Lima')::date <= ?::date`, f.hasta);
  if (f.tipo) agregar(`e.tipo = ?`, f.tipo);
  if (f.estado) agregar(`e.estado = ?`, f.estado);
  if (f.agente) {
    agregar(
      `exists (select 1 from pasos_ejecucion px join agentes ax on ax.id = px.agente_id where px.ejecucion_id = e.id and ax.clave = ?)`,
      f.agente,
    );
  }
  return partes.length ? `where ${partes.join(" and ")}` : "";
}

async function costoMediosSql(db: pg.Pool): Promise<string> {
  return (await tablaExiste(db, "medios_generados"))
    ? `(select coalesce(sum(mg.costo_usd), 0) from medios_generados mg join piezas p on p.id = mg.pieza_id where p.ejecucion_id = e.id)`
    : `0`;
}

export interface EjecucionRegistro {
  id: string;
  tipo: string;
  estado: string;
  iniciada_en: string;
  terminada_en: string | null;
  duracion_ms: number | null;
  pasos: number;
  costo_modelos_usd: number;
  costo_medios_usd: number;
}

function ejecucionDesde(r: Record<string, unknown>): EjecucionRegistro {
  const inicio = new Date(r.iniciada_en as string);
  const fin = r.terminada_en ? new Date(r.terminada_en as string) : null;
  return {
    id: r.id as string,
    tipo: r.tipo as string,
    estado: r.estado as string,
    iniciada_en: inicio.toISOString(),
    terminada_en: fin ? fin.toISOString() : null,
    duracion_ms: fin ? fin.getTime() - inicio.getTime() : null,
    pasos: Number(r.pasos),
    costo_modelos_usd: Math.round(Number(r.costo_modelos) * 100000) / 100000,
    costo_medios_usd: Math.round(Number(r.costo_medios) * 10000) / 10000,
  };
}

const SELECT_EJECUCION = (medios: string) => `
  select e.id, e.tipo, e.estado, e.iniciada_en, e.terminada_en,
         (select count(*) from pasos_ejecucion pe where pe.ejecucion_id = e.id) as pasos,
         (select coalesce(sum(pe.costo_usd), 0) from pasos_ejecucion pe where pe.ejecucion_id = e.id) as costo_modelos,
         ${medios} as costo_medios
    from ejecuciones e`;

export async function listarRegistro(
  db: pg.Pool,
  f: FiltrosRegistro,
  ahora: Date = new Date(),
): Promise<{ ejecuciones: EjecucionRegistro[]; total: number; pagina: number; por_pagina: number; totales_mes: GastoMes }> {
  const valores: unknown[] = [];
  const filtro = donde(f, valores);
  const medios = await costoMediosSql(db);
  const [filas, total, totales] = await Promise.all([
    db.query(
      `${SELECT_EJECUCION(medios)} ${filtro} order by e.iniciada_en desc limit ${POR_PAGINA} offset ${(f.pagina - 1) * POR_PAGINA}`,
      valores,
    ),
    db.query(`select count(*)::int as n from ejecuciones e ${filtro}`, valores),
    gastoDelMes(db, ahora),
  ]);
  return {
    ejecuciones: filas.rows.map(ejecucionDesde),
    total: total.rows[0].n,
    pagina: f.pagina,
    por_pagina: POR_PAGINA,
    totales_mes: totales,
  };
}

export interface PasoRegistro {
  id: string;
  agente: string;
  agente_nombre: string;
  modelo: string;
  uso_respaldo: boolean;
  estado: string;
  tokens_entrada: number | null;
  tokens_salida: number | null;
  costo_usd: number | null;
  duracion_ms: number | null;
  entrada: string | null;
  salida: string | null;
  error: string | null;
  creado_en: string;
}

const SELECT_PASOS = `
  select pe.id, pe.ejecucion_id, a.clave as agente, a.nombre as agente_nombre, m.model_id as modelo,
         pe.uso_respaldo, pe.estado, pe.tokens_entrada, pe.tokens_salida, pe.costo_usd, pe.duracion_ms,
         pe.entrada, pe.salida, pe.error, pe.creado_en
    from pasos_ejecucion pe
    join agentes a on a.id = pe.agente_id
    join modelos_ia m on m.id = pe.modelo_id`;

function pasoDesde(r: Record<string, unknown>): PasoRegistro {
  return {
    id: r.id as string,
    agente: r.agente as string,
    agente_nombre: r.agente_nombre as string,
    modelo: r.modelo as string,
    uso_respaldo: r.uso_respaldo as boolean,
    estado: r.estado as string,
    tokens_entrada: r.tokens_entrada as number | null,
    tokens_salida: r.tokens_salida as number | null,
    costo_usd: r.costo_usd == null ? null : Number(r.costo_usd),
    duracion_ms: r.duracion_ms as number | null,
    entrada: r.entrada as string | null,
    salida: r.salida as string | null,
    error: r.error as string | null,
    creado_en: new Date(r.creado_en as string).toISOString(),
  };
}

export async function detalleEjecucion(db: pg.Pool, id: string): Promise<EjecucionRegistro & { pasos_detalle: PasoRegistro[] }> {
  if (!UUID.test(id)) throw new ErrorApi(404, "EJECUCION_NO_EXISTE", "Esa ejecución no existe.");
  const medios = await costoMediosSql(db);
  const [e, pasos] = await Promise.all([
    db.query(`${SELECT_EJECUCION(medios)} where e.id = $1`, [id]),
    db.query(`${SELECT_PASOS} where pe.ejecucion_id = $1 order by pe.creado_en, pe.id`, [id]),
  ]);
  if (!e.rows[0]) throw new ErrorApi(404, "EJECUCION_NO_EXISTE", "Esa ejecución no existe.");
  return { ...ejecucionDesde(e.rows[0]), pasos_detalle: pasos.rows.map(pasoDesde) };
}

export const COLUMNAS_CSV = [
  "ejecucion_id",
  "tipo",
  "estado_ejecucion",
  "iniciada_en",
  "paso",
  "agente",
  "modelo",
  "uso_respaldo",
  "estado_paso",
  "tokens_entrada",
  "tokens_salida",
  "costo_usd",
  "duracion_ms",
  "creado_en",
  "error",
  "entrada",
  "salida",
] as const;

/** Celda CSV: comillas cuando hace falta y sin fórmulas (una celda que empieza con = + - @ se abre como texto). */
export function celdaCsv(valor: unknown): string {
  if (valor == null) return "";
  let t = valor instanceof Date ? valor.toISOString() : String(valor);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[",\n\r;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/** HU-33 CA3: una fila por paso, con todas las columnas, para las ejecuciones que cumplen los filtros. */
export async function registroCsv(db: pg.Pool, f: Omit<FiltrosRegistro, "pagina">): Promise<string> {
  const valores: unknown[] = [];
  const filtro = donde({ ...f, pagina: 1 }, valores);
  const { rows } = await db.query(
    `with e as (select e.* from ejecuciones e ${filtro})
     select e.id as ejecucion_id, e.tipo, e.estado as estado_ejecucion, e.iniciada_en,
            row_number() over (partition by e.id order by pe.creado_en, pe.id) as paso,
            a.clave as agente, m.model_id as modelo, pe.uso_respaldo, pe.estado as estado_paso,
            pe.tokens_entrada, pe.tokens_salida, pe.costo_usd, pe.duracion_ms, pe.creado_en,
            pe.error, pe.entrada, pe.salida
       from e
       join pasos_ejecucion pe on pe.ejecucion_id = e.id
       join agentes a on a.id = pe.agente_id
       join modelos_ia m on m.id = pe.modelo_id
      order by e.iniciada_en desc, paso
      limit 50000`,
    valores,
  );
  const lineas = [COLUMNAS_CSV.join(",")];
  for (const r of rows) lineas.push(COLUMNAS_CSV.map((c) => celdaCsv(r[c])).join(","));
  // BOM para que Excel abra bien las tildes.
  return `﻿${lineas.join("\r\n")}\r\n`;
}



/** Para el filtro por agente. */
export async function agentesParaFiltro(db: pg.Pool): Promise<{ clave: string; nombre: string }[]> {
  return (await db.query(`select clave, nombre from agentes order by rol desc, nombre`)).rows;
}

export const NOMBRE_TIPO: Record<string, string> = {
  plan_semanal: "Plan semanal",
  metricas: "Métricas",
  respuestas: "Respuestas",
};

export const NOMBRE_ESTADO_EJECUCION: Record<string, string> = {
  en_curso: "En curso",
  ok: "Terminada",
  error: "Con error",
};
