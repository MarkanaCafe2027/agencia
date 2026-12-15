// HU-27: Resultados. Piezas publicadas en el período con sus últimas métricas, totales contra el
// período anterior y agrupaciones por red, combinación, tipo de contexto y hora del día (D88).
// Combinación y contexto son columnas del Paso 9: mientras no existan, esas agrupaciones son null.

import type pg from "pg";
import { ErrorApi } from "./errores";
import { esFecha, fechaLima, sumarDias } from "./hora";

export const PERIODOS = [7, 30, 90] as const;
export type Periodo = (typeof PERIODOS)[number];
export const METRICAS = ["alcance", "reproducciones", "guardados", "compartidos", "comentarios", "clics", "mensajes"] as const;
export type Metrica = (typeof METRICAS)[number];
export const NOMBRE_METRICA: Record<Metrica, string> = {
  alcance: "Alcance",
  reproducciones: "Reproducciones",
  guardados: "Guardados",
  compartidos: "Compartidos",
  comentarios: "Comentarios",
  clics: "Clics",
  mensajes: "Mensajes",
};
const MAX_DIAS = 366;

export interface Rango {
  desde: string;
  hasta: string;
}

/** Período de N días que termina hoy (Lima). */
export function rangoDePeriodo(periodo: Periodo, ahora: Date = new Date()): Rango {
  const hasta = fechaLima(ahora);
  return { desde: sumarDias(hasta, -(periodo - 1)), hasta };
}

export function esPeriodo(v: unknown): v is Periodo {
  return PERIODOS.includes(Number(v) as Periodo);
}

/** desde y hasta de la consulta; por defecto, los últimos 30 días. */
export function leerRango(params: URLSearchParams, ahora: Date = new Date()): Rango {
  const p = params.get("periodo");
  if (p !== null && !params.has("desde")) {
    if (!esPeriodo(p)) throw new ErrorApi(400, "PERIODO_INVALIDO", "El período es 7, 30 o 90 días.");
    return rangoDePeriodo(Number(p) as Periodo, ahora);
  }
  const porDefecto = rangoDePeriodo(30, ahora);
  const desde = params.get("desde") ?? porDefecto.desde;
  const hasta = params.get("hasta") ?? porDefecto.hasta;
  if (!esFecha(desde) || !esFecha(hasta) || hasta < desde || sumarDias(desde, MAX_DIAS - 1) < hasta) {
    throw new ErrorApi(400, "RANGO_INVALIDO", `desde y hasta son fechas AAAA-MM-DD, en orden y con ${MAX_DIAS} días como máximo.`);
  }
  return { desde, hasta };
}

/** El período del mismo largo que termina justo antes. */
export function rangoAnterior({ desde, hasta }: Rango): Rango {
  const dias = Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000) + 1;
  return { desde: sumarDias(desde, -dias), hasta: sumarDias(desde, -1) };
}

export type Valores = Record<Metrica, number | null>;

export interface PiezaResultado extends Valores {
  id: string;
  publicada_en: string;
  red: string;
  formato: string;
  resumen: string;
  enlace: string | null;
  combinacion: string | null;
  contexto: string | null;
  /** Publicada a mano o todavía sin medir: no tiene números. */
  sin_metricas: boolean;
}

export interface Grupo {
  clave: string;
  piezas: number;
  /** Piezas con números (las que entran al promedio). */
  medidas: number;
  alcance: number;
  alcance_promedio: number | null;
}

export interface Totales extends Valores {
  piezas: number;
}

export interface Resultados extends Rango {
  anterior: Rango;
  totales: Totales;
  totales_anterior: Totales;
  /** % de cambio contra el período anterior; null si antes era 0 o no había datos. */
  variacion: Record<keyof Totales, number | null>;
  por_red: Grupo[];
  por_combinacion: Grupo[] | null;
  por_contexto: Grupo[] | null;
  por_hora: Grupo[];
  piezas: PiezaResultado[];
}

async function columnas(db: pg.Pool): Promise<Set<string>> {
  const { rows } = await db.query(
    `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'piezas'`,
  );
  return new Set(rows.map((r) => r.column_name));
}

async function piezasDelRango(db: pg.Pool, rango: Rango, cols: Set<string>): Promise<PiezaResultado[]> {
  const combinacion = cols.has("combinacion") ? "p.combinacion" : "null::text";
  const contexto = cols.has("contexto") ? "coalesce(p.contexto->>'tipo', null)" : "null::text";
  const { rows } = await db.query(
    `select p.id, p.publicada_en, c.red, p.formato, left(coalesce(p.texto, p.idea, ''), 120) as resumen, p.enlace,
            ${combinacion} as combinacion, ${contexto} as contexto,
            m.alcance, m.reproducciones, m.guardados, m.compartidos, m.comentarios, m.clics, m.mensajes
       from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
       left join lateral (select * from metricas where pieza_id = p.id order by fecha desc limit 1) m on true
      where p.estado = 'publicada'
        and p.publicada_en >= ($1::date::timestamp at time zone 'America/Lima')
        and p.publicada_en < (($2::date + 1)::timestamp at time zone 'America/Lima')
      order by p.publicada_en desc, p.id`,
    [rango.desde, rango.hasta],
  );
  return rows.map((r) => {
    const valores = Object.fromEntries(METRICAS.map((k) => [k, r[k]])) as Valores;
    return {
      id: r.id,
      publicada_en: r.publicada_en.toISOString(),
      red: r.red,
      formato: r.formato,
      resumen: r.resumen.split("\n")[0],
      enlace: r.enlace,
      combinacion: r.combinacion,
      contexto: r.contexto,
      ...valores,
      sin_metricas: METRICAS.every((k) => valores[k] === null),
    };
  });
}

export function totalizar(piezas: PiezaResultado[]): Totales {
  const t = { piezas: piezas.length } as Totales;
  for (const k of METRICAS) {
    const con = piezas.filter((p) => p[k] !== null);
    t[k] = con.length ? con.reduce((s, p) => s + (p[k] as number), 0) : null;
  }
  return t;
}

export function variacion(actual: number | null, antes: number | null): number | null {
  if (actual === null || antes === null || antes === 0) return null;
  return Math.round(((actual - antes) / antes) * 1000) / 10;
}

export function agrupar(piezas: PiezaResultado[], clave: (p: PiezaResultado) => string | null): Grupo[] {
  const grupos = new Map<string, Grupo>();
  for (const p of piezas) {
    const k = clave(p);
    if (k === null) continue;
    const g = grupos.get(k) ?? { clave: k, piezas: 0, medidas: 0, alcance: 0, alcance_promedio: null };
    g.piezas++;
    if (p.alcance !== null) {
      g.medidas++;
      g.alcance += p.alcance;
    }
    grupos.set(k, g);
  }
  return [...grupos.values()].map((g) => ({ ...g, alcance_promedio: g.medidas ? Math.round(g.alcance / g.medidas) : null }));
}

/** Hora del día en Lima (0-23). */
const horaLima = (iso: string) => (new Date(iso).getUTCHours() + 24 - 5) % 24;

export async function resultados(db: pg.Pool, rango: Rango): Promise<Resultados> {
  const cols = await columnas(db);
  const anterior = rangoAnterior(rango);
  const [piezas, previas] = await Promise.all([piezasDelRango(db, rango, cols), piezasDelRango(db, anterior, cols)]);
  const totales = totalizar(piezas);
  const totales_anterior = totalizar(previas);
  const claves = ["piezas", ...METRICAS] as (keyof Totales)[];
  const porAlcance = (a: Grupo, b: Grupo) => b.alcance - a.alcance || b.piezas - a.piezas || a.clave.localeCompare(b.clave);
  const porPromedio = (a: Grupo, b: Grupo) => (b.alcance_promedio ?? -1) - (a.alcance_promedio ?? -1) || a.clave.localeCompare(b.clave);
  return {
    ...rango,
    anterior,
    totales,
    totales_anterior,
    variacion: Object.fromEntries(claves.map((k) => [k, variacion(totales[k], totales_anterior[k])])) as Resultados["variacion"],
    por_red: agrupar(piezas, (p) => p.red).sort(porAlcance),
    por_combinacion: cols.has("combinacion") ? agrupar(piezas, (p) => p.combinacion).sort(porPromedio) : null,
    por_contexto: cols.has("contexto") ? agrupar(piezas, (p) => p.contexto).sort(porPromedio) : null,
    por_hora: agrupar(piezas, (p) => String(horaLima(p.publicada_en)).padStart(2, "0")).sort((a, b) => a.clave.localeCompare(b.clave)),
    piezas,
  };
}

// ---------- Reporte del Analista ----------

export interface Destacada {
  pieza_id: string;
  por_que: string;
  /** Resumen de la pieza, si todavía existe. */
  resumen: string | null;
  red: string | null;
}

export interface ReporteAnalista {
  ejecucion_id: string;
  creado_en: string;
  semana: Rango | null;
  piezas_analizadas: number | null;
  mejores: Destacada[];
  peores: Destacada[];
  aprendizajes: string[];
  cambios_proxima_semana: string[];
  confianza: "alta" | "media" | "baja" | null;
  /** Si la salida no es el JSON esperado (reportes anteriores a D2c), el texto tal cual. */
  texto: string | null;
}

const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** El último reporte del Analista que terminó bien, o null si todavía no hay. */
export async function ultimoReporte(db: pg.Pool): Promise<ReporteAnalista | null> {
  const { rows } = await db.query(
    `select p.ejecucion_id, p.salida, p.actualizado_en
       from pasos_ejecucion p join agentes a on a.id = p.agente_id
      where a.clave = 'analista' and p.estado = 'ok' and p.salida is not null
      order by p.actualizado_en desc limit 1`,
  );
  const fila = rows[0];
  if (!fila) return null;
  const base: ReporteAnalista = {
    ejecucion_id: fila.ejecucion_id,
    creado_en: fila.actualizado_en.toISOString(),
    semana: null,
    piezas_analizadas: null,
    mejores: [],
    peores: [],
    aprendizajes: [],
    cambios_proxima_semana: [],
    confianza: null,
    texto: null,
  };
  let r: Record<string, unknown>;
  try {
    r = JSON.parse(fila.salida);
    if (!r || typeof r !== "object" || Array.isArray(r)) throw new Error();
  } catch {
    return { ...base, texto: fila.salida };
  }
  const destacadas = (v: unknown) =>
    (Array.isArray(v) ? v : []).filter(
      (x): x is { pieza_id: string; por_que: string } => typeof x?.pieza_id === "string" && typeof x?.por_que === "string",
    );
  const mejores = destacadas(r.mejores);
  const peores = destacadas(r.peores);
  const ids = [...mejores, ...peores].map((d) => d.pieza_id).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  const { rows: piezas } = ids.length
    ? await db.query(
        `select p.id, c.red, left(coalesce(p.texto, p.idea, ''), 120) as resumen
           from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id where p.id = any($1::uuid[])`,
        [ids],
      )
    : { rows: [] };
  const info = new Map(piezas.map((p) => [p.id, p]));
  const conInfo = (d: { pieza_id: string; por_que: string }): Destacada => ({
    ...d,
    resumen: info.get(d.pieza_id)?.resumen.split("\n")[0] ?? null,
    red: info.get(d.pieza_id)?.red ?? null,
  });
  const semana = r.semana as Rango | undefined;
  return {
    ...base,
    semana: semana && esFecha(semana.desde) && esFecha(semana.hasta) ? { desde: semana.desde, hasta: semana.hasta } : null,
    piezas_analizadas: typeof r.piezas_analizadas === "number" ? r.piezas_analizadas : null,
    mejores: mejores.map(conInfo),
    peores: peores.map(conInfo),
    aprendizajes: lista(r.aprendizajes),
    cambios_proxima_semana: lista(r.cambios_proxima_semana),
    confianza: r.confianza === "alta" || r.confianza === "media" || r.confianza === "baja" ? r.confianza : null,
  };
}
