// Qué fotos del libro de marca recibe cada prompt de imagen o de video (D166).
//
// Antes, toda la pieza mandaba una sola referencia: la primera de su lista, aunque fuera el logo.
// Con el logo como referencia y «el producto debe verse igual», Gemini inventó un carrito y le
// dibujó el logo mal escrito. Ahora:
//   - cada prompt recibe las referencias que nombra, en su orden (hasta 3 en imagen, 1 en video);
//   - nunca un logo ni un patrón: el logo lo pone la plantilla o el editor; del libro de marca,
//     tampoco sus fotos de estilo, solo productos y empaques (D168);
//   - si no nombra ninguna, va el primer producto o empaque de la pieza;
//   - con foto_subida, la foto del dueño va siempre primero;
//   - en el texto, cada código se cambia por «reference image N» (el modelo no sabe qué es un
//     código) y los que no se mandan se quitan.

export interface FilaReferencia {
  id: string;
  archivo: string;
  origen: string;
  categoria: string;
}

/** Categorías que nunca se mandan como referencia de un medio. */
export const CATEGORIAS_FUERA = new Set(['logo', 'patron']);

/**
 * Del libro de marca solo van los productos y los empaques. Sus fotos de estilo (jardín, mesa de
 * lino, brindis) se describen en el prompt: como imagen, Gemini copiaba sus esquinas redondeadas y
 * el logo de los vasos (D168). Las fotos que sube el dueño sí van.
 */
export function seMandaComoImagen(f: FilaReferencia): boolean {
  if (CATEGORIAS_FUERA.has(f.categoria)) return false;
  return f.origen === 'subida' || f.categoria === 'producto' || f.categoria === 'empaque';
}
export const MAX_REFERENCIAS_IMAGEN = 3;
export const MAX_REFERENCIAS_VIDEO = 1;

const UUID_EN_TEXTO = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Los códigos de referencia que aparecen en un texto, en orden y sin repetir. */
export function uuidsEnTexto(texto: string): string[] {
  return [...new Set((texto.match(UUID_EN_TEXTO) ?? []).map((x) => x.toLowerCase()))];
}

/**
 * Elige las referencias de un prompt y reescribe su texto.
 * `fotoBase` es el id de la foto del dueño con foto_subida (va primero).
 */
export function referenciasDePrompt(
  prompt: string,
  filas: FilaReferencia[],
  max: number,
  fotoBase: string | null = null,
): { prompt: string; ids: string[] } {
  const usables = filas.filter(seMandaComoImagen);
  const porId = new Map(usables.map((f) => [f.id.toLowerCase(), f]));
  const elegidas: string[] = [];
  const agregar = (id: string | null | undefined) => {
    const k = id?.toLowerCase();
    if (k && porId.has(k) && !elegidas.includes(k) && elegidas.length < max) elegidas.push(k);
  };
  agregar(fotoBase);
  for (const id of uuidsEnTexto(prompt)) agregar(id);
  if (!elegidas.length) {
    agregar((usables.find((f) => f.categoria === 'producto' || f.categoria === 'empaque') ?? usables[0])?.id);
  }

  const texto = prompt
    .replace(
      /((?:from|of|like|in|as in|matching)\s+)?(?:the\s+)?(?:reference(?:\s+image)?\s+)?\(?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\)?/gi,
      (_todo, previa: string | undefined, id: string) => {
        const n = elegidas.indexOf(id.toLowerCase());
        return n === -1 ? '' : `${previa ?? ''}reference image ${n + 1}`;
      },
    )
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/,\s*,/g, ',')
    .trim();
  return { prompt: texto, ids: elegidas.map((k) => porId.get(k)!.id) };
}

/**
 * ¿El texto pide la tarjeta de cierre o el logo? El editor ya monta el cierre con el logo oficial:
 * generarlo con IA gasta y arriesga un logo mal dibujado (D166). «no logo» y «no text» no cuentan.
 */
export function pideCierreOLogo(texto: string): boolean {
  const t = texto
    .toLowerCase()
    .replace(/\b(no|without|sin)\s+(any\s+)?(text|texts|logos?|watermarks?|texto|textos)\b/g, ' ')
    .replace(/\bunbranded\b/g, ' ');
  return /\bend[\s-]?card\b|\btitle card\b|\bclosing card\b|\boutro\b|\bend screen\b|\bofficial\b[^.]*\blogo\b|\blogo\b[^.]*\b(card|screen|centered|animated|reveal)\b|tarjeta (final|de cierre|2d)|pantalla final|cierre con (el )?logo|logo (centrado|animado)/.test(
    t,
  );
}
