// Subtítulos del video (Paso 8.5 y skill del Editor de video): como mucho 2 líneas de 32
// caracteres. Se queman en el video con un archivo .ass (DM Sans Medium en verde Markana sobre
// una caja negra, un par aprobado del libro, D130) y se guardan en WebVTT para el panel (HU-23).

import { COLOR } from '@agencia/estilo';

export interface Subtitulo {
  desde_s: number;
  hasta_s: number;
  /** Una o dos líneas separadas por \n. */
  texto: string;
}

export const MAX_CARACTERES_LINEA = 32;
export const MAX_LINEAS = 2;

/** Parte un texto en bloques de hasta 2 líneas de 32 caracteres, sin cortar palabras. */
export function bloquesDeSubtitulo(texto: string, max = MAX_CARACTERES_LINEA, lineas = MAX_LINEAS): string[] {
  const palabras = texto.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const renglones: string[] = [];
  let actual = '';
  for (const p of palabras) {
    // Una palabra más larga que el renglón se corta (no pasa en español, pero un enlace sí).
    const trozos = p.length > max ? (p.match(new RegExp(`.{1,${max}}`, 'g')) ?? [p]) : [p];
    for (const t of trozos) {
      if (!actual) actual = t;
      else if (actual.length + 1 + t.length <= max) actual += ` ${t}`;
      else {
        renglones.push(actual);
        actual = t;
      }
    }
  }
  if (actual) renglones.push(actual);
  const bloques: string[] = [];
  for (let i = 0; i < renglones.length; i += lineas) bloques.push(renglones.slice(i, i + lineas).join('\n'));
  return bloques;
}

/** Reparte el tiempo de una línea hablada entre sus bloques, según cuántas letras tiene cada uno. */
export function subtitulosDeLinea(texto: string, desde: number, segundos: number): Subtitulo[] {
  const bloques = bloquesDeSubtitulo(texto);
  const total = bloques.reduce((s, b) => s + b.replace(/\n/g, '').length, 0) || 1;
  let t = desde;
  return bloques.map((b, i) => {
    const largo = (segundos * b.replace(/\n/g, '').length) / total;
    const s = { desde_s: redondear(t), hasta_s: redondear(i === bloques.length - 1 ? desde + segundos : t + largo), texto: b };
    t += largo;
    return s;
  });
}

const redondear = (n: number) => Math.round(n * 100) / 100;

function reloj(s: number, separador: '.' | ','): string {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const seg = Math.floor((ms % 60_000) / 1000);
  const resto = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(seg).padStart(2, '0')}${separador}${String(resto).padStart(3, '0')}`;
}

/** WebVTT para el reproductor del panel (subtítulos activables, HU-23). */
export function vttDe(subs: Subtitulo[]): string {
  const cuerpo = subs.map((s, i) => `${i + 1}\n${reloj(s.desde_s, '.')} --> ${reloj(s.hasta_s, '.')}\n${s.texto}`).join('\n\n');
  return `WEBVTT\n\n${cuerpo}\n`;
}

/** #RRGGBB → &HAABBGGRR de ASS (AA = 00, opaco). */
export function colorAss(hex: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`Color inválido: ${hex}`);
  return `&H00${m[3]}${m[2]}${m[1]}`.toUpperCase();
}

const escaparAss = (t: string) => t.replace(/\\/g, '\\\\').replace(/[{}]/g, '').replace(/\n/g, '\\N');

/**
 * Archivo .ass con el estilo de la marca: DM Sans Medium, verde Markana sobre caja negra,
 * abajo al centro y por encima de la zona del logo y de la barra de Instagram.
 */
export function assDe(subs: Subtitulo[], ancho: number, alto: number): string {
  const tamano = Math.round(ancho * 0.058);
  const margenAbajo = Math.round(alto * 0.16);
  const verde = colorAss(COLOR.verdeMarkana);
  const negro = colorAss(COLOR.negro);
  return [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${ancho}`,
    `PlayResY: ${alto}`,
    'WrapStyle: 2',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Marca,DM Sans Medium,${tamano},${verde},${verde},${negro},${negro},0,0,0,0,100,100,0,0,3,${Math.round(tamano * 0.28)},0,2,80,80,${margenAbajo},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...subs.map((s) => `Dialogue: 0,${reloj(s.desde_s, '.').slice(1, -1)},${reloj(s.hasta_s, '.').slice(1, -1)},Marca,,0,0,0,,${escaparAss(s.texto)}`),
    '',
  ].join('\n');
}
