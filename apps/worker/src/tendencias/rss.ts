// Lector mínimo de RSS 2.0: los <item> con su título, enlace, fecha y las etiquetas que se pidan.
// Basta para los feeds de Google Trends y de los diarios (D145); no valida el XML completo.

export interface ItemRss {
  titulo: string;
  enlace: string | null;
  fecha: Date | null;
  campos: Record<string, string[]>;
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodificar(texto: string): string {
  return texto
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Todos los valores de <etiqueta> (con prefijo, como ht:news_item_url) dentro de un bloque. */
function valores(bloque: string, etiqueta: string): string[] {
  const re = new RegExp(`<${escapar(etiqueta)}(?:\\s[^>]*)?>([\\s\\S]*?)</${escapar(etiqueta)}>`, 'g');
  return [...bloque.matchAll(re)].map((m) => decodificar(m[1]));
}

export function leerRss(xml: string, etiquetas: string[] = []): ItemRss[] {
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/g)].flatMap((m) => {
    const b = m[1];
    const titulo = valores(b, 'title')[0] ?? '';
    if (!titulo) return [];
    const enlace = valores(b, 'link')[0] || null;
    const fechaTexto = valores(b, 'pubDate')[0];
    const fecha = fechaTexto ? new Date(fechaTexto) : null;
    return [{
      titulo,
      enlace: enlace && /^https?:\/\//.test(enlace) ? enlace : null,
      fecha: fecha && !Number.isNaN(fecha.getTime()) ? fecha : null,
      campos: Object.fromEntries(etiquetas.map((e) => [e, valores(b, e)])),
    }];
  });
}
