// HU-12 y HU-13 (Paso 9.4, D143): pedir alternativas de una pieza con un comentario, ver la cadena
// de versiones y elegir. El panel guarda el feedback y lanza la tarea rehacer del worker; el worker
// crea las alternativas con vigente = false hasta que eliges una.

import type pg from "pg";
import { CAMBIABLES, MAX_RONDAS, cambiablesDe, efectivos, type Cambiable, type DatosCosto } from "./alternativas-costo";
import { lanzarDesdeEntorno, type Lanzar } from "./ejecuciones";
import { ErrorApi } from "./errores";
import { gastoDelMes } from "./gasto";
import type { Marca } from "./marcas";
import { enTransaccion, fallosDe, horaFutura, registrar, reglasEstilo } from "./piezas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Igual que el worker (ESPECIALISTAS_DE en src/rehacer.ts): cuántos especialistas corre cada cosa. */
const ESPECIALISTAS: Record<Cambiable, number> = { texto: 1, imagen: 1, video: 4, audio: 2, formato: 4, red: 2, horario: 1 };
const COSTO_LLAMADA_DEFECTO = 0.01;

function idValido(id: string) {
  if (!UUID.test(id)) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
}

const json = (v: unknown): Record<string, any> => {
  if (!v) return {};
  try {
    const o = typeof v === "string" ? JSON.parse(v) : v;
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch {
    return {};
  }
};

/** La cadena de una pieza: sus antecesoras (pieza_padre_id) hasta la raíz. */
const ANTECESORAS = `with recursive cadena as (
    select id, pieza_padre_id from piezas where id = $1
    union all
    select p.id, p.pieza_padre_id from piezas p join cadena c on p.id = c.pieza_padre_id
  )`;

/** Rondas ya pedidas sobre la pieza y sus antecesoras (el motivo de Descartar no cuenta, D143). */
async function rondasUsadas(db: pg.Pool | pg.PoolClient, id: string): Promise<number> {
  const { rows } = await db.query(
    `${ANTECESORAS} select count(*)::int as n from feedback where pieza_id in (select id from cadena) and ejecucion_id is not null`,
    [id],
  );
  return rows[0].n;
}

export interface DatosFeedback {
  ronda: number;
  max_rondas: number;
  /** Por qué no se puede pedir ahora (máximo de rondas, otro estado o alternativas sin elegir). */
  bloqueo: { codigo: string; mensaje: string } | null;
  costo: DatosCosto;
}

/** GET /feedback: lo que el formulario necesita (ronda, casillas que aplican y precios). */
export async function datosFeedback(db: pg.Pool, id: string): Promise<DatosFeedback> {
  idValido(id);
  const { rows } = await db.query(
    `select estado, vigente, combinacion, modo_fuente, prompt_imagen, guion_video from piezas where id = $1`,
    [id],
  );
  const p = rows[0];
  if (!p) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
  const [usadas, bloqueo, costo] = await Promise.all([rondasUsadas(db, id), bloqueoDe(db, id, p), datosCosto(db, p)]);
  return { ronda: usadas + 1, max_rondas: MAX_RONDAS, bloqueo, costo };
}

async function bloqueoDe(db: pg.Pool | pg.PoolClient, id: string, p: { estado: string; vigente: boolean }): Promise<DatosFeedback["bloqueo"]> {
  if (!p.vigente) return { codigo: "NO_VIGENTE", mensaje: "Esta versión no es la vigente: elige primero en la comparación." };
  if (p.estado === "aprobada") return { codigo: "ESTADO_INVALIDO", mensaje: "Está aprobada: primero vuelve a borrador." };
  if (p.estado === "rehaciendo") return { codigo: "EN_CURSO", mensaje: "Ya se están preparando alternativas de esta pieza." };
  if (p.estado !== "borrador") return { codigo: "ESTADO_INVALIDO", mensaje: `No se piden alternativas de una pieza ${p.estado}.` };
  const { rows } = await db.query(
    `select count(*)::int as n from piezas where pieza_padre_id = $1 and not vigente and estado = 'borrador'`,
    [id],
  );
  if (rows[0].n) return { codigo: "ALTERNATIVAS_PENDIENTES", mensaje: "Ya llegaron alternativas: elige una antes de pedir otra ronda." };
  if ((await rondasUsadas(db, id)) >= MAX_RONDAS) {
    return { codigo: "MAX_RONDAS", mensaje: "Ya pediste 3 rondas. Edítala a mano o descártala" };
  }
  return null;
}

async function datosCosto(
  db: pg.Pool,
  p: { combinacion: string | null; modo_fuente: string | null; prompt_imagen: unknown; guion_video: unknown },
): Promise<DatosCosto> {
  const arte = json(p.prompt_imagen);
  const g = json(p.guion_video);
  const prompts = Array.isArray(arte.prompts) ? arte.prompts.filter((x: any) => x?.prompt).length : 0;
  const escenas = Array.isArray(g.guion?.escenas) ? g.guion.escenas : [];
  const segundos = Math.min(15, escenas.reduce((s: number, e: any) => s + (Number(e?.segundos) > 0 ? Number(e.segundos) : 5), 0) || 10);
  const lineas = Array.isArray(g.audio?.lineas) ? g.audio.lineas : [];
  const caracteres = g.audio?.modo === "solo_musica" ? 0 : lineas.reduce((s: number, l: any) => s + String(l?.texto ?? "").length, 0);

  const [llamada, precios] = await Promise.all([
    db.query(
      `select avg(costo_usd)::float8 as c from pasos_ejecucion where costo_usd > 0 and creado_en >= now() - interval '30 days'`,
    ),
    // El precio del proveedor principal de cada tipo, solo si está encendido (apagado = no gasta).
    db.query(
      `select m.tipo, coalesce(p.costo_unidad_usd, 0)::float8 as costo, m.habilitado
         from medios_config m join proveedores_medios p on p.id = m.proveedor_id`,
    ),
  ]);
  const precio = (tipo: string) => {
    const f = precios.rows.find((r) => r.tipo === tipo);
    return f?.habilitado ? f.costo : 0;
  };
  return {
    combinacion: p.combinacion,
    cambiables: cambiablesDe(p.combinacion, p.modo_fuente),
    imagenes: Math.max(1, p.combinacion === "texto_carrusel" ? Math.min(prompts, 10) : 1),
    segundos_video: segundos,
    caracteres_voz: caracteres,
    precios: {
      llamada: llamada.rows[0].c ?? COSTO_LLAMADA_DEFECTO,
      imagen: precio("imagen"),
      video_segundo: precio("video"),
      voz_caracter: precio("voz"),
      musica_pista: precio("musica"),
    },
    especialistas: ESPECIALISTAS,
  };
}

export interface PedidoAlternativas {
  feedback_id: string;
  ejecucion_id: string;
  ronda: number;
}

function leerPedido(cuerpo: Record<string, unknown>, cambiables: Cambiable[]) {
  const texto = typeof cuerpo.texto === "string" ? cuerpo.texto.trim() : "";
  if (texto.length < 10 || texto.length > 1000) {
    throw new ErrorApi(400, "TEXTO_INVALIDO", "Cuéntanos qué no te gustó en 10 a 1,000 caracteres.");
  }
  const cambiar = cuerpo.cambiar ?? [];
  if (!Array.isArray(cambiar) || cambiar.some((c) => typeof c !== "string" || !(CAMBIABLES as readonly string[]).includes(c))) {
    throw new ErrorApi(400, "CAMBIAR_INVALIDO", `Qué cambiar va dentro de: ${CAMBIABLES.join(", ")}.`);
  }
  const noAplica = cambiar.filter((c) => !cambiables.includes(c as Cambiable));
  if (noAplica.length) throw new ErrorApi(400, "CAMBIAR_INVALIDO", `En esta pieza no se puede cambiar: ${noAplica.join(", ")}.`);
  const alternativas = cuerpo.alternativas ?? 2;
  if (!Number.isInteger(alternativas) || (alternativas as number) < 1 || (alternativas as number) > 3) {
    throw new ErrorApi(400, "ALTERNATIVAS_INVALIDAS", "Pide 1, 2 o 3 alternativas.");
  }
  return { texto, cambiar: [...new Set(cambiar as Cambiable[])], alternativas: alternativas as number };
}

/**
 * POST /feedback (HU-12). En una transacción: valida, calcula la ronda, guarda el feedback con su
 * ejecución y deja la pieza en «rehaciendo». Después lanza el rehacer; si no se puede, deshace.
 */
export async function pedirAlternativas(
  db: pg.Pool,
  marca: Marca,
  id: string,
  cuerpo: Record<string, unknown>,
  lanzar: Lanzar = lanzarDesdeEntorno,
): Promise<PedidoAlternativas> {
  idValido(id);
  const r = await enTransaccion(db, async (c) => {
    const { rows } = await c.query(`select id, estado, vigente, combinacion, modo_fuente from piezas where id = $1 for update`, [id]);
    const p = rows[0];
    if (!p) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
    const cambiables = cambiablesDe(p.combinacion, p.modo_fuente);
    const pedido = leerPedido(cuerpo, cambiables);
    const bloqueo = await bloqueoDe(c, id, p);
    if (bloqueo) throw new ErrorApi(409, bloqueo.codigo, bloqueo.mensaje);
    const ronda = (await rondasUsadas(c, id)) + 1;

    // HU-12: con el límite de gasto de medios alcanzado no se piden imagen, video ni audio.
    const medios = efectivos(pedido.cambiar, cambiables).filter((x) => x === "imagen" || x === "video" || x === "audio");
    if (medios.length) {
      const gasto = await gastoDelMes(db);
      if (gasto.limite_medios_usd !== null && gasto.medios_usd >= gasto.limite_medios_usd) {
        throw new ErrorApi(409, "LIMITE_GASTO", "Se alcanzó el límite de gasto de medios del mes: pide solo texto, formato, red u horario.");
      }
    }

    const { rows: e } = await c.query(`insert into ejecuciones (tipo, estado) values ('rehacer', 'en_curso') returning id`);
    const { rows: f } = await c.query(
      `insert into feedback (pieza_id, ejecucion_id, texto, cambiar, alternativas, ronda) values ($1, $2, $3, $4, $5, $6) returning id`,
      [id, e[0].id, pedido.texto, pedido.cambiar.length ? pedido.cambiar : ["todo"], pedido.alternativas, ronda],
    );
    await c.query(`update piezas set estado = 'rehaciendo' where id = $1`, [id]);
    await registrar(c, id, "pedir_version", pedido.texto);
    return { feedback_id: f[0].id as string, ejecucion_id: e[0].id as string, ronda };
  });

  try {
    await lanzar(marca, "rehacer", { FEEDBACK_ID: r.feedback_id, MODO: "rehacer" });
  } catch (e) {
    console.error("No pude lanzar rehacer:", (e as Error).message);
    await db.query(`update piezas set estado = 'borrador' where id = $1 and estado = 'rehaciendo'`, [id]);
    await db.query(`update feedback set estado = 'error' where id = $1`, [r.feedback_id]);
    await db.query(`update ejecuciones set estado = 'error', terminada_en = now() where id = $1`, [r.ejecucion_id]);
    throw new ErrorApi(500, "LANZAMIENTO_FALLIDO", "No pude pedir las alternativas. Revisa que el worker esté corriendo.");
  }
  return r;
}

export interface Version {
  id: string;
  version: number;
  estado: string;
  vigente: boolean;
  combinacion: string | null;
  formato: string;
  red: string;
  handle: string;
  texto: string;
  cambio: string | null;
  motivo: string | null;
  programada_para: string | null;
  pieza_padre_id: string | null;
}

export interface Ronda {
  ronda: number;
  texto: string;
  cambiar: string[];
  alternativas_pedidas: number;
  estado: string;
  creado_en: string;
  original_id: string;
  alternativas: string[];
}

export interface Versiones {
  raiz_id: string;
  vigente_id: string | null;
  piezas: Version[];
  rondas: Ronda[];
  /** La ronda cuyas alternativas esperan que elijas. */
  pendiente: { original_id: string; alternativas: string[]; ronda: number | null } | null;
}

/** GET /versiones (HU-13): la cadena completa con sus comentarios, en orden. */
export async function versiones(db: pg.Pool, id: string): Promise<Versiones> {
  idValido(id);
  const { rows: raiz } = await db.query(`${ANTECESORAS} select id from cadena where pieza_padre_id is null`, [id]);
  if (!raiz[0]) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
  const raizId: string = raiz[0].id;
  const { rows } = await db.query(
    `with recursive cadena as (
       select id from piezas where id = $1
       union all
       select p.id from piezas p join cadena c on p.pieza_padre_id = c.id
     )
     select p.id, p.version, p.estado, p.vigente, p.combinacion, p.formato, p.texto, p.cambio, p.motivo, p.programada_para,
            p.pieza_padre_id, p.ejecucion_id, c.red, c.handle
       from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
      where p.id in (select id from cadena)
      order by p.version, p.creada_en, p.id`,
    [raizId],
  );
  const piezas: Version[] = rows.map((p) => ({
    id: p.id, version: p.version, estado: p.estado, vigente: p.vigente, combinacion: p.combinacion, formato: p.formato,
    red: p.red, handle: p.handle, texto: p.texto ?? "", cambio: p.cambio, motivo: p.motivo,
    programada_para: p.programada_para ? new Date(p.programada_para).toISOString() : null, pieza_padre_id: p.pieza_padre_id,
  }));
  const { rows: fb } = await db.query(
    `select id, pieza_id, ejecucion_id, texto, cambiar, alternativas, estado, ronda, creado_en
       from feedback where pieza_id = any($1::uuid[]) and ejecucion_id is not null order by creado_en`,
    [piezas.map((p) => p.id)],
  );
  const rondas: Ronda[] = fb.map((f) => ({
    ronda: f.ronda,
    texto: f.texto,
    cambiar: f.cambiar,
    alternativas_pedidas: f.alternativas,
    estado: f.estado,
    creado_en: new Date(f.creado_en).toISOString(),
    original_id: f.pieza_id,
    alternativas: rows.filter((p) => p.pieza_padre_id === f.pieza_id && p.ejecucion_id === f.ejecucion_id).map((p) => p.id),
  }));
  const vigente = piezas.find((p) => p.vigente) ?? null;
  let pendiente: Versiones["pendiente"] = null;
  if (vigente) {
    const alts = piezas.filter((p) => p.pieza_padre_id === vigente.id && !p.vigente && p.estado === "borrador").map((p) => p.id);
    if (alts.length) {
      const ronda = [...rondas].reverse().find((r) => r.original_id === vigente.id)?.ronda ?? null;
      pendiente = { original_id: vigente.id, alternativas: alts, ronda };
    }
  }
  return { raiz_id: raizId, vigente_id: vigente?.id ?? null, piezas, rondas, pendiente };
}

/**
 * POST /elegir (HU-13). `id` es la original de la ronda; `alternativa_id` puede ser ella misma. La
 * elegida queda vigente (en borrador, o aprobada con su fila en aprobaciones); la original y las
 * demás alternativas de la ronda pasan a descartada.
 */
export async function elegir(db: pg.Pool, id: string, cuerpo: Record<string, unknown>, ahora: Date = new Date()) {
  idValido(id);
  const elegida = cuerpo.alternativa_id;
  if (typeof elegida !== "string" || !UUID.test(elegida)) {
    throw new ErrorApi(400, "DATOS_INVALIDOS", "Falta alternativa_id.");
  }
  const aprobar = cuerpo.aprobar === true;
  if (cuerpo.aprobar !== undefined && typeof cuerpo.aprobar !== "boolean") {
    throw new ErrorApi(400, "DATOS_INVALIDOS", "aprobar es true o false.");
  }
  return enTransaccion(db, async (c) => {
    const { rows } = await c.query(
      `select id, estado, vigente, texto, programada_para, pieza_padre_id from piezas
        where id = $1 or (pieza_padre_id = $1 and not vigente and estado = 'borrador')
        for update`,
      [id],
    );
    const original = rows.find((r) => r.id === id);
    if (!original) throw new ErrorApi(404, "PIEZA_NO_EXISTE", "Esa pieza no existe.");
    if (!original.vigente) throw new ErrorApi(409, "NO_VIGENTE", "Esa pieza ya no es la vigente de su cadena.");
    if (original.estado === "rehaciendo") throw new ErrorApi(409, "EN_CURSO", "Las alternativas todavía se están preparando.");
    if (rows.length < 2) throw new ErrorApi(409, "SIN_ALTERNATIVAS", "Esta pieza no tiene alternativas por elegir.");
    const e = rows.find((r) => r.id === elegida);
    if (!e) throw new ErrorApi(404, "ALTERNATIVA_NO_EXISTE", "Esa alternativa no es de esta pieza o ya se eligió.");

    for (const r of rows.filter((x) => x.id !== elegida)) {
      await c.query(`update piezas set estado = 'descartada', vigente = false where id = $1`, [r.id]);
      await registrar(c, r.id, "descartar", "Elegiste otra versión");
    }
    await c.query(`update piezas set vigente = true where id = $1`, [elegida]);
    let estado: string = e.estado;
    if (aprobar && estado !== "aprobada") {
      const fallos = fallosDe(e.texto, await reglasEstilo(c));
      if (fallos.length) throw new ErrorApi(400, "ESTILO", `Antes de aprobar, corrige el texto: ${fallos.join(" ")}`);
      let hora: Date | null = e.programada_para;
      if (cuerpo.programada_para !== undefined) hora = horaFutura(cuerpo.programada_para, ahora);
      else if (!hora || hora.getTime() <= ahora.getTime()) {
        throw new ErrorApi(400, "HORA_VENCIDA", "La hora de esta pieza ya pasó. Usa la alternativa y apruébala con una hora nueva.");
      }
      await c.query(`update piezas set estado = 'aprobada', programada_para = $2 where id = $1`, [elegida, hora]);
      await registrar(c, elegida, "aprobar", "Elegida entre alternativas");
      estado = "aprobada";
    }
    return { elegida, estado, descartadas: rows.filter((x) => x.id !== elegida).map((x) => x.id as string) };
  });
}
