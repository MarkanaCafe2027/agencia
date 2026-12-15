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

export const REVISION_OK = JSON.stringify({ ok: true });

/** El esqueleto (J1, D161) de un plan completo: sin texto, arte, guion, audio ni montaje, con encargo. */
export function esqueleto(final: string): string {
  let j: any;
  try {
    j = JSON.parse(final);
  } catch {
    return final; // un JSON inválido a propósito
  }
  if (!Array.isArray(j?.piezas)) return final;
  return JSON.stringify({
    semana: j.semana,
    resumen: j.resumen,
    piezas: j.piezas.map((p: any) => {
      const { texto: _t, hashtags: _h, arte: _a, guion: _g, audio: _au, montaje: _m, publicacion: _p, alerta: _al, ...ficha } = p;
      return {
        ...ficha,
        redes_extra: (p.redes_extra ?? []).map((r: any) => ({ red: r.red, formato: r.formato })),
        encargo: `Que se note el café hecho al momento: ${p.idea}`,
      };
    }),
  });
}

/** Director de la etapa 1 (Investigador, Estratega y el esqueleto de `final`) que aprueba cada pieza. */
export function directorNormal(final = plan()) {
  return [llamar('investigador', 'Dame 6 ideas para la semana.'), llamar('estratega', 'Elige las mejores.'), esqueleto(final), REVISION_OK];
}

/** El número de pieza que el worker le pide a un especialista (etapa 2): «Pieza N de M». */
export function numeroDePieza(p: PedidoIA): number {
  const m = /Pieza (\d+) de \d+/.exec(p.mensajes[0]?.contenido ?? '');
  if (!m) throw new Error(`${p.agente}: el pedido no dice qué pieza es`);
  return Number(m[1]);
}

/**
 * Todo el equipo grabado para un plan: el Director entrega el esqueleto de `final` y aprueba cada
 * pieza; cada especialista entrega la parte de esa pieza que trae `final` (texto, arte, guion...).
 */
export function equipoPlan(final = plan()): Record<string, Grabada[]> {
  let piezas: any[] = [];
  try {
    piezas = JSON.parse(final).piezas ?? [];
  } catch {
    // Plan inválido a propósito: los especialistas no llegan a hablar.
  }
  const de = (p: PedidoIA) => piezas[numeroDePieza(p) - 1];
  const parte = (campo: string) => (p: PedidoIA) => JSON.stringify(de(p)[campo] ?? {});
  return {
    director: directorNormal(final),
    investigador: RESPUESTAS_EQUIPO.investigador,
    estratega: RESPUESTAS_EQUIPO.estratega,
    copywriter: [
      (p) => {
        // Una corrección de estilo (no dice qué pieza es) devuelve el mismo texto: sigue sin cumplir.
        const pedido = p.mensajes[0].contenido;
        if (!/Pieza \d+ de/.test(pedido)) {
          const linea = (k: string) => pedido.split('\n').find((l) => l.startsWith(`${k}: `))?.slice(k.length + 2) ?? '';
          return JSON.stringify({ texto: linea('Texto'), hashtags: linea('Hashtags').split(' ').filter(Boolean) });
        }
        const x = de(p);
        return JSON.stringify({ texto: x.texto, hashtags: x.hashtags, redes_extra: (x.redes_extra ?? []).filter((r: any) => r.texto) });
      },
    ],
    director_arte: [parte('arte')],
    productor_video: [parte('guion')],
    productor_audio: [parte('audio')],
    editor_video: [parte('montaje')],
  };
}

/**
 * Copywriter de `equipoPlan` que en la etapa 2 entrega el texto de cada pieza y, en las correcciones
 * de estilo (que no dicen «Pieza N de M»), responde lo que devuelva `corregir`.
 */
export function copywriterQueCorrige(equipo: Record<string, Grabada[]>, corregir: (p: PedidoIA) => string): Grabada[] {
  const porPieza = equipo.copywriter[0] as (p: PedidoIA) => string;
  return [(p) => (/^Pieza \d+ de/.test(p.mensajes[0].contenido) ? porPieza(p) : corregir(p))];
}

/** Los pedidos de corrección de estilo al Copywriter (los que no son de la etapa 2). */
export const correccionesDeEstilo = (ia: IAGrabada) => ia.llamadasDe('copywriter').filter((p) => !/^Pieza \d+ de/.test(p.mensajes[0].contenido));
