// Lyria solo acepta instrucciones en inglés: con español responde 400 «Unsupported language
// detected» (D163). Esta revisión es sencilla y no usa la red: un prompt con acentos, ñ, ¿ o ¡, o
// con más palabras típicas del español que del inglés, no pasa. Las palabras que existen en los dos
// idiomas («a», «no», «jazz») no cuentan para ninguno.

const SOLO_ESPANOL = /[áéíóúñ¿¡]/i;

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

/** ¿El texto parece estar en inglés? Vacío, no. */
export function pareceIngles(texto: string): boolean {
  const t = texto.trim();
  if (!t || SOLO_ESPANOL.test(t)) return false;
  const palabras = t.toLowerCase().replace(/lo-fi/g, 'lofi').match(/[a-z]+/g) ?? [];
  let es = 0;
  let en = 0;
  for (const p of palabras) {
    if (ESPANOL.has(p)) es++;
    if (INGLES.has(p)) en++;
  }
  return es === 0 || en > es;
}
