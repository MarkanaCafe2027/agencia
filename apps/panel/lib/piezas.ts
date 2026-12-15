// Piezas desde el panel: Semana (HU-06), aprobar (HU-08), aprobar todo (HU-09), editar (HU-10),
// descartar y recuperar (HU-11), y Reintentar y Pasar a paquete de una pieza con error (HU-24). Cada cambio de estado sigue la tabla de transiciones de las
// reglas técnicas comunes; cualquier otro responde 409 ESTADO_INVALIDO. Cada transición hecha
// desde el panel deja una fila en aprobaciones. `ahora` se recibe para poder probar con fechas fijas.

import { reglasDesdeFilas, revisarTexto, separarHashtags, temasDesdeFilas, unirHashtags, type ReglasEstilo } from "@agencia/estilo";
import type pg from "pg";
import { z } from "zod";
import { avisoFormato, type Contexto, type RedExtra } from "./combinacion";
import { ErrorApi } from "./errores";
import { esFecha, fechaLima, sumarDias } from "./hora";
import { MOTIVO_HORA_VENCIDA, type ResultadoLote } from "./lote";

export const ESTADOS = ["borrador", "aprobada", "publicada", "descartada", "error", "rehaciendo"] as const;
export type Estado = (typeof ESTADOS)[number];
export const REDES = ["instagram", "facebook", "tiktok", "whatsapp", "google_business", "web", "linkedin"] as const;

export type Accion = "aprobar" | "volver_a_borrador" | "descartar" | "recuperar" | "reintentar" | "a_paquete" | "publicada_manual";

/** Transiciones que hace el panel en este bloque. Las del worker y el publicador llegan con sus pasos. */
export const TRANSICIONES: Record<Accion, { desde: Estado[]; hacia: Estado; verbo: string }> = {
  aprobar: { desde: ["borrador"], hacia: "aprobada", verbo: "aprobar" },
  volver_a_borrador: { desde: ["aprobada"], hacia: "borrador", verbo: "volver a borrador" },
  descartar: { desde: ["borrador", "aprobada"], hacia: "descartada", verbo: "descartar" },
  recuperar: { desde: ["descartada"], hacia: "borrador", verbo: "recuperar" },
  // HU-24: el publicador deja la pieza en error; Reintentar la vuelve a aprobada con hora ahora y
  // sale en la siguiente corrida. Pasar a paquete la deja aprobada pero para publicar a mano (D74).
  reintentar: { desde: ["error"], hacia: "aprobada", verbo: "reintentar" },
  a_paquete: { desde: ["error", "aprobada"], hacia: "aprobada", verbo: "pasar a paquete" },
  // HU-25: «Ya lo publiqué» desde Publicar. También desde error: pudo publicarse a mano igual.
  publicada_manual: { desde: ["aprobada", "error"], hacia: "publicada", verbo: "marcar como publicada" },
};
const EDITABLES: Estado[] = ["borrador", "aprobada"];

/** Volver a borrador solo si faltan más de 5 minutos para publicarse. */
export const MARGEN_VOLVER_MS = 5 * 60 * 1000;
export const LIMITE_TEXTO = 2200;
export const LIMITE_TEXTO_GOOGLE = 1500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------- Lectura ----------

async function existe(db: pg.Pool | pg.PoolClient, tabla: string): Promise<boolean> {
  const { rows } = await db.query("select to_regclass($1) is not null as existe", [`public.${tabla}`]);
  return rows[0].existe;
}

/**
 * reglas_estilo si ya existe (Paso 8); si no, los valores iniciales. Más las palabras de los
 * temas vetados activos (HU-19). Igual que el worker.
 */
export async function reglasEstilo(db: pg.Pool | pg.PoolClient): Promise<ReglasEstilo> {
  const base = (await existe(db, "reglas_estilo"))
    ? reglasDesdeFilas((await db.query("select to_jsonb(r) as f from reglas_estilo r")).rows.map((r) => r.f).filter((f) => f.activa !== false))
    : reglasDesdeFilas([]);
  if (!(await existe(db, "temas_vetados"))) return base;
  const { rows } = await db.query("select tema, palabras, activo from temas_vetados where activo");
  return { ...base, temasVetados: temasDesdeFilas(rows) };
}

/** Fallos de estilo del texto guardado (los hashtags van al final del texto, D23). */
export function fallosDe(texto: string | null, reglas: ReglasEstilo): string[] {
  if (!texto) return [];
  const { cuerpo, hashtags } = separarHashtags(texto);
  return revisarTexto(cuerpo, hashtags, reglas).map((f) => f.mensaje);
}

export interface PiezaSemana {
  id: string;
  hora: string;
  red: string;
  handle: string;
  combinacion: string | null;
  estado: Estado;
  resumen: string;
  miniatura_url: string | null;
  alerta: string | null;
}

export interface DiaSemana {
  fecha: string;
  fechas_clave: string[];
  piezas: PiezaSemana[];
}

export interface FiltrosSemana {
  red?: string;
  estado?: string;
}

export function leerFiltros(p: URLSearchParams | Record<string, string | string[] | undefined>): FiltrosSemana {
  const valor = (k: string) => {
    const v = p instanceof URLSearchParams ? p.get(k) : p[k];
    return typeof v === "string" && v ? v : undefined;
  };
  const red = valor("red");
  const estado = valor("estado");
  if (red && !(REDES as readonly string[]).includes(red)) throw new ErrorApi(400, "FILTRO_INVALIDO", `La red "${red}" no existe.`);
  if (estado && !(ESTADOS as readonly string[]).includes(estado)) {
    throw new ErrorApi(400, "FILTRO_INVALIDO", `El estado "${estado}" no existe.`);
  }
  return { red, estado };
}

/** Primera línea del texto, hasta 40 caracteres. */
export function resumen(texto: string | null, idea: string | null): string {
  const linea = (texto || idea || "").split("\n").find((l) => l.trim()) ?? "";
  const t = linea.trim();
  return t.length > 40 ? `${t.slice(0, 39)}…` : t;
}

/** HU-06: 7 días desde `desde`, con sus piezas ordenadas por hora (en Lima) y las fechas clave. */
export async function semana(db: pg.Pool, desde: string, filtros: FiltrosSemana = {}): Promise<{ desde: string; hasta: string; dias: DiaSemana[] }> {
  if (!esFecha(desde)) throw new ErrorApi(400, "FECHA_INVALIDA", "desde debe ser una fecha AAAA-MM-DD.");
  const hasta = sumarDias(desde, 6);
  const reglas = await reglasEstilo(db);

  const { rows } = await db.query(
    `select p.id, p.estado, p.texto, p.idea, p.alerta as alerta_medios, p.combinacion,
            to_char(p.programada_para at time zone 'America/Lima', 'YYYY-MM-DD') as fecha,
            to_char(p.programada_para at time zone 'America/Lima', 'HH24:MI') as hora,
            c.red, c.handle
       from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
      where (p.programada_para at time zone 'America/Lima')::date between $1::date and $2::date
        and ($3::text is null or c.red = $3)
        and ($4::text is null or p.estado = $4)
        and p.vigente -- HU-13: solo la versión vigente de cada cadena (D143)
      order by p.programada_para, p.creada_en`,
    [desde, hasta, filtros.red ?? null, filtros.estado ?? null],
  );

  const fechas = new Map<string, string[]>();
  if (await existe(db, "fechas_clave")) {
    const { rows: f } = await db.query(
      `select fecha::text as fecha, nombre from fechas_clave where fecha between $1::date and $2::date order by relevancia desc, nombre`,
      [desde, hasta],
    );
    for (const r of f) fechas.set(r.fecha, [...(fechas.get(r.fecha) ?? []), r.nombre]);
  }

  const dias: DiaSemana[] = Array.from({ length: 7 }, (_, i) => {
    const fecha = sumarDias(desde, i);
    return { fecha, fechas_clave: fechas.get(fecha) ?? [], piezas: [] };
  });
  for (const r of rows) {
    const dia = dias.find((d) => d.fecha === r.fecha);
    if (!dia) continue;
    const fallos = r.estado === "borrador" || r.estado === "aprobada" ? fallosDe(r.texto, reglas) : [];
    dia.piezas.push({
      id: r.id,
      hora: r.hora,
      red: r.red,
      handle: r.handle,
      combinacion: r.combinacion ?? null,
      estado: r.estado,
      resumen: resumen(r.texto, r.idea),
      miniatura_url: null, // URLs firmadas: con la Biblioteca (bloque E2)
      // Primero lo que falla del texto; si no, lo que dejó el generador de medios (D103).
      alerta: fallos[0] ?? (r.estado === "borrador" || r.estado === "aprobada" ? r.alerta_medios : null) ?? null,
    });
  }
  return { desde, hasta, dias };
}

export interface DetallePieza {
  id: string;
  estado: Estado;
  formato: string;
  red: string;
  handle: string;
  publica_auto: boolean;
  /** HU-07: combinación, motivo, contexto, redes extra y aviso si el formato no encaja en la red. */
  combinacion: string | null;
  motivo: string | null;
  contexto: Contexto | null;
  objetivo: string | null;
  redes_extra: RedExtra[];
  aviso_formato: string | null;
  programada_para: string | null;
  texto: string;
  cuerpo: string;
  hashtags: string[];
  idea: string | null;
  prompt_imagen: string | null;
  guion_video: string | null;
  archivo: string | null;
  /** Publicación: enlace, último error y si va como paquete manual. */
  enlace: string | null;
  error: string | null;
  manual: boolean;
  etiqueta_ia: boolean;
  alertas: string[];
  limite_texto: number;
  redes_activas: { red: string; handle: string }[];
  historial: { accion: string; comentario: string | null; creada_en: string }[];
  /** HU-12 y HU-13 (D143): versión en la cadena, si es la vigente y qué cambió frente a su original. */
  version: number;
  vigente: boolean;
  cambio: string | null;
  /** Alternativas que llegaron y esperan que elijas (de esta pieza como original). */
  alternativas_pendientes: number;
  /** En una alternativa sin elegir: la original con la que se compara. */
  comparar_con: string | null;
  acciones: {
    pedir_alternativas: boolean;
    aprobar: boolean;
    volver_a_borrador: boolean;
    descartar: boolean;
    recuperar: boolean;
    editar: boolean;
    reintentar: boolean;
    a_paquete: boolean;
  };
}

function idValido(id: string) {
  if (!UUID.test(id)) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
}

export async function detallePieza(db: pg.Pool, id: string, ahora: Date = new Date()): Promise<DetallePieza> {
  idValido(id);
  const { rows } = await db.query(
    `select p.*, c.red, c.handle, c.publica_auto
       from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id where p.id = $1`,
    [id],
  );
  const p = rows[0];
  if (!p) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
  const [reglas, redes, historial, pendientes] = await Promise.all([
    reglasEstilo(db),
    db.query(`select distinct on (red) red, handle from cuentas_sociales where activa order by red, handle`),
    db.query(`select accion, comentario, creada_en from aprobaciones where pieza_id = $1 order by creada_en desc`, [id]),
    db.query(`select count(*)::int as n from piezas where pieza_padre_id = $1 and not vigente and estado = 'borrador'`, [id]),
  ]);
  const vigente: boolean = p.vigente ?? true;
  const alternativasPendientes: number = pendientes.rows[0].n;
  const texto: string = p.texto ?? "";
  const { cuerpo, hashtags } = separarHashtags(texto);
  const programada: Date | null = p.programada_para;
  // Una alternativa sin elegir (o descartada al elegir otra) no se toca: se elige en la comparación.
  const puede = (a: Accion) => vigente && TRANSICIONES[a].desde.includes(p.estado);
  return {
    id: p.id,
    estado: p.estado,
    formato: p.formato,
    red: p.red,
    handle: p.handle,
    publica_auto: p.publica_auto,
    combinacion: p.combinacion ?? null,
    motivo: p.motivo ?? null,
    contexto: p.contexto ?? null,
    objetivo: p.objetivo ?? null,
    redes_extra: Array.isArray(p.redes_extra) ? p.redes_extra : [],
    aviso_formato: avisoFormato(p.formato, p.combinacion ?? null, p.red),
    programada_para: programada ? programada.toISOString() : null,
    texto,
    cuerpo,
    hashtags,
    idea: p.idea,
    prompt_imagen: p.prompt_imagen,
    guion_video: p.guion_video,
    archivo: p.archivo,
    enlace: p.enlace,
    error: p.error,
    manual: p.manual,
    etiqueta_ia: p.etiqueta_ia,
    alertas: [...fallosDe(texto, reglas), ...(p.alerta ? [p.alerta] : [])],
    limite_texto: p.red === "google_business" ? LIMITE_TEXTO_GOOGLE : LIMITE_TEXTO,
    redes_activas: redes.rows,
    historial: historial.rows.map((h) => ({ ...h, creada_en: new Date(h.creada_en).toISOString() })),
    version: p.version ?? 1,
    vigente,
    cambio: p.cambio ?? null,
    alternativas_pendientes: alternativasPendientes,
    comparar_con: !vigente && p.estado === "borrador" ? p.pieza_padre_id : null,
    acciones: {
      pedir_alternativas: vigente && p.estado === "borrador" && !alternativasPendientes,
      aprobar: puede("aprobar"),
      volver_a_borrador:
        puede("volver_a_borrador") && !!programada && programada.getTime() - ahora.getTime() > MARGEN_VOLVER_MS,
      descartar: puede("descartar"),
      recuperar: puede("recuperar"),
      editar: vigente && EDITABLES.includes(p.estado),
      reintentar: puede("reintentar"),
      // Solo tiene sentido en las redes que publican solas y si todavía no va a mano.
      a_paquete: puede("a_paquete") && p.publica_auto && !p.manual && ["instagram", "facebook"].includes(p.red),
    },
  };
}

// ---------- Cambios ----------

export async function enTransaccion<T>(db: pg.Pool, trabajo: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await db.connect();
  try {
    await c.query("begin");
    const r = await trabajo(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

interface FilaBloqueada {
  id: string;
  estado: Estado;
  texto: string | null;
  programada_para: Date | null;
  red: string;
  cuenta_social_id: string;
}

async function bloquear(c: pg.PoolClient, id: string): Promise<FilaBloqueada> {
  idValido(id);
  const { rows } = await c.query(
    `select p.id, p.estado, p.texto, p.programada_para, p.cuenta_social_id, p.vigente, c.red
       from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
      where p.id = $1 for update of p`,
    [id],
  );
  if (!rows[0]) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
  if (rows[0].vigente === false) {
    throw new ErrorApi(409, "NO_VIGENTE", "Esta es una alternativa sin elegir o una versión anterior: elígela desde la comparación.");
  }
  return rows[0];
}

function exigirTransicion(p: FilaBloqueada, accion: Accion) {
  const t = TRANSICIONES[accion];
  if (!t.desde.includes(p.estado)) {
    throw new ErrorApi(409, "ESTADO_INVALIDO", `No se puede ${t.verbo} una pieza ${p.estado}.`);
  }
}

export async function registrar(c: pg.PoolClient, id: string, accion: string, comentario: string | null = null) {
  await c.query(`insert into aprobaciones (pieza_id, accion, comentario) values ($1, $2, $3)`, [id, accion, comentario]);
}

export function horaFutura(valor: unknown, ahora: Date): Date {
  const d = typeof valor === "string" ? new Date(valor) : null;
  if (!d || Number.isNaN(d.getTime())) throw new ErrorApi(400, "HORA_INVALIDA", "La hora no es válida.");
  if (d.getTime() <= ahora.getTime()) throw new ErrorApi(400, "HORA_PASADA", "La hora tiene que ser futura.");
  return d;
}

/** HU-08. Si la hora ya pasó, hay que mandar una nueva (`programada_para`). */
export async function aprobar(db: pg.Pool, id: string, cuerpo: { programada_para?: unknown }, ahora: Date = new Date()) {
  await enTransaccion(db, async (c) => {
    const p = await bloquear(c, id);
    exigirTransicion(p, "aprobar");
    // HU-30 CA3: se revisa con las reglas vigentes al momento de aprobar (pudieron cambiar en Ajustes).
    const fallos = fallosDe(p.texto, await reglasEstilo(c));
    if (fallos.length) throw new ErrorApi(400, "ESTILO", `Antes de aprobar, corrige el texto: ${fallos.join(" ")}`);
    let hora = p.programada_para;
    if (cuerpo.programada_para !== undefined) hora = horaFutura(cuerpo.programada_para, ahora);
    else if (!hora || hora.getTime() <= ahora.getTime()) {
      throw new ErrorApi(400, "HORA_VENCIDA", "La hora de esta pieza ya pasó. Elige una hora nueva para aprobarla.");
    }
    await c.query(`update piezas set estado = 'aprobada', programada_para = $2 where id = $1`, [id, hora]);
    await registrar(c, id, "aprobar");
  });
  return detallePieza(db, id, ahora);
}

export async function volverABorrador(db: pg.Pool, id: string, ahora: Date = new Date()) {
  await enTransaccion(db, async (c) => {
    const p = await bloquear(c, id);
    exigirTransicion(p, "volver_a_borrador");
    if (!p.programada_para || p.programada_para.getTime() - ahora.getTime() <= MARGEN_VOLVER_MS) {
      throw new ErrorApi(409, "ESTADO_INVALIDO", "Falta muy poco para publicarse: solo vuelve a borrador hasta 5 minutos antes.");
    }
    await c.query(`update piezas set estado = 'borrador' where id = $1`, [id]);
    await registrar(c, id, "volver_a_borrador");
  });
  return detallePieza(db, id, ahora);
}

/** HU-11. Un motivo de 10 caracteres o más también va a feedback, cuando exista (Paso 9). */
export async function descartar(db: pg.Pool, id: string, cuerpo: { motivo?: unknown }, ahora: Date = new Date()) {
  const motivo = typeof cuerpo.motivo === "string" ? cuerpo.motivo.trim() : "";
  if (cuerpo.motivo !== undefined && typeof cuerpo.motivo !== "string") {
    throw new ErrorApi(400, "MOTIVO_INVALIDO", "El motivo debe ser un texto.");
  }
  if (motivo.length > 1000) throw new ErrorApi(400, "MOTIVO_INVALIDO", "El motivo pasa de 1000 caracteres.");
  await enTransaccion(db, async (c) => {
    const p = await bloquear(c, id);
    exigirTransicion(p, "descartar");
    await c.query(`update piezas set estado = 'descartada' where id = $1`, [id]);
    await registrar(c, id, "descartar", motivo || null);
    if (motivo.length >= 10 && (await existe(c, "feedback"))) {
      await c.query(
        `insert into feedback (pieza_id, texto, cambiar, estado) values ($1, $2, '{todo}', 'listo')`,
        [id, motivo],
      );
    }
  });
  return detallePieza(db, id, ahora);
}

export async function recuperar(db: pg.Pool, id: string, ahora: Date = new Date()) {
  await enTransaccion(db, async (c) => {
    const p = await bloquear(c, id);
    exigirTransicion(p, "recuperar");
    await c.query(`update piezas set estado = 'borrador' where id = $1`, [id]);
    await registrar(c, id, "recuperar");
  });
  return detallePieza(db, id, ahora);
}

/** HU-24: Reintentar. La pieza con error vuelve a aprobada con hora ahora: sale en la siguiente corrida. */
export async function reintentar(db: pg.Pool, id: string, ahora: Date = new Date()) {
  await enTransaccion(db, async (c) => {
    const p = await bloquear(c, id);
    exigirTransicion(p, "reintentar");
    await c.query(`update piezas set estado = 'aprobada', programada_para = $2, error = null where id = $1`, [id, ahora]);
    await registrar(c, id, "reintentar");
  });
  return detallePieza(db, id, ahora);
}

/** HU-24: Pasar a paquete. Queda aprobada para publicar a mano desde Publicar (D2b). */
export async function aPaquete(db: pg.Pool, id: string, ahora: Date = new Date()) {
  await enTransaccion(db, async (c) => {
    const p = await bloquear(c, id);
    exigirTransicion(p, "a_paquete");
    const hora = p.programada_para && p.programada_para.getTime() > ahora.getTime() ? p.programada_para : ahora;
    await c.query(
      `update piezas set estado = 'aprobada', manual = true, error = null, programada_para = $2, aviso_paquete_en = null where id = $1`,
      [id, hora],
    );
    await registrar(c, id, "a_paquete");
  });
  return detallePieza(db, id, ahora);
}

/** HU-25: «Ya lo publiqué», con el enlace de la publicación si se pega (solo https://, si no 400). */
export async function publicadaManual(db: pg.Pool, id: string, cuerpo: { enlace?: unknown }, ahora: Date = new Date()) {
  const enlace = enlaceValido(cuerpo?.enlace);
  await enTransaccion(db, async (c) => {
    const p = await bloquear(c, id);
    exigirTransicion(p, "publicada_manual");
    await c.query(
      `update piezas set estado = 'publicada', publicada_en = $2, enlace = $3, error = null where id = $1`,
      [id, ahora, enlace],
    );
    await registrar(c, id, "publicada_manual", enlace);
  });
  return detallePieza(db, id, ahora);
}

/** Vacío o ausente = sin enlace. Si viene, una URL https:// válida de hasta 2000 letras. */
export function enlaceValido(valor: unknown): string | null {
  if (valor === undefined || valor === null || (typeof valor === "string" && valor.trim() === "")) return null;
  const texto = typeof valor === "string" ? valor.trim() : "";
  let ok = texto.startsWith("https://") && texto.length <= 2000;
  if (ok) {
    try {
      ok = new URL(texto).hostname.includes(".");
    } catch {
      ok = false;
    }
  }
  if (!ok) throw new ErrorApi(400, "ENLACE_INVALIDO", "El enlace tiene que empezar con https://.");
  return texto;
}

/** HU-09: aprueba en una transacción los borradores del rango sin alerta y con hora futura. */
export async function aprobarLote(db: pg.Pool, cuerpo: { desde?: unknown; hasta?: unknown }, ahora: Date = new Date()): Promise<ResultadoLote> {
  const { desde, hasta } = cuerpo;
  if (!esFecha(desde) || !esFecha(hasta) || hasta < desde || sumarDias(desde, 31) < hasta) {
    throw new ErrorApi(400, "RANGO_INVALIDO", "desde y hasta son fechas AAAA-MM-DD, en orden y con 31 días como máximo.");
  }
  return enTransaccion(db, async (c) => {
    const reglas = await reglasEstilo(c);
    const { rows } = await c.query(
      `select id, texto, programada_para, alerta from piezas
        where estado = 'borrador' and vigente
          and (programada_para at time zone 'America/Lima')::date between $1::date and $2::date
        order by programada_para
        for update`,
      [desde, hasta],
    );
    const omitidas: ResultadoLote["omitidas"] = [];
    const aprobar: string[] = [];
    for (const p of rows) {
      const fallos = [...fallosDe(p.texto, reglas), ...(p.alerta ? [p.alerta] : [])];
      if (p.programada_para.getTime() <= ahora.getTime()) omitidas.push({ id: p.id, motivo: MOTIVO_HORA_VENCIDA });
      else if (fallos.length) omitidas.push({ id: p.id, motivo: `alerta: ${fallos[0]}` });
      else aprobar.push(p.id);
    }
    if (aprobar.length) {
      await c.query(`update piezas set estado = 'aprobada' where id = any($1::uuid[])`, [aprobar]);
      await c.query(
        `insert into aprobaciones (pieza_id, accion, comentario) select unnest($1::uuid[]), 'aprobar', 'Aprobar todo'`,
        [aprobar],
      );
    }
    return { aprobadas: aprobar.length, omitidas };
  });
}

const esquemaEdicion = z
  .object({
    texto: z.string().optional(),
    hashtags: z.array(z.string()).optional(),
    red: z.enum(REDES).optional(),
    programada_para: z.string().optional(),
  })
  .strict()
  .refine((o) => Object.keys(o).length > 0, { message: "No llegó ningún cambio." });

/**
 * HU-10. Campos: texto (sin hashtags), hashtags, red y programada_para. Solo en borrador o
 * aprobada; una aprobada vuelve a borrador salvo que solo cambie la hora.
 */
export async function editar(db: pg.Pool, id: string, entrada: unknown, ahora: Date = new Date()) {
  const leido = esquemaEdicion.safeParse(entrada);
  if (!leido.success) {
    throw new ErrorApi(400, "DATOS_INVALIDOS", leido.error.issues.map((i) => i.message).join(" "));
  }
  const cambios = leido.data;

  await enTransaccion(db, async (c) => {
    const p = await bloquear(c, id);
    if (!EDITABLES.includes(p.estado)) {
      throw new ErrorApi(409, "ESTADO_INVALIDO", `No se puede editar una pieza ${p.estado}.`);
    }
    const actual = separarHashtags(p.texto ?? "");
    const cuerpo = (cambios.texto ?? actual.cuerpo).trim();
    const hashtags = (cambios.hashtags ?? actual.hashtags).map((h) => h.trim()).filter(Boolean);
    const texto = unirHashtags(cuerpo, hashtags);
    const cambioTexto = texto !== (p.texto ?? "");

    let cuenta = p.cuenta_social_id;
    let red = p.red;
    if (cambios.red && cambios.red !== p.red) {
      const { rows } = await c.query(
        `select id from cuentas_sociales where red = $1 and activa order by handle limit 1`,
        [cambios.red],
      );
      if (!rows[0]) throw new ErrorApi(400, "RED_INACTIVA", `No hay una cuenta activa de ${cambios.red}.`);
      cuenta = rows[0].id;
      red = cambios.red;
    }
    const cambioRed = cuenta !== p.cuenta_social_id;

    if (cambioTexto || cambioRed) {
      const limite = red === "google_business" ? LIMITE_TEXTO_GOOGLE : LIMITE_TEXTO;
      if (!cuerpo) throw new ErrorApi(400, "TEXTO_VACIO", "El texto no puede quedar vacío.");
      if (texto.length > limite) {
        throw new ErrorApi(400, "TEXTO_LARGO", `El texto tiene ${texto.length} caracteres; el máximo es ${limite}.`);
      }
    }
    if (cambioTexto) {
      const fallos = revisarTexto(cuerpo, hashtags, await reglasEstilo(c));
      if (fallos.length) throw new ErrorApi(400, "ESTILO", fallos.map((f) => f.mensaje).join(" "));
    }

    let hora = p.programada_para;
    if (cambios.programada_para !== undefined) hora = horaFutura(cambios.programada_para, ahora);
    const cambioHora = (hora?.getTime() ?? null) !== (p.programada_para?.getTime() ?? null);

    const estado = p.estado === "aprobada" && (cambioTexto || cambioRed) ? "borrador" : p.estado;
    await c.query(
      `update piezas set texto = $2, cuenta_social_id = $3, programada_para = $4, estado = $5 where id = $1`,
      [id, texto, cuenta, hora, estado],
    );
    const que = [cambioTexto && "texto", cambioRed && `red (${p.red} → ${red})`, cambioHora && "hora"].filter(Boolean);
    await registrar(c, id, "editar", que.length ? `Cambió: ${que.join(", ")}` : "Sin cambios");
  });
  return detallePieza(db, id, ahora);
}

/** Lunes de la semana actual en Lima. */
export function semanaActual(ahora: Date = new Date()): string {
  const hoy = fechaLima(ahora);
  const dia = new Date(`${hoy}T00:00:00Z`).getUTCDay();
  return sumarDias(hoy, dia === 0 ? -6 : 1 - dia);
}
