// Color de texto legible sobre el color de acento de la marca.
// Markana: negro sobre verde Markana (combinación permitida en tokens.json).

const NEGRO = COLOR.negro;
const BLANCO = COLOR.blanco;

function luminancia(hex: string): number {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(n.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Negro o blanco, el que contraste más con el fondo. */
export function textoSobre(fondo: string): string {
  return contraste(fondo, NEGRO) >= contraste(fondo, BLANCO) ? NEGRO : BLANCO;
}import { COLOR } from "@agencia/estilo";

