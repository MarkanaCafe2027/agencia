// Revisión de estilo de un texto contra reglas_estilo (src/estilo.ts del plan).
// La usan el worker (antes de guardar una pieza) y el panel (al editar).

export interface ReglasEstilo {
  maxEmojis: number;
  maxHashtags: number;
  maxExclamaciones: number;
  frasesProhibidas: string[];
  /** HU-19: temas activos de temas_vetados con sus palabras clave. Sin ellos, no se revisan. */
  temasVetados?: TemaVetado[];
}

export interface TemaVetado {
  tema: string;
  palabras: string[];
}

/** Valores iniciales de CLAUDE.md, mientras no exista la tabla reglas_estilo (Paso 8). */
export const REGLAS_INICIALES: ReglasEstilo = {
  maxEmojis: 2,
  maxHashtags: 3,
  maxExclamaciones: 1,
  frasesProhibidas: [
    'descubre',
    'sumérgete',
    'en el mundo de',
    'eleva tu experiencia',
    'no es solo un',
    'estimado cliente',
    'súper promo',
  ],
};

export interface Fallo {
  regla: 'emojis' | 'hashtags' | 'exclamaciones' | 'frase_prohibida' | 'hashtag_invalido' | 'tema_vetado';
  mensaje: string;
}

const EMOJI = /\p{Extended_Pictographic}(‍\p{Extended_Pictographic})*/gu;
const HASHTAG = /#[\p{L}\p{N}_]+/gu;

/** Cuenta emojis (una secuencia unida con ZWJ cuenta como uno). */
export function contarEmojis(texto: string): number {
  return texto.match(EMOJI)?.length ?? 0;
}

/** Cuenta signos de cierre de exclamación ("¡Hola!" cuenta como una). */
export function contarExclamaciones(texto: string): number {
  return texto.match(/!/g)?.length ?? 0;
}

/** Hashtags dentro del texto. */
export function hashtagsEn(texto: string): string[] {
  return texto.match(HASHTAG) ?? [];
}

// Minúsculas y sin tildes, para que "Sumérgete" y "sumergete" se detecten igual.
function normalizar(texto: string): string {
  return texto.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
}

function contieneFrase(texto: string, frase: string): boolean {
  const t = normalizar(texto);
  const f = normalizar(frase).trim();
  if (!f) return false;
  const escapada = f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapada}($|[^\\p{L}\\p{N}])`, 'u').test(t);
}

/**
 * Revisa un texto y sus hashtags. Devuelve la lista de fallos (vacía si cumple).
 * Los hashtags pueden venir en la lista aparte o dentro del texto; se cuentan sin repetir.
 */
export function revisarTexto(texto: string, hashtags: string[], reglas: ReglasEstilo): Fallo[] {
  const fallos: Fallo[] = [];
  const completo = [texto, ...hashtags].join(' ');

  const emojis = contarEmojis(completo);
  if (emojis > reglas.maxEmojis) {
    fallos.push({ regla: 'emojis', mensaje: `Tiene ${emojis} emojis; el máximo es ${reglas.maxEmojis}.` });
  }

  const invalidos = hashtags.filter((h) => !/^#[\p{L}\p{N}_]+$/u.test(h));
  for (const h of invalidos) {
    fallos.push({ regla: 'hashtag_invalido', mensaje: `"${h}" no es un hashtag válido: empieza con # y va sin espacios.` });
  }

  const todos = new Set([...hashtagsEn(texto), ...hashtags].map((h) => h.toLocaleLowerCase('es')));
  if (todos.size > reglas.maxHashtags) {
    fallos.push({ regla: 'hashtags', mensaje: `Tiene ${todos.size} hashtags; el máximo es ${reglas.maxHashtags}.` });
  }

  const exclamaciones = contarExclamaciones(completo);
  if (exclamaciones > reglas.maxExclamaciones) {
    fallos.push({
      regla: 'exclamaciones',
      mensaje: `Tiene ${exclamaciones} exclamaciones; el máximo es ${reglas.maxExclamaciones}.`,
    });
  }

  for (const frase of reglas.frasesProhibidas) {
    if (contieneFrase(completo, frase)) {
      fallos.push({ regla: 'frase_prohibida', mensaje: `Usa la frase prohibida "${frase}".` });
    }
  }

  for (const t of reglas.temasVetados ?? []) {
    const palabra = t.palabras.find((p) => contieneFrase(completo, p));
    if (palabra) fallos.push({ regla: 'tema_vetado', mensaje: `Toca un tema vetado (${t.tema}): "${palabra}".` });
  }

  return fallos;
}

/** Temas vetados activos a partir de sus filas ({ tema, palabras, activo }). */
export function temasDesdeFilas(filas: { tema?: unknown; palabras?: unknown; activo?: unknown }[]): TemaVetado[] {
  return filas
    .filter((f) => f.activo !== false && typeof f.tema === 'string')
    .map((f) => ({
      tema: String(f.tema),
      palabras: Array.isArray(f.palabras) ? f.palabras.map(String).filter((p) => p.trim()) : [],
    }))
    .filter((t) => t.palabras.length > 0);
}

/**
 * Reglas a partir de las filas de reglas_estilo ({ tipo, valor }). Sin filas, los valores
 * iniciales. La usan el worker y el panel, para que revisen con las mismas reglas.
 */
export function reglasDesdeFilas(todas: { tipo?: unknown; valor?: unknown; activa?: unknown }[]): ReglasEstilo {
  // Una regla con activa = false no cuenta (HU-30).
  const filas = todas.filter((f) => f.activa !== false);
  if (!filas.length) return REGLAS_INICIALES;
  const numero = (tipo: string, porDefecto: number) => {
    const f = filas.find((x) => x.tipo === tipo);
    const n = f ? Number(f.valor) : NaN;
    return Number.isFinite(n) ? n : porDefecto;
  };
  return {
    maxEmojis: numero('max_emojis', REGLAS_INICIALES.maxEmojis),
    maxHashtags: numero('max_hashtags', REGLAS_INICIALES.maxHashtags),
    maxExclamaciones: numero('max_exclamaciones', REGLAS_INICIALES.maxExclamaciones),
    frasesProhibidas: filas.filter((x) => x.tipo === 'frase_prohibida').map((x) => String(x.valor)),
  };
}

const SOLO_HASHTAGS = /^(\s*#[\p{L}\p{N}_]+)+\s*$/u;

/**
 * Separa los hashtags que van al final del texto (D23: el worker los guarda así).
 * "Hola.\n\n#MarkanaCafe #Lima" → { cuerpo: "Hola.", hashtags: ["#MarkanaCafe", "#Lima"] }.
 */
export function separarHashtags(texto: string): { cuerpo: string; hashtags: string[] } {
  const lineas = texto.replace(/\r\n/g, '\n').split('\n');
  const hashtags: string[] = [];
  while (lineas.length && (SOLO_HASHTAGS.test(lineas[lineas.length - 1]) || !lineas[lineas.length - 1].trim())) {
    const linea = lineas.pop()!;
    hashtags.unshift(...hashtagsEn(linea));
  }
  return { cuerpo: lineas.join('\n').trim(), hashtags };
}

/** Inverso de separarHashtags: el cuerpo, una línea en blanco y los hashtags. */
export function unirHashtags(cuerpo: string, hashtags: string[]): string {
  const c = cuerpo.trim();
  return hashtags.length ? `${c}\n\n${hashtags.join(' ')}` : c;
}
export * from './marca.js';
