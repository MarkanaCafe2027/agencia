// Lyria solo acepta instrucciones en inglés: con español responde 400 «Unsupported language
// detected» (D163). Esta revisión es sencilla y no usa la red: cuenta palabras típicas del español y
// del inglés, y pasa si no hay español o si gana el inglés. Las palabras que existen en los dos
// idiomas («a», «no», «jazz») no cuentan para ninguno.
// D174: un acento, una ñ, ¿ o ¡ ya no descartan todo el prompt. Cada palabra con acento o ñ cuenta
// como una de español, y ¿ o ¡, como una más. Así un prompt en inglés que nombra «Markana Café» o
// dice «fin de año» pasa; uno en español, aunque traiga una palabra en inglés, no.

const ESPANOL = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'con', 'para', 'por', 'una', 'un', 'unos', 'unas', 'y', 'que', 'al', 'sin', 'muy',
  'suave', 'suaves', 'musica', 'guitarra', 'alegre', 'alegres', 'calido', 'calida', 'ritmo', 'tranquilo', 'tranquila',
  'fondo', 'acustico', 'acustica', 'voz', 'voces', 'segundos', 'instrumentos', 'animo', 'dulce', 'fresco', 'fresca',
  'relajado', 'relajada', 'lento', 'lenta', 'rapido', 'festivo', 'festiva', 'navideno', 'navidena', 'evento',
]);

const INGLES = new Set([
  'the', 'with', 'and', 'of', 'for', 'in', 'to', 'soft', 'music', 'guitar', 'warm', 'upbeat', 'acoustic', 'piano',
  'beat', 'beats', 'chill', 'gentle', 'light', 'instrumental', 'vocals', 'strings', 'cheerful', 'relaxed', 'lofi',
  'seconds', 'tempo', 'mood', 'background', 'bright', 'happy', 'calm', 'slow', 'fast', 'playful', 'festive', 'christmas',
  'ukulele', 'drums', 'percussion', 'bass', 'melody', 'groove', 'cozy', 'morning', 'garden', 'track', 'feel', 'vibe',
]);

/** Nombres que pueden ir en un prompt en inglés aunque lleven acento (la marca). */
const NOMBRES = new Set(['cafe', 'markana']);

const CON_ACENTO = /[áéíóúñ]/;

/** Sin acentos ni ñ, para buscar en las listas: «cálido» → «calido». */
function base(palabra: string): string {
  return palabra.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** ¿El texto parece estar en inglés? Vacío, no. */
export function pareceIngles(texto: string): boolean {
  const t = texto.trim();
  if (!t) return false;
  const palabras = t.toLowerCase().replace(/lo-fi/g, 'lofi').match(/[a-záéíóúüñ]+/g) ?? [];
  let es = /[¿¡]/.test(t) ? 1 : 0;
  let en = 0;
  for (const p of palabras) {
    const b = base(p);
    if (NOMBRES.has(b)) continue;
    if (ESPANOL.has(b) || CON_ACENTO.test(p)) es++;
    if (INGLES.has(b)) en++;
  }
  return es === 0 || en > es;
}
