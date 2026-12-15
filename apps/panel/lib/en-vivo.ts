// HU-32 y HU-26: canal en vivo. Una conexión dedicada por marca escucha los canales de Postgres
// (pasos, avisos y ejecuciones, que llenan los triggers de 001_esquema.sql, y medios, de
// 019_medios_en_vivo.sql) y reparte cada aviso a
// los navegadores conectados a GET /api/{marca}/eventos. La conexión se abre con el primer
// navegador, se cierra con el último y, si se cae, se vuelve a abrir sola.

import pg from "pg";
import { configuracionDb } from "./db";
import type { Marca } from "./marcas";
import { medioDesde, type MedioVista } from "./agencia";

/** Así se ve la conexión en pg_stat_activity. */
export const NOMBRE_CONEXION = "panel-en-vivo";

export const CANALES = ["pasos", "avisos", "ejecuciones", "medios"] as const;
type Canal = (typeof CANALES)[number];

export type EventoEnVivo =
  | { tipo: "paso"; datos: { id: string; agente: string; estado: string; ejecucion_id: string } }
  | { tipo: "aviso"; datos: { id: string; tipo: string } }
  | { tipo: "ejecucion"; datos: { id: string; tipo: string; estado: string } }
  | { tipo: "medio"; datos: MedioVista & { ejecucion_id: string | null } };

type Oyente = (e: EventoEnVivo) => void;

class Escucha {
  private oyentes = new Set<Oyente>();
  private cliente: pg.Client | null = null;
  private conectando: Promise<void> | null = null;
  private agentes = new Map<string, string>(); // agente_id → clave
  private reintento: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly marca: Marca) {}

  get cantidad() {
    return this.oyentes.size;
  }

  /** Suscribe y espera a que la conexión escuche (así no se pierde un evento justo después). */
  async suscribir(oyente: Oyente): Promise<() => void> {
    this.oyentes.add(oyente);
    try {
      await this.abrir();
    } catch (e) {
      this.oyentes.delete(oyente);
      throw e;
    }
    return () => {
      this.oyentes.delete(oyente);
      if (!this.oyentes.size) void this.cerrar();
    };
  }

  private abrir(): Promise<void> {
    if (this.cliente) return Promise.resolve();
    this.conectando ??= (async () => {
      const cliente = new pg.Client({ ...configuracionDb(this.marca), application_name: NOMBRE_CONEXION });
      cliente.on("notification", (n) => void this.repartir(n.channel as Canal, n.payload));
      cliente.on("error", (e) => this.caida(cliente, e));
      try {
        await cliente.connect();
        for (const c of CANALES) await cliente.query(`listen ${c}`);
        const { rows } = await cliente.query("select id, clave from agentes");
        this.agentes = new Map(rows.map((r) => [r.id, r.clave]));
        this.cliente = cliente;
      } catch (e) {
        await cliente.end().catch(() => {});
        throw e;
      } finally {
        this.conectando = null;
      }
    })();
    return this.conectando;
  }

  private caida(cliente: pg.Client, e: Error) {
    if (this.cliente !== cliente) return;
    console.error(`Canal en vivo de ${this.marca}: se cayó la conexión (${e.message}). Reintento en 3 s.`);
    this.cliente = null;
    void cliente.end().catch(() => {});
    if (this.oyentes.size && !this.reintento) {
      this.reintento = setTimeout(() => {
        this.reintento = null;
        if (this.oyentes.size) this.abrir().catch((err) => this.caida(cliente, err));
      }, 3000);
    }
  }

  private async cerrar() {
    if (this.reintento) clearTimeout(this.reintento);
    this.reintento = null;
    await this.conectando?.catch(() => {});
    if (this.oyentes.size) return; // alguien volvió a entrar mientras se abría
    const c = this.cliente;
    this.cliente = null;
    await c?.end().catch(() => {});
  }

  private async repartir(canal: Canal, payload?: string) {
    let datos: Record<string, any>;
    try {
      datos = JSON.parse(payload ?? "");
    } catch {
      return;
    }
    let evento: EventoEnVivo;
    if (canal === "pasos") {
      let agente = this.agentes.get(datos.agente_id);
      if (!agente && this.cliente) {
        const { rows } = await this.cliente.query("select clave from agentes where id = $1", [datos.agente_id]);
        agente = rows[0]?.clave;
        if (agente) this.agentes.set(datos.agente_id, agente);
      }
      if (!agente) return;
      evento = { tipo: "paso", datos: { id: datos.id, agente, estado: datos.estado, ejecucion_id: datos.ejecucion_id } };
    } else if (canal === "medios") {
      evento = { tipo: "medio", datos: { ...medioDesde(datos), ejecucion_id: datos.ejecucion_id ?? null } };
    } else if (canal === "avisos") {
      evento = { tipo: "aviso", datos: { id: datos.id, tipo: datos.tipo } };
    } else {
      evento = { tipo: "ejecucion", datos: { id: datos.id, tipo: datos.tipo, estado: datos.estado } };
    }
    for (const o of this.oyentes) {
      try {
        o(evento);
      } catch {
        // Un navegador que ya se fue no detiene a los demás.
      }
    }
  }
}

const globales = globalThis as unknown as { escuchasEnVivo?: Map<Marca, Escucha> };
const escuchas = (globales.escuchasEnVivo ??= new Map<Marca, Escucha>());

/** La escucha de una marca. Cada marca tiene la suya, con su propio usuario de base: nunca se mezclan. */
export function escuchaDe(marca: Marca): Escucha {
  let e = escuchas.get(marca);
  if (!e) {
    e = new Escucha(marca);
    escuchas.set(marca, e);
  }
  return e;
}

/** Mensaje de vida cada 25 s (Cloud Run y los proxies cortan conexiones mudas). */
export const PING_MS = 25_000;

/** Cada conexión SSE se cierra sola a los 55 minutos (Cloud Run corta a los 60) y el navegador
 *  reconecta. EVENTOS_DURACION_MS lo acorta en las pruebas. */
export function duracionMaxima(): number {
  const v = Number(process.env.EVENTOS_DURACION_MS);
  return Number.isFinite(v) && v >= 1000 ? v : 55 * 60_000;
}

const cifrar = new TextEncoder();

/** Arma el flujo SSE de una marca: retry, un "hola", los eventos, un ping y el cierre por duración. */
export async function flujoEventos(marca: Marca, señal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  let quitar: (() => void) | null = null;
  let ping: ReturnType<typeof setInterval> | null = null;
  let fin: ReturnType<typeof setTimeout> | null = null;
  let cerrado = false;
  let control!: ReadableStreamDefaultController<Uint8Array>;

  const enviar = (texto: string) => {
    if (cerrado) return;
    try {
      control.enqueue(cifrar.encode(texto));
    } catch {
      terminar();
    }
  };
  const terminar = () => {
    if (cerrado) return;
    cerrado = true;
    quitar?.();
    if (ping) clearInterval(ping);
    if (fin) clearTimeout(fin);
    try {
      control.close();
    } catch {
      // ya estaba cerrado
    }
  };

  const flujo = new ReadableStream<Uint8Array>({
    start(c) {
      control = c;
    },
    cancel: terminar,
  });

  quitar = await escuchaDe(marca).suscribir((e) => enviar(`event: ${e.tipo}\ndata: ${JSON.stringify(e.datos)}\n\n`));
  enviar(`retry: 2000\nevent: hola\ndata: ${JSON.stringify({ marca })}\n\n`);
  ping = setInterval(() => enviar(`event: ping\ndata: {}\n\n`), PING_MS);
  fin = setTimeout(terminar, duracionMaxima());
  if (señal.aborted) terminar();
  else señal.addEventListener("abort", terminar, { once: true });
  return flujo;
}
