// Medios de cada pieza del plan (Paso 8.2, D103): imagen, carrusel o video según la combinación,
// con los prompts del Director de arte y las escenas del Productor de video.

import { avisar } from '../avisos.js';
import { almacenDesdeEntorno, type Almacen } from '../almacen.js';
import type { Dependencias } from '../tipos.js';
import { montarVideoDePieza } from '../editor/index.js';
import { MAX_REFERENCIAS_IMAGEN, MAX_REFERENCIAS_VIDEO, pideCierreOLogo, referenciasDePrompt, uuidsEnTexto, type FilaReferencia } from './referencias.js';
import type { OpcionesAudio } from '../audio/index.js';
import {
  elegirProveedores, formatoDePieza, generarMedio, opcionesMediosDesdeEntorno,
  ErrorMedios, MAX_SEGUNDOS_VIDEO, type Eleccion, type OpcionesMedios, type Referencia, type TipoConfig, type TipoMedio,
} from './index.js';

export interface PiezaParaMedios {
  id: string;
  formato: string;
  combinacion: 'texto_imagen' | 'texto_carrusel' | 'texto_video' | 'solo_video' | 'solo_texto';
  modo_fuente: 'libro_marca' | 'foto_subida' | 'foto_tal_cual';
  referencias: string[];
  arte: Record<string, unknown>;
  guion: Record<string, unknown>;
  /** Del Productor de audio: líneas con voz y estilo, música y mezcla (Paso 8.3). */
  audio?: Record<string, unknown>;
  /** Del Editor de video: se usa el texto del cierre (la EDL la arma el worker, D129). */
  montaje?: Record<string, unknown>;
}

export type EstadoMedios = 'ok' | 'sin_medios' | 'apagado' | 'limite' | 'error';

export interface ResultadoMedios {
  piezaId: string;
  estado: EstadoMedios;
  archivo?: string;
  motivo?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const soloUuids = (ids: unknown): string[] =>
  [...new Set((Array.isArray(ids) ? ids : []).filter((x): x is string => typeof x === 'string' && UUID.test(x)))];

function textos(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

/** Prompts del Director de arte: [{ escena, prompt, movimiento }]. */
export function promptsDeArte(arte: Record<string, unknown>): { prompt: string; movimiento: string }[] {
  const lista = Array.isArray(arte.prompts) ? arte.prompts : [];
  return lista
    .map((p: any) => ({ prompt: textos(p?.prompt), movimiento: textos(p?.movimiento) }))
    .filter((p) => p.prompt);
}

/**
 * Escenas del video, con sus segundos. Usa los prompts del Director de arte (en inglés) y los
 * segundos de las escenas del Productor de video; el total no pasa de 15 s (la última se acorta).
 * Una escena que pide la tarjeta de cierre o el logo se salta: el editor monta el cierre (D166).
 * `indice` es la escena del guion, para que el texto en pantalla siga con su clip.
 */
export function escenasDeVideo(
  arte: Record<string, unknown>,
  guion: Record<string, unknown>,
): { prompt: string; segundos: number; indice: number }[] {
  const prompts = promptsDeArte(arte);
  const escenas = Array.isArray((guion as any).escenas) ? ((guion as any).escenas as any[]) : [];
  const n = Math.max(prompts.length, escenas.length);
  const salida: { prompt: string; segundos: number; indice: number }[] = [];
  let total = 0;
  for (let i = 0; i < n && total < MAX_SEGUNDOS_VIDEO; i++) {
    const base = prompts[i]?.prompt || textos(escenas[i]?.visual);
    if (!base) continue;
    if (pideCierreOLogo(base) || pideCierreOLogo(textos(escenas[i]?.visual))) continue;
    const prompt = prompts[i]?.movimiento ? `${base}. Camera: ${prompts[i].movimiento}` : base;
    const pedidos = Number(escenas[i]?.segundos);
    const segundos = Math.min(Number.isFinite(pedidos) && pedidos > 0 ? Math.round(pedidos) : 5, MAX_SEGUNDOS_VIDEO - total);
    salida.push({ prompt, segundos, indice: i });
    total += segundos;
  }
  return salida;
}

function tipoDe(c: PiezaParaMedios['combinacion']): TipoMedio | null {
  if (c === 'texto_imagen' || c === 'texto_carrusel') return 'imagen';
  if (c === 'texto_video' || c === 'solo_video') return 'video';
  return null;
}

/**
 * Las referencias de la pieza: las de su lista, las del Director de arte y las que nombran sus
 * prompts. Cada prompt elige las suyas con `referenciasDePrompt` (D166); los bytes se leen una vez.
 */
async function referenciasDePieza(
  deps: Pick<Dependencias, 'db'>,
  almacen: Almacen,
  p: PiezaParaMedios,
  prompts: string[],
): Promise<{ filas: FilaReferencia[]; fotoBase: string | null; leer: (ids: string[]) => Promise<Referencia[]> }> {
  const ids = soloUuids([
    ...p.referencias,
    ...(Array.isArray(p.arte.referencias) ? p.arte.referencias : []),
    ...prompts.flatMap(uuidsEnTexto),
  ]);
  const cache = new Map<string, Referencia>();
  if (!ids.length) return { filas: [], fotoBase: null, leer: async () => [] };
  // Solo las que existen y no están archivadas; con foto_subida, la foto del dueño va primero.
  const { rows } = await deps.db.query(
    `select id, archivo, origen, categoria from referencias_marca where id = any($1::uuid[]) and activa
      order by (origen = 'subida' and $2::boolean) desc, array_position($1::uuid[], id)`,
    [ids, p.modo_fuente === 'foto_subida'],
  );
  const filas = rows as FilaReferencia[];
  const fotoBase = p.modo_fuente === 'foto_subida' ? (filas.find((r) => r.origen === 'subida')?.id ?? null) : null;
  const leer = async (elegidas: string[]) => {
    const salida: Referencia[] = [];
    for (const id of elegidas) {
      const f = filas.find((x) => x.id === id);
      if (!f) continue;
      if (!cache.has(id)) cache.set(id, { ruta: f.archivo, bytes: await almacen.leer(f.archivo) });
      salida.push(cache.get(id)!);
    }
    return salida;
  };
  return { filas, fotoBase, leer };
}

async function marcar(deps: Pick<Dependencias, 'db'>, id: string, cambios: { archivo?: string; etiquetaIa?: boolean; fotoBase?: string | null; alerta: string | null }) {
  await deps.db.query(
    `update piezas set archivo = coalesce($2, archivo), etiqueta_ia = coalesce($3, etiqueta_ia),
                       foto_base = coalesce($4, foto_base), alerta = $5 where id = $1`,
    [id, cambios.archivo ?? null, cambios.etiquetaIa ?? null, cambios.fotoBase ?? null, cambios.alerta],
  );
}

export async function mediosDePieza(
  deps: Pick<Dependencias, 'db' | 'ahora' | 'log'>,
  almacen: Almacen,
  p: PiezaParaMedios,
  elecciones: Map<TipoConfig, Eleccion>,
  opciones: OpcionesMedios & OpcionesAudio,
): Promise<ResultadoMedios> {
  const tipo = tipoDe(p.combinacion);
  // HU-21: con la foto tal cual no se genera nada; solo_texto no lleva medio.
  if (!tipo || p.modo_fuente === 'foto_tal_cual') return { piezaId: p.id, estado: 'sin_medios' };
  const eleccion = elecciones.get(tipo)!;
  // Apagado: solo se entregan los prompts.
  if (!eleccion.habilitado) return { piezaId: p.id, estado: 'apagado' };

  const formato = formatoDePieza(p.formato, p.arte.formato);
  try {
    const prompts = tipo === 'imagen' ? promptsDeArte(p.arte).slice(0, p.combinacion === 'texto_carrusel' ? 10 : 1) : [];
    const escenas = tipo === 'video' ? escenasDeVideo(p.arte, p.guion) : [];
    const ref = await referenciasDePieza(deps, almacen, p, [...prompts.map((x) => x.prompt), ...escenas.map((x) => x.prompt)]);
    // Cada prompt con sus referencias (D166): la primera también va como `referencia` para los
    // proveedores que aceptan una sola.
    const pedidoCon = async (prompt: string, max: number) => {
      const r = referenciasDePrompt(prompt, ref.filas, max, ref.fotoBase);
      const imagenes = await ref.leer(r.ids);
      return { prompt: r.prompt, referencia: imagenes[0], referencias: imagenes, ids: r.ids };
    };
    let archivo: string;
    let alerta: string | null = null;
    if (tipo === 'imagen') {
      if (!prompts.length) throw new ErrorMedios('SIN_PROMPT', 'el Director de arte no dejó prompts para esta pieza');
      const hechos = [];
      for (const { prompt } of prompts) {
        const r = await pedidoCon(prompt, MAX_REFERENCIAS_IMAGEN);
        hechos.push(
          await generarMedio(
            deps, almacen, eleccion,
            { piezaId: p.id, pedido: { prompt: r.prompt, tipo, formato, referencia: r.referencia, referencias: r.referencias }, referencias: r.ids },
            opciones,
          ),
        );
      }
      // En un carrusel la pieza muestra la primera; todas quedan en medios_generados.
      archivo = hechos[0].archivo;
    } else {
      if (!escenas.length) throw new ErrorMedios('SIN_PROMPT', 'el Director de arte no dejó escenas para este video');
      const clips = [];
      for (const e of escenas) {
        const r = await pedidoCon(e.prompt, MAX_REFERENCIAS_VIDEO);
        const g = await generarMedio(
          deps, almacen, eleccion,
          { piezaId: p.id, pedido: { prompt: r.prompt, tipo, formato, referencia: r.referencia, segundos: e.segundos }, referencias: r.ids },
          opciones,
        );
        clips.push(g);
      }
      // Sin las escenas que se saltaron (cierre o logo): el texto en pantalla sigue con su clip.
      const escenasGuion = Array.isArray((p.guion as any).escenas) ? ((p.guion as any).escenas as unknown[]) : null;
      const guion = escenasGuion ? { ...p.guion, escenas: escenas.map((e) => escenasGuion[e.indice] ?? {}) } : p.guion;
      // Pasos 8.3 a 8.5: voces, música, subtítulos, cierre y volumen a -14 LUFS.
      const montado = await montarVideoDePieza(
        deps, almacen, { id: p.id, guion, audio: p.audio ?? {}, montaje: p.montaje ?? {} }, clips, formato, elecciones, opciones,
      );
      archivo = montado.archivo;
      alerta = montado.alerta;
    }
    // Lo generado con IA lleva la etiqueta (Paso 8, «Etiqueta de IA»).
    await marcar(deps, p.id, { archivo, etiquetaIa: true, fotoBase: ref.fotoBase, alerta });
    return { piezaId: p.id, estado: 'ok', archivo };
  } catch (e) {
    const limite = e instanceof ErrorMedios && e.codigo === 'LIMITE';
    const nombre = tipo === 'imagen' ? 'la imagen' : 'el video';
    const alerta = limite ? 'Límite de gasto alcanzado' : `No se pudo generar ${nombre}: ${(e as Error).message}`;
    await marcar(deps, p.id, { alerta: alerta.slice(0, 300) });
    return { piezaId: p.id, estado: limite ? 'limite' : 'error', motivo: (e as Error).message };
  }
}

/**
 * Prepara lo que necesitan los medios (almacén, opciones y proveedores elegidos) una sola vez y
 * devuelve con qué generar los de cada pieza. J1 (D161): el plan los genera apenas guarda cada pieza.
 */
export async function prepararMedios(deps: Dependencias): Promise<(p: PiezaParaMedios) => Promise<ResultadoMedios>> {
  const almacen = deps.almacen ?? almacenDesdeEntorno(deps.marca);
  const opciones = deps.medios ?? opcionesMediosDesdeEntorno();
  const elecciones = new Map<TipoConfig, Eleccion>();
  for (const tipo of ['imagen', 'video', 'voz', 'musica'] as const) elecciones.set(tipo, await elegirProveedores(deps, tipo, opciones));
  return (p) => mediosDePieza(deps, almacen, p, elecciones, opciones);
}

/** Un solo aviso por el límite de gasto y otro por los errores de medios de un grupo de piezas. */
export async function avisarMedios(deps: Dependencias, resultados: ResultadoMedios[], nombreMarca: string): Promise<void> {
  const enLimite = resultados.filter((r) => r.estado === 'limite');
  if (enLimite.length) {
    await avisar(deps.db, 'limite_gasto', `${nombreMarca}: se alcanzó el límite de gasto de medios del mes; ${enLimite.length} piezas quedaron sin generar`, '/ajustes');
  }
  const conError = resultados.filter((r) => r.estado === 'error');
  if (conError.length) {
    await avisar(deps.db, 'error', `${nombreMarca}: no se pudieron generar los medios de ${conError.length} piezas (${conError[0].motivo})`, `/pieza/${conError[0].piezaId}`);
  }
  const ok = resultados.filter((r) => r.estado === 'ok').length;
  deps.log.info(`medios: ${ok} piezas con medios, ${enLimite.length} en el límite, ${conError.length} con error.`);
}

/**
 * Genera los medios de las piezas recién guardadas, de a una. Un fallo no tumba el plan: la
 * pieza queda con su alerta y llega un aviso (límite de gasto o error).
 */
export async function generarMediosDePiezas(
  deps: Dependencias,
  piezas: PiezaParaMedios[],
  nombreMarca: string,
): Promise<ResultadoMedios[]> {
  const generar = await prepararMedios(deps);
  const resultados: ResultadoMedios[] = [];
  for (const p of piezas) resultados.push(await generar(p));
  await avisarMedios(deps, resultados, nombreMarca);
  return resultados;
}
