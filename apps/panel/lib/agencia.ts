// HU-32: datos de la vista Agencia de Marketing. La foto del momento (agentes, la ejecución que se
// mira y sus pasos) se pide al entrar y cada vez que el canal en vivo se reconecta (CA3); los
// eventos de /api/{marca}/eventos la actualizan entre medio. Los pasos traen sus horas para repetir.

import type pg from "pg";
import { ErrorApi } from "./errores";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type EstadoPaso = "pensando" | "ok" | "error";

export interface AgenteVista {
  clave: string;
  nombre: string;
  rol: "orquestador" | "especialista";
  modelo: string;
}

export interface PasoVista {
  id: string;
  agente: string;
  estado: EstadoPaso;
  creado_en: string;
  actualizado_en: string;
}

export interface EjecucionVista {
  id: string;
  tipo: string;
  estado: string;
  iniciada_en: string;
  terminada_en: string | null;
}

export interface FotoAgencia {
  agentes: AgenteVista[];
  /** La ejecución pedida; si no se pidió, la que está en curso o, si no hay, la última. */
  ejecucion: EjecucionVista | null;
  pasos: PasoVista[];
  /** Las últimas ejecuciones, para elegir cuál repetir. */
  recientes: EjecucionVista[];
  ahora: string;
}

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

function ejecucionDesde(r: Record<string, unknown>): EjecucionVista {
  return {
    id: r.id as string,
    tipo: r.tipo as string,
    estado: r.estado as string,
    iniciada_en: iso(r.iniciada_en)!,
    terminada_en: iso(r.terminada_en),
  };
}

export async function fotoAgencia(db: pg.Pool, ejecucionId?: string | null): Promise<FotoAgencia> {
  if (ejecucionId && !UUID.test(ejecucionId)) throw new ErrorApi(404, "EJECUCION_NO_EXISTE", "Esa ejecución no existe.");
  const [agentes, recientes, elegida] = await Promise.all([
    db.query(
      `select a.clave, a.nombre, a.rol, m.model_id as modelo
         from agentes a join agente_config c on c.agente_id = a.id join modelos_ia m on m.id = c.modelo_id
        order by a.rol desc, a.nombre`,
    ),
    db.query(`select id, tipo, estado, iniciada_en, terminada_en from ejecuciones order by iniciada_en desc limit 20`),
    ejecucionId
      ? db.query(`select id, tipo, estado, iniciada_en, terminada_en from ejecuciones where id = $1`, [ejecucionId])
      : db.query(
          `select id, tipo, estado, iniciada_en, terminada_en from ejecuciones
            order by (estado = 'en_curso') desc, iniciada_en desc limit 1`,
        ),
  ]);
  if (ejecucionId && !elegida.rows[0]) throw new ErrorApi(404, "EJECUCION_NO_EXISTE", "Esa ejecución no existe.");
  const ejecucion = elegida.rows[0] ? ejecucionDesde(elegida.rows[0]) : null;
  const pasos = ejecucion
    ? (
        await db.query(
          `select pe.id, a.clave as agente, pe.estado, pe.creado_en, pe.actualizado_en
             from pasos_ejecucion pe join agentes a on a.id = pe.agente_id
            where pe.ejecucion_id = $1 order by pe.creado_en, pe.id`,
          [ejecucion.id],
        )
      ).rows.map((p) => ({ ...p, creado_en: iso(p.creado_en)!, actualizado_en: iso(p.actualizado_en)! }))
    : [];
  return {
    agentes: agentes.rows,
    ejecucion,
    pasos,
    recientes: recientes.rows.map(ejecucionDesde),
    ahora: new Date().toISOString(),
  };
}

export interface DetallePaso {
  id: string;
  ejecucion_id: string;
  agente: string;
  agente_nombre: string;
  modelo: string;
  uso_respaldo: boolean;
  /** Temperatura que el agente tiene configurada ahora (el paso no la guarda). */
  temperatura: number | null;
  estado: EstadoPaso;
  tokens_entrada: number | null;
  tokens_salida: number | null;
  costo_usd: number | null;
  duracion_ms: number | null;
  entrada: string | null;
  salida: string | null;
  resumen: string | null;
  error: string | null;
  creado_en: string;
}

/** Las primeras 280 letras de la salida, cortadas en una palabra. */
export function resumir(texto: string | null, largo = 280): string | null {
  if (!texto) return null;
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (limpio.length <= largo) return limpio;
  const corte = limpio.slice(0, largo);
  const espacio = corte.lastIndexOf(" ");
  return `${corte.slice(0, espacio > largo * 0.6 ? espacio : largo)}…`;
}

/** HU-32: GET /api/{marca}/pasos/{id}. */
export async function detallePaso(db: pg.Pool, id: string): Promise<DetallePaso> {
  if (!UUID.test(id)) throw new ErrorApi(404, "PASO_NO_EXISTE", "Ese paso no existe.");
  const { rows } = await db.query(
    `select pe.id, pe.ejecucion_id, a.clave as agente, a.nombre as agente_nombre, m.model_id as modelo,
            pe.uso_respaldo, c.temperatura, pe.estado, pe.tokens_entrada, pe.tokens_salida, pe.costo_usd,
            pe.duracion_ms, pe.entrada, pe.salida, pe.error, pe.creado_en
       from pasos_ejecucion pe
       join agentes a on a.id = pe.agente_id
       join modelos_ia m on m.id = pe.modelo_id
       left join agente_config c on c.agente_id = a.id
      where pe.id = $1`,
    [id],
  );
  const r = rows[0];
  if (!r) throw new ErrorApi(404, "PASO_NO_EXISTE", "Ese paso no existe.");
  return {
    ...r,
    temperatura: r.temperatura == null ? null : Number(r.temperatura),
    costo_usd: r.costo_usd == null ? null : Number(r.costo_usd),
    resumen: resumir(r.salida),
    creado_en: iso(r.creado_en)!,
  };
}
