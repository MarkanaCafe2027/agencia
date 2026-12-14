// Revisión de estilo de un texto contra reglas_estilo (src/estilo.ts del plan).
// La usan el worker (antes de guardar una pieza) y el panel (al editar).

export interface ReglasEstilo {
  maxEmojis: number;
  maxHashtags: number;
  maxExclamaciones: number;
  frasesProhibidas: string[];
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
  regla: 'emojis' | 'hashtags' | 'exclamaciones' | 'frase_prohibida' | 'hashtag_invalido';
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

  return fallos;
}
