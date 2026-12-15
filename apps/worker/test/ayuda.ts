// Ayudas de prueba: respuestas de modelo grabadas (sin llamar a la API real)
// y conexiones a la base local.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import type { ClienteIA, PedidoIA, RespuestaIA } from '../src/ia.ts';
import type { Dependencias } from '../src/tipos.ts';

export const RAIZ = join(import.meta.dirname, '..', '..', '..');
if (existsSync(join(RAIZ, '.env'))) process.loadEnvFile(join(RAIZ, '.env'));
process.env.REINTENTO_ESPERA_MS = '0';

/** Lunes 14 de diciembre de 2026, 7:00 en Lima. */
export const AHORA = new Date('2026-12-14T12:00:00Z');
export const HOY = '2026-12-14';

type Grabada = string | Error | ((p: PedidoIA) => string | Error);

/** Devuelve, por agente y en orden, las respuestas grabadas. Guarda cada pedido. */
export class IAGrabada implements ClienteIA {
  readonly pedidos: PedidoIA[] = [];
  private readonly usadas = new Map<string, number>();

  constructor(private readonly guion: Record<string, Grabada[]>) {}

  async pedir(p: PedidoIA): Promise<RespuestaIA> {
    this.pedidos.push(structuredClone(p));
    const lista = this.guion[p.agente] ?? [];
    const i = this.usadas.get(p.agente) ?? 0;
    this.usadas.set(p.agente, i + 1);
    let r = lista[Math.min(i, lista.length - 1)];
    if (r === undefined) throw new Error(`No hay respuesta grabada para ${p.agente}`);
    if (typeof r === 'function') r = r(p);
    if (r instanceof Error) throw r;
    return { texto: r, tokensEntrada: 1000, tokensSalida: 500 };
  }

  llamadasDe(agente: string) {
    return this.pedidos.filter((p) => p.agente === agente);
  }
}

export function clave(nombre: string): string {
  const v = process.env[nombre];
  if (!v) throw new Error(`Falta ${nombre} en .env`);
  return v;
}

const conexion = { host: process.env.DB_HOST_PRUEBAS ?? '127.0.0.1', port: Number(process.env.DB_PORT_PRUEBAS ?? 5432) };

export const poolWorker = () =>
  new pg.Pool({ ...conexion, database: 'markana', user: 'worker_markana', password: clave('CLAVE_WORKER_MARKANA') });

export const poolAdmin = () =>
  new pg.Pool({ ...conexion, database: 'markana', user: 'postgres', password: clave('POSTGRES_PASSWORD') });

export function deps(db: pg.Pool, ia: ClienteIA, variables: Record<string, string> = {}): Dependencias {
  return { db, ia, marca: 'markana', ahora: () => AHORA, log: { info: () => {}, error: () => {} }, variables };
}

/** Deja la base de Markana sin ejecuciones ni piezas, con cuentas y precios de prueba. */
export async function prepararBase(admin: pg.Pool) {
  await admin.query('truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos, cuentas_sociales cascade');
  await admin.query(
    `insert into cuentas_sociales (red, handle, publica_auto) values
       ('instagram', '@markana_cafe', true), ('facebook', 'Markana Café', true), ('linkedin', 'Markana Café', false)`,
  );
  await admin.query('update modelos_ia set precio_in_usd_mtok = 0.5, precio_out_usd_mtok = 2');
}

// ---------- Respuestas grabadas de un plan de Markana ----------

export const llamar = (agente: string, tarea: string) => JSON.stringify({ llamar: { agente, tarea } });

const COMBINACION_FIXTURE = ['texto_imagen', 'texto_imagen', 'texto_imagen', 'solo_texto', 'texto_imagen', 'texto_carrusel'];
const PROMPTS_FIXTURE = [1, 2, 3].map((escena) => ({
  escena,
  prompt: 'Paper cup on a light wooden table in a garden, no text, no logo',
}));

export function pieza(n: number, cambios: Record<string, unknown> = {}) {
  const dias = ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  const redes = ['instagram', 'facebook', 'instagram', 'linkedin', 'instagram', 'facebook'];
  return {
    fecha: dias[n % dias.length],
    hora: '12:30',
    // HU-07 CA2: el plan mezcla al menos 3 combinaciones (la 4.ª pieza va solo texto y la 6.ª en carrusel).
    combinacion: COMBINACION_FIXTURE[n % 6],
    red: redes[n % redes.length],
    formato: redes[n % redes.length] === 'linkedin' ? 'post' : n % 6 === 5 ? 'carrusel' : 'imagen',
    redes_extra: [],
    motivo: 'Una sola idea que se entiende de un vistazo.',
    contexto: { tipo: 'fecha', referencia: 'Navidad', distritos: ['Miraflores'] },
    objetivo: 'reservas',
    idea: `Idea ${n + 1}: café para tu reunión de fin de año`,
    modo_fuente: 'libro_marca',
    referencias: [],
    texto: `Tu reunión de fin de año merece un buen café. Frappés al momento, también para los niños. Reserva tu fecha.`,
    hashtags: ['#MarkanaCafe', '#CoffeeCart', '#Lima'],
    arte: { prompts: PROMPTS_FIXTURE.slice(0, n % 6 === 5 ? 3 : 1) },
    guion: {},
    audio: {},
    montaje: {},
    publicacion: 'auto',
    alerta: null,
    ...cambios,
  };
}

export function plan(piezas = [0, 1, 2, 3, 4, 5].map((n) => pieza(n))) {
  return JSON.stringify({ semana: HOY, resumen: 'Semana de fin de año. Eventos de empresa y familia.', piezas });
}

export const RESPUESTAS_EQUIPO = {
  investigador: [JSON.stringify({ ideas: [{ titulo: 'Fin de año en la oficina', ancla: { tipo: 'fecha', referencia: 'Navidad', distritos: [] } }] })],
  estratega: [JSON.stringify({ piezas: [{ idea: 'Fin de año', combinacion: 'texto_imagen', red: 'instagram' }] })],
  copywriter: [JSON.stringify({ texto: 'Tu reunión merece un buen café. Reserva tu fecha.', hashtags: ['#MarkanaCafe'] })],
};

/** Director que llama a Investigador, Estratega y Copywriter, y luego entrega `final`. */
export function directorNormal(final = plan()) {
  return [
    llamar('investigador', 'Dame 6 ideas para la semana.'),
    llamar('estratega', 'Elige las mejores.'),
    llamar('copywriter', 'Escribe el texto de la pieza 1.'),
    final,
  ];
}
