// Montaje del video de una pieza (Pasos 8.3 a 8.5): voces del Productor de audio, música,
// lista de edición, cierre y render. Lo llama mediosDePieza cuando ya están los clips.

import type { Almacen } from '../almacen.js';
import { cargarVoces, generarPista, type OpcionesAudio } from '../audio/index.js';
import { SEGUNDOS_PISTA_MUSICA } from '../audio/tipos.js';
import { duracion } from '../medios/ffmpeg.js';
import { ErrorMedios, PX, type Eleccion, type FormatoMedio, type OpcionesMedios, type TipoConfig } from '../medios/index.js';
import type { Dependencias } from '../tipos.js';
import { ctaDeCierre, imagenDeCierre } from './cierre.js';
import { armarEdl, mezclaDe, type ClipEntrada, type VozEntrada } from './edl.js';
import { montar } from './render.js';
import { LOGOS } from '../plantillas/recursos.js';
import { AVISO_FALTA_VOZ, usaVozPropia } from '../voz-propia.js';

export { armarEdl } from './edl.js';
export { montar } from './render.js';

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export interface LineaVoz {
  voz: string;
  texto: string;
  estilo: string;
  desde_s?: number;
}

/**
 * Líneas de voz: las del Productor de audio («lineas»); si no las dejó, la locución del Productor
 * de video. Con «modo: solo_musica» no hay voz (videos solo con música y texto en pantalla).
 */
export function lineasDeVoz(audio: Record<string, unknown>, guion: Record<string, unknown>): LineaVoz[] {
  if (audio.modo === 'solo_musica') return [];
  const origen = Array.isArray(audio.lineas) && audio.lineas.length ? audio.lineas : Array.isArray(guion.locucion) ? guion.locucion : [];
  return origen
    .map((l: any) => ({
      voz: texto(l?.voz),
      texto: texto(l?.texto),
      estilo: texto(l?.estilo) || texto(l?.intencion),
      desde_s: typeof l?.desde_s === 'number' ? l.desde_s : undefined,
    }))
    .filter((l) => l.texto);
}

/** Prompt de música: el del Productor de audio o, si no hay, el estilo que dejó el Productor de video. */
export function promptDeMusica(audio: Record<string, unknown>, guion: Record<string, unknown>): string {
  return texto(obj(audio.musica).prompt) || texto(audio.musica) || texto(guion.musica);
}

export interface Montado {
  montajeId: string;
  archivo: string;
  subtitulos: string;
  duracion_s: number;
  lufs: number | null;
  alerta: string | null;
}

/** Lo que se reutiliza de un montaje anterior al rehacer una parte (E3b, D135). */
export interface Previo {
  /** Voces ya generadas; si no vienen, se generan con el guion. */
  voces?: VozEntrada[];
  /** Música ya generada (null: el video iba sin música). */
  musica?: { archivo: string } | null;
  /** «Otra voz»: cada línea pasa a la voz siguiente del catálogo. */
  rotarVoces?: Map<string, string>;
}

export type OrigenMontaje = 'plan' | 'otra_voz' | 'otra_musica' | 'volver_a_montar' | 'mi_voz';

/** La voz siguiente del catálogo para cada clave (narradora → barista → cliente → narradora). */
export function siguienteVoz(claves: string[]): Map<string, string> {
  const orden = [...claves].sort();
  return new Map(orden.map((c, i) => [c, orden[(i + 1) % orden.length]]));
}

/**
 * Genera voces y música (si están encendidas), arma la EDL y renderiza el video final. Si una voz o
 * la música fallan, el video sale igual sin esa pista y con alerta (skill del Editor de video).
 * Con `previo`, reutiliza lo que ya estaba hecho y solo genera lo que falta.
 */
export async function montarVideoDePieza(
  deps: Pick<Dependencias, 'db' | 'ahora' | 'log'>,
  almacen: Almacen,
  p: { id: string; guion: Record<string, unknown>; audio: Record<string, unknown>; montaje: Record<string, unknown> },
  clips: { archivo: string }[],
  formato: FormatoMedio,
  elecciones: Map<TipoConfig, Eleccion>,
  opciones: OpcionesMedios & OpcionesAudio,
  previo: Previo = {},
  origen: OrigenMontaje = 'plan',
): Promise<Montado> {
  const alertas: string[] = [];
  const archivos = new Map<string, Buffer>();
  const escenas = Array.isArray(p.guion.escenas) ? (p.guion.escenas as any[]) : [];

  const entradasClip: ClipEntrada[] = [];
  for (const [i, c] of clips.entries()) {
    const bytes = await almacen.leer(c.archivo);
    archivos.set(c.archivo, bytes);
    entradasClip.push({ archivo: c.archivo, segundos: await duracion(bytes), textoPantalla: texto(escenas[i]?.texto_pantalla) });
  }

  // Voces (Paso 8.3): una pista por línea, con la voz del catálogo que pidió el guion.
  let voces: VozEntrada[] = [];
  if (previo.voces) {
    for (const v of previo.voces) archivos.set(v.archivo, await almacen.leer(v.archivo));
    voces = previo.voces;
  } else {
    const lineas = lineasDeVoz(p.audio, p.guion);
    const eVoz = elecciones.get('voz');
    if (lineas.length && (await usaVozPropia(deps.db))) {
      // D172: el dueño graba las voces. El video sale sin locución y con el aviso; no se gasta en IA.
      alertas.push(AVISO_FALTA_VOZ);
    } else if (lineas.length && eVoz?.habilitado) {
      try {
        const catalogo = await cargarVoces(deps.db);
        const primera = catalogo.values().next().value;
        if (!primera) throw new ErrorMedios('SIN_VOCES', 'no hay voces activas en el catálogo');
        for (const l of lineas) {
          const pedida = previo.rotarVoces?.get(l.voz) ?? l.voz;
          const voz = catalogo.get(pedida) ?? primera;
          const pista = await generarPista(deps, almacen, eVoz, p.id, { tipo: 'voz', pedido: { texto: l.texto, voz, estilo: l.estilo || undefined }, preferido: voz.proveedor }, opciones);
          archivos.set(pista.archivo, await almacen.leer(pista.archivo));
          voces.push({ archivo: pista.archivo, segundos: pista.segundos, texto: l.texto, desde_s: l.desde_s, voz: voz.clave });
        }
      } catch (e) {
        voces = [];
        alertas.push(e instanceof ErrorMedios && e.codigo === 'LIMITE' ? 'Sin locución: límite de gasto de voz alcanzado.' : `Sin locución: ${(e as Error).message}.`);
      }
    }
  }

  // Música (Paso 8.4): una pista instrumental de 30 s que se recorta al largo del video.
  let musica: { archivo: string } | null = null;
  if (previo.musica !== undefined) {
    musica = previo.musica;
    if (musica) archivos.set(musica.archivo, await almacen.leer(musica.archivo));
  } else {
    const prompt = promptDeMusica(p.audio, p.guion);
    const eMusica = elecciones.get('musica');
    if (prompt && eMusica?.habilitado) {
      try {
        const pista = await generarPista(deps, almacen, eMusica, p.id, { tipo: 'musica', pedido: { prompt, segundos: SEGUNDOS_PISTA_MUSICA } }, opciones);
        archivos.set(pista.archivo, await almacen.leer(pista.archivo));
        musica = { archivo: pista.archivo };
      } catch (e) {
        alertas.push(e instanceof ErrorMedios && e.codigo === 'LIMITE' ? 'Sin música: límite de gasto de música alcanzado.' : `Sin música: ${(e as Error).message}.`);
      }
    }
  }

  // Lista de edición y render (Paso 8.5).
  const cta = ctaDeCierre(texto(obj(p.montaje.cierre).texto) || texto(p.guion.cierre));
  const edl = armarEdl({ clips: entradasClip, voces, musica, mezcla: mezclaDe(p.audio.mezcla), cta, logo: LOGOS.circulo });
  const [W, H] = PX[formato];
  const cierre = await imagenDeCierre((ruta) => almacen.leer(ruta), W, H, cta);
  if (cierre.sinLogo) alertas.push('El cierre salió sin logo: sube el libro de marca al bucket (npm run referencias:subir).');
  if (edl.alerta) alertas.push(edl.alerta);

  const { rows } = await deps.db.query(
    `insert into montajes (pieza_id, edl, estado, origen) values ($1, $2, 'renderizando', $3) returning id`,
    [p.id, JSON.stringify(edl), origen],
  );
  const montajeId: string = rows[0].id;
  try {
    const r = await montar(edl, archivos, cierre.imagen, W, H);
    const carpeta = clips[0].archivo.replace(/[^/]+$/, '');
    const archivo = `${carpeta}montaje-${montajeId}.mp4`;
    const subtitulos = `${carpeta}montaje-${montajeId}.vtt`;
    await almacen.subir(archivo, r.video, 'video/mp4');
    await almacen.subir(subtitulos, Buffer.from(r.vtt), 'text/vtt');
    const alerta = alertas.length ? alertas.join(' ').slice(0, 300) : null;
    await deps.db.query(
      `update montajes set estado = 'ok', archivo_final = $2, subtitulos = $3, duracion_s = $4, lufs = $5, alerta = $6,
                          terminado_en = now() where id = $1`,
      [montajeId, archivo, subtitulos, r.duracion_s, r.lufs, alerta],
    );
    return { montajeId, archivo, subtitulos, duracion_s: r.duracion_s, lufs: r.lufs, alerta };
  } catch (e) {
    await deps.db.query(`update montajes set estado = 'error', error = $2, terminado_en = now() where id = $1`, [montajeId, (e as Error).message.slice(0, 500)]);
    throw new ErrorMedios('MONTAJE', `no se pudo montar el video: ${(e as Error).message}`);
  }
}
