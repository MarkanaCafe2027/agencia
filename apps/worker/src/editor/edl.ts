// Lista de edición (EDL) del video final, con las reglas del Editor de video (Paso 8.5) y las
// de la marca (videos de 10 a 15 s). La arma el worker con las duraciones reales de los clips y
// de las voces (D129): así cuadra siempre y no hace falta otra llamada al modelo.

import { MAX_SEGUNDOS_VIDEO } from '../medios/index.js';
import { SEGUNDOS_CIERRE } from './cierre.js';
import { subtitulosDeLinea, type Subtitulo } from './subtitulos.js';

export const MIN_SEGUNDOS_VIDEO = 10;
/** Lo que queda para las escenas una vez puesto el cierre: de 8,5 a 13,5 s. */
export const MIN_CONTENIDO = MIN_SEGUNDOS_VIDEO - SEGUNDOS_CIERRE;
export const MAX_CONTENIDO = MAX_SEGUNDOS_VIDEO - SEGUNDOS_CIERRE;
export const INICIO_VOZ = 0.5;
export const PAUSA_ENTRE_LINEAS = 0.3;
const COLA_VOZ = 0.5;
const MIN_ESCENA = 1;

export interface ClipEntrada {
  archivo: string;
  segundos: number;
  /** Texto en pantalla de la escena (se usa de subtítulo cuando no hay voz). */
  textoPantalla?: string;
}

export interface VozEntrada {
  archivo: string;
  segundos: number;
  texto: string;
  /** Inicio que pidió el guion; nunca se pisa con la línea anterior. */
  desde_s?: number;
  /** Clave del catálogo de voces (para «Otra voz», E3b). */
  voz?: string;
}

export interface Mezcla {
  musica_bajo_voz_db: number;
  musica_sola_db: number;
}

export const MEZCLA_POR_DEFECTO: Mezcla = { musica_bajo_voz_db: -18, musica_sola_db: -10 };

export interface Edl {
  duracion_s: number;
  pistas_video: { clip: string; desde_s: number; recorte: [number, number]; extender_s: number; transicion: 'corte' }[];
  pistas_audio: {
    archivo: string;
    tipo: 'voz' | 'musica';
    desde_s: number;
    volumen_db: number;
    /** Solo voz: lo que dice, cuánto dura y con qué voz del catálogo (para rehacer, D135). */
    texto?: string;
    segundos?: number;
    voz?: string;
  }[];
  subtitulos: Subtitulo[];
  cierre: { logo: string; texto: string; segundos: number };
  mezcla: Mezcla;
  alerta: string | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Mezcla del Productor de audio, acotada a valores razonables (la música siempre por debajo). */
export function mezclaDe(v: unknown): Mezcla {
  const m = (v ?? {}) as Record<string, unknown>;
  const num = (x: unknown, def: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(-3, Math.max(-30, x)) : def);
  return { musica_bajo_voz_db: num(m.musica_bajo_voz_db, -18), musica_sola_db: num(m.musica_sola_db, -10) };
}

export function armarEdl(e: {
  clips: ClipEntrada[];
  voces: VozEntrada[];
  musica?: { archivo: string } | null;
  mezcla?: Mezcla;
  cta: string;
  logo: string;
}): Edl {
  if (!e.clips.length) throw new Error('No hay clips para montar');
  const alertas: string[] = [];

  // 1. Voces, una detrás de otra; las que no caben en 15 s se quedan fuera (nunca se acelera).
  const voces: { v: VozEntrada; desde: number }[] = [];
  let cursor = INICIO_VOZ;
  for (const v of e.voces) {
    const desde = Math.max(cursor, typeof v.desde_s === 'number' && Number.isFinite(v.desde_s) ? v.desde_s : 0);
    if (desde + v.segundos > MAX_CONTENIDO) {
      alertas.push(`La locución no cabe en ${MAX_SEGUNDOS_VIDEO} s: quedó fuera «${v.texto.slice(0, 40)}». Acorta el guion.`);
      break;
    }
    voces.push({ v, desde: r2(desde) });
    cursor = desde + v.segundos + PAUSA_ENTRE_LINEAS;
  }
  const finVoz = voces.length ? voces.at(-1)!.desde + voces.at(-1)!.v.segundos + COLA_VOZ : 0;

  // 2. Largo de las escenas: el de la voz si hay; si no, el de los clips. Entre 8,5 y 13,5 s.
  const sumaClips = e.clips.reduce((s, c) => s + c.segundos, 0);
  const objetivo = r2(Math.min(MAX_CONTENIDO, Math.max(MIN_CONTENIDO, voces.length ? finVoz : sumaClips)));

  // 3. Si sobra, se recorta la escena más larga; si falta, se alarga la última (cuadro fijo).
  const largos = e.clips.map((c) => c.segundos);
  let exceso = largos.reduce((s, x) => s + x, 0) - objetivo;
  while (exceso > 0.01) {
    const i = largos.indexOf(Math.max(...largos));
    const corte = Math.min(exceso, largos[i] - MIN_ESCENA);
    if (corte <= 0.01) {
      // Todas en el mínimo: se quita la última escena.
      exceso -= largos.pop()!;
      if (exceso < 0) largos.push(-exceso), (exceso = 0);
      continue;
    }
    largos[i] -= corte;
    exceso -= corte;
  }
  const pistas_video: Edl['pistas_video'] = [];
  let t = 0;
  for (const [i, largo] of largos.entries()) {
    const c = e.clips[i];
    const usado = Math.min(largo, c.segundos);
    const extender = i === largos.length - 1 ? Math.max(0, objetivo - t - usado) : Math.max(0, largo - usado);
    pistas_video.push({ clip: c.archivo, desde_s: r2(t), recorte: [0, r2(usado)], extender_s: r2(extender), transicion: 'corte' });
    t += usado + extender;
  }
  const contenido = r2(t);
  const duracion = r2(contenido + SEGUNDOS_CIERRE);

  // 4. Subtítulos: de la voz; sin voz, el texto en pantalla de cada escena.
  const subtitulos = voces.length
    ? voces.flatMap(({ v, desde }) => subtitulosDeLinea(v.texto, desde, v.segundos))
    : pistas_video.flatMap((p, i) => {
        const texto = e.clips[i].textoPantalla?.trim();
        const fin = p.desde_s + p.recorte[1] + p.extender_s;
        return texto ? subtitulosDeLinea(texto, p.desde_s + 0.2, Math.max(0.8, fin - p.desde_s - 0.4)) : [];
      });
  if (!subtitulos.length) alertas.push('El video no tiene subtítulos: el guion no trae locución ni texto en pantalla.');

  const mezcla = e.mezcla ?? MEZCLA_POR_DEFECTO;
  const pistas_audio: Edl['pistas_audio'] = [
    ...voces.map(({ v, desde }) => ({
      archivo: v.archivo, tipo: 'voz' as const, desde_s: desde, volumen_db: 0, texto: v.texto, segundos: r2(v.segundos), ...(v.voz ? { voz: v.voz } : {}),
    })),
    ...(e.musica ? [{ archivo: e.musica.archivo, tipo: 'musica' as const, desde_s: 0, volumen_db: mezcla.musica_sola_db }] : []),
  ];

  return {
    duracion_s: duracion,
    pistas_video,
    pistas_audio,
    subtitulos,
    cierre: { logo: e.logo, texto: e.cta, segundos: SEGUNDOS_CIERRE },
    mezcla,
    alerta: alertas.length ? alertas.join(' ') : null,
  };
}
