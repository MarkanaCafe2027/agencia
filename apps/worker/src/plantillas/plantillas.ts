// Las 7 plantillas del libro de marca (E1b, D96 a D99). Cada una recibe sus datos y una forma de
// leer los archivos de marca, y entrega un JPEG del tamaño de su red. El texto y el logo los pone
// siempre la plantilla, nunca la IA.
//
// Reglas comunes: títulos en Fredoka mayúsculas y como mucho dos líneas; textos en DM Sans; solo
// pares de color del libro (letras.ts); el logo siempre abajo a la derecha, en la misma caja para
// cada formato, en la versión que corresponde al fondo y sin deformarlo.

import { z } from 'zod';
import { COLOR, FORMATOS } from '@agencia/estilo';
import { ErrorPlantilla, ajustar, ancho, altoMayuscula, preparar, revisarCaracteres, trazo, type Letra } from './letras.js';
import { ajustarImagen, bordePildora, componer, estrella, rect, svg, type Caja, type Capa } from './lienzo.js';
import { FOTOS_POR_DEFECTO, LOGOS, PATRON_VERDE, type LeerArchivo } from './recursos.js';

const M = 72;

type Formato = 'post' | 'historia';
const TAMANO: Record<Formato, [number, number]> = {
  post: FORMATOS.instagram_post,
  historia: FORMATOS.instagram_historia_reel,
};

/**
 * Caja del logo, anclada abajo a la derecha. En historias sube 270 px para quedar fuera de la
 * barra de respuesta de Instagram. 180 px de alto: el círculo nunca baja de su mínimo (170 px).
 */
export const CAJA_LOGO: Record<Formato, { derecha: number; abajo: number; ancho: number; alto: number }> = {
  post: { derecha: 64, abajo: 64, ancho: 260, alto: 180 },
  historia: { derecha: 64, abajo: 270, ancho: 260, alto: 180 },
};

async function logo(leer: LeerArchivo, version: keyof typeof LOGOS, formato: Formato): Promise<{ capa: Capa; caja: Caja }> {
  const [W, H] = TAMANO[formato];
  const c = CAJA_LOGO[formato];
  const { imagen, ancho: w, alto: h } = await ajustarImagen(await leer(LOGOS[version]), c.ancho, c.alto, { modo: 'contener' });
  const x = W - c.derecha - w;
  const y = H - c.abajo - h;
  return { capa: { imagen, x, y }, caja: { x, y, ancho: w, alto: h } };
}

async function foto(origen: Buffer, c: Caja, fondo: string, radio = 0): Promise<Capa> {
  const { imagen } = await ajustarImagen(origen, c.ancho, c.alto, { modo: 'cubrir', fondo, radio });
  return { imagen, x: c.x, y: c.y };
}

interface Bloque {
  lineas: string[];
  letra: Letra;
  tamano: number;
  arriba: number;
  x: number;
  colores: string[];
  sobre: string;
  alinear?: 'izquierda' | 'centro' | 'derecha';
  interlinea?: number;
}

/** Dibuja líneas de texto desde `arriba`; devuelve los trazos y dónde termina el bloque. */
function bloque(b: Bloque): { trazos: string[]; abajo: number } {
  const paso = b.tamano * (b.interlinea ?? 1.08);
  const subida = b.letra.startsWith('titulo') ? altoMayuscula(b.letra, b.tamano) : b.tamano * 0.78;
  const trazos = b.lineas.map((linea, i) =>
    trazo({
      texto: linea, letra: b.letra, tamano: b.tamano, x: b.x, y: b.arriba + subida + i * paso,
      color: b.colores[Math.min(i, b.colores.length - 1)], sobre: b.sobre, alinear: b.alinear,
    }),
  );
  const abajo = b.arriba + subida + (b.lineas.length - 1) * paso + (b.letra.startsWith('titulo') ? 0 : b.tamano * 0.24);
  return { trazos, abajo };
}

/** Altura de un bloque sin dibujarlo (para anclarlo por abajo). */
function altoBloque(n: number, letra: Letra, tamano: number, interlinea = 1.08): number {
  const subida = letra.startsWith('titulo') ? altoMayuscula(letra, tamano) : tamano * 0.78;
  return subida + (n - 1) * tamano * interlinea + (letra.startsWith('titulo') ? 0 : tamano * 0.24);
}

interface Pildora {
  texto: string;
  letra: Letra;
  tamano: number;
  alto: number;
  relleno: number;
  x: number;
  y: number;
  color: string;
  fondo?: string;
  borde?: string;
  /** Color detrás de la píldora (para validar el texto cuando no tiene relleno). */
  sobre: string;
  centrada?: boolean;
}

/** Botón o etiqueta en forma de píldora. Con `centrada`, x es el centro. */
function pildora(p: Pildora): { trazos: string[]; caja: Caja } {
  const t = preparar(p.texto, p.letra);
  const w = Math.ceil(ancho(t, p.letra, p.tamano) + 2 * p.relleno);
  const x = p.centrada ? p.x - w / 2 : p.x;
  const caja = { x, y: p.y, ancho: w, alto: p.alto };
  const trazos: string[] = [];
  if (p.fondo) trazos.push(rect(caja, p.fondo, p.alto / 2));
  if (p.borde) trazos.push(bordePildora(caja, p.borde, 3));
  trazos.push(
    trazo({
      texto: t, letra: p.letra, tamano: p.tamano, x: x + p.relleno, y: p.y + (p.alto + altoMayuscula(p.letra, p.tamano)) / 2,
      color: p.color, sobre: p.fondo ?? p.sobre,
    }),
  );
  return { trazos, caja };
}

/** Título de una o dos líneas: con `destacado`, la primera línea es el título y la segunda el destacado. */
function titulo(texto: string, destacado: string | undefined, a: { anchoMax: number; tamanoMax: number; tamanoMin: number }) {
  const base = { letra: 'titulo' as const, anchoMax: a.anchoMax, tamanoMax: a.tamanoMax, tamanoMin: a.tamanoMin };
  if (!destacado) return ajustar(texto, { ...base, maxLineas: 2, que: 'el título' });
  const uno = ajustar(texto, { ...base, maxLineas: 1, que: 'el título' });
  const dos = ajustar(destacado, { ...base, maxLineas: 1, que: 'el destacado' });
  return { lineas: [...uno.lineas, ...dos.lineas], tamano: Math.min(uno.tamano, dos.tamano) };
}

function noCabe(que: string): never {
  throw new ErrorPlantilla('TEXTO_LARGO', `${que} no entra en la plantilla: acorta el texto`);
}

const archivo = z.instanceof(Buffer);
const texto = (max: number) => z.string().trim().min(1).max(max);

// ───────────────────────────── Posts de 1080x1350 ─────────────────────────────

const datosProducto = z.object({
  etiqueta: texto(24),
  titulo: texto(40),
  destacado: texto(40).optional(),
  linea: texto(90),
  foto: archivo,
});

/** Foto arriba y franja negra abajo con etiqueta verde, nombre en blanco y verde, una línea y el logo blanco. */
async function postProducto(d: z.infer<typeof datosProducto>, leer: LeerArchivo): Promise<Buffer> {
  const [W, H] = TAMANO.post;
  const FRANJA = 880;
  const marca = await logo(leer, 'blanco', 'post');
  const etiqueta = pildora({
    texto: d.etiqueta, letra: 'textoMedio', tamano: 26, alto: 50, relleno: 22, x: M, y: FRANJA + 48,
    color: COLOR.negro, fondo: COLOR.verdeMarkana, sobre: COLOR.negro,
  });
  const t = titulo(d.titulo, d.destacado, { anchoMax: W - 2 * M, tamanoMax: 84, tamanoMin: 52 });
  const tit = bloque({
    lineas: t.lineas, letra: 'titulo', tamano: t.tamano, arriba: FRANJA + 48 + 50 + 36, x: M,
    colores: [COLOR.blanco, COLOR.verdeMarkana], sobre: COLOR.negro,
  });
  const l = ajustar(d.linea, { letra: 'texto', anchoMax: marca.caja.x - M - 32, maxLineas: 2, tamanoMax: 30, tamanoMin: 26, que: 'la línea' });
  const alto = altoBloque(l.lineas.length, 'texto', l.tamano, 1.3);
  const arribaLinea = marca.caja.y + marca.caja.alto - alto;
  if (tit.abajo + 24 > arribaLinea) noCabe('El nombre con la línea');
  const lin = bloque({ lineas: l.lineas, letra: 'texto', tamano: l.tamano, arriba: arribaLinea, x: M, colores: [COLOR.blanco], sobre: COLOR.negro, interlinea: 1.3 });
  return componer(W, H, COLOR.negro, [
    await foto(d.foto, { x: 0, y: 0, ancho: W, alto: FRANJA }, COLOR.negro),
    svg(W, H, [rect({ x: 0, y: FRANJA, ancho: W, alto: H - FRANJA }, COLOR.negro), ...etiqueta.trazos, ...tit.trazos, ...lin.trazos]),
    marca.capa,
  ]);
}

const datosFrase = z.object({
  frase: texto(120),
  boton: texto(32).default('Conversemos por WhatsApp'),
});

/** Verde Markana con el patrón de íconos, la frase en Fredoka negra y el botón negro. */
async function postFrase(d: z.infer<typeof datosFrase>, leer: LeerArchivo): Promise<Buffer> {
  const [W, H] = TAMANO.post;
  const marca = await logo(leer, 'negro', 'post');
  const f = ajustar(d.frase, { letra: 'titulo', anchoMax: W - 2 * 96, maxLineas: 4, tamanoMax: 96, tamanoMin: 56, que: 'la frase' });
  const alto = altoBloque(f.lineas.length, 'titulo', f.tamano);
  const fr = bloque({ lineas: f.lineas, letra: 'titulo', tamano: f.tamano, arriba: 560 - alto / 2, x: W / 2, colores: [COLOR.negro], sobre: COLOR.verdeMarkana, alinear: 'centro' });
  const boton = pildora({
    texto: d.boton, letra: 'textoMedio', tamano: 34, alto: 100, relleno: 52, x: W / 2, y: 1000,
    color: COLOR.blanco, fondo: COLOR.negro, sobre: COLOR.verdeMarkana, centrada: true,
  });
  if (boton.caja.ancho > W - 2 * M) noCabe('El botón');
  const patron = await ajustarImagen(await leer(PATRON_VERDE), W, H, { modo: 'cubrir', fondo: COLOR.verdeMarkana });
  return componer(W, H, COLOR.verdeMarkana, [{ imagen: patron.imagen, x: 0, y: 0 }, svg(W, H, [...fr.trazos, ...boton.trazos]), marca.capa]);
}

const datosEvento = z.object({
  titulo: texto(40),
  destacado: texto(40).optional(),
  etiquetas: z.array(texto(24)).min(1).max(5),
  foto: archivo.optional(),
});

/** Fondo negro, título en blanco y verde, etiquetas en píldora y la foto del carrito. */
async function postEvento(d: z.infer<typeof datosEvento>, leer: LeerArchivo): Promise<Buffer> {
  const [W, H] = TAMANO.post;
  const marca = await logo(leer, 'blanco', 'post');
  const t = titulo(d.titulo, d.destacado, { anchoMax: W - 2 * M, tamanoMax: 96, tamanoMin: 60 });
  const tit = bloque({ lineas: t.lineas, letra: 'titulo', tamano: t.tamano, arriba: 110, x: M, colores: [COLOR.blanco, COLOR.verdeMarkana], sobre: COLOR.negro });
  const trazos = [...tit.trazos];
  let x = M;
  let y = tit.abajo + 44;
  let filas = 1;
  for (const e of d.etiquetas) {
    const prueba = pildora({ texto: e, letra: 'textoMedio', tamano: 28, alto: 62, relleno: 30, x: 0, y: 0, color: COLOR.blanco, borde: COLOR.verdeMarkana, sobre: COLOR.negro });
    if (x > M && x + prueba.caja.ancho > W - M) {
      x = M;
      y += 62 + 16;
      filas += 1;
    }
    if (filas > 2 || prueba.caja.ancho > W - 2 * M) noCabe('Las etiquetas');
    const p = pildora({ texto: e, letra: 'textoMedio', tamano: 28, alto: 62, relleno: 30, x, y, color: COLOR.blanco, borde: COLOR.verdeMarkana, sobre: COLOR.negro });
    trazos.push(...p.trazos);
    x += p.caja.ancho + 16;
  }
  const cajaFoto = { x: M, y: y + 62 + 48, ancho: W - 2 * M, alto: 0 };
  cajaFoto.alto = marca.caja.y - 40 - cajaFoto.y;
  if (cajaFoto.alto < 300) noCabe('El título con las etiquetas');
  const origen = d.foto ?? (await leer(FOTOS_POR_DEFECTO.carrito));
  return componer(W, H, COLOR.negro, [svg(W, H, trazos), await foto(origen, cajaFoto, COLOR.negro, 36), marca.capa]);
}

const datosTestimonio = z.object({
  frase: texto(220),
  autor: texto(60),
  /** Foto real del evento: los testimonios nunca se inventan (CLAUDE.md). */
  foto: archivo,
});

/** Foto real con una tarjeta blanca de 5 estrellas y la frase del cliente. */
async function postTestimonio(d: z.infer<typeof datosTestimonio>, leer: LeerArchivo): Promise<Buffer> {
  const [W, H] = TAMANO.post;
  const marca = await logo(leer, 'circulo', 'post');
  const tarjeta = { x: 40, y: 0, ancho: W - 80, alto: 0 };
  const dentro = tarjeta.x + 48;
  const f = ajustar(`«${d.frase}»`, { letra: 'textoMedio', anchoMax: tarjeta.ancho - 96, maxLineas: 5, tamanoMax: 40, tamanoMin: 30, que: 'la frase' });
  const altoFrase = altoBloque(f.lineas.length, 'textoMedio', f.tamano, 1.3);
  const arribaFrase = marca.caja.y - 32 - altoFrase;
  const fr = bloque({ lineas: f.lineas, letra: 'textoMedio', tamano: f.tamano, arriba: arribaFrase, x: dentro, colores: [COLOR.negro], sobre: COLOR.blanco, interlinea: 1.3 });
  const a = ajustar(d.autor, { letra: 'texto', anchoMax: marca.caja.x - 24 - dentro, maxLineas: 1, tamanoMax: 30, tamanoMin: 24, que: 'el nombre' });
  const au = bloque({
    lineas: a.lineas, letra: 'texto', tamano: a.tamano, arriba: marca.caja.y + marca.caja.alto / 2 - a.tamano / 2, x: dentro,
    colores: [COLOR.negro], sobre: COLOR.blanco,
  });
  const yEstrellas = arribaFrase - 32 - 20;
  const estrellas = Array.from({ length: 5 }, (_, i) => estrella(dentro + 20 + i * 48, yEstrellas, 20, COLOR.verdeOscuro));
  tarjeta.y = yEstrellas - 20 - 44;
  tarjeta.alto = H - 40 - tarjeta.y;
  if (tarjeta.y < 160) noCabe('La frase');
  return componer(W, H, COLOR.blanco, [
    await foto(d.foto, { x: 0, y: 0, ancho: W, alto: H }, COLOR.blanco),
    svg(W, H, [rect(tarjeta, COLOR.blanco, 32), ...estrellas, ...fr.trazos, ...au.trazos]),
    marca.capa,
  ]);
}

// ──────────────────────────── Historias de 1080x1920 ───────────────────────────

const datosEncuesta = z.object({
  pregunta: texto(70),
  apoyo: texto(40).optional(),
});

/**
 * Menta claro con la pregunta en Fredoka negra y un espacio blanco donde va el sticker de
 * encuesta, que se pone a mano en Instagram (D98).
 */
async function historiaEncuesta(d: z.infer<typeof datosEncuesta>, leer: LeerArchivo): Promise<Buffer> {
  const [W, H] = TAMANO.historia;
  const marca = await logo(leer, 'negro', 'historia');
  const trazos: string[] = [];
  let arriba = 300;
  if (d.apoyo) {
    const a = ajustar(d.apoyo, { letra: 'textoMedio', anchoMax: W - 2 * M, maxLineas: 1, tamanoMax: 38, tamanoMin: 30, que: 'la línea de apoyo' });
    const ap = bloque({ lineas: a.lineas, letra: 'textoMedio', tamano: a.tamano, arriba, x: W / 2, colores: [COLOR.negro], sobre: COLOR.mentaClaro, alinear: 'centro' });
    trazos.push(...ap.trazos);
    arriba = ap.abajo + 32;
  }
  const p = ajustar(d.pregunta, { letra: 'titulo', anchoMax: W - 2 * M, maxLineas: 2, tamanoMax: 100, tamanoMin: 60, que: 'la pregunta' });
  const pr = bloque({ lineas: p.lineas, letra: 'titulo', tamano: p.tamano, arriba, x: W / 2, colores: [COLOR.negro], sobre: COLOR.mentaClaro, alinear: 'centro' });
  trazos.push(...pr.trazos);
  const espacio = { x: 140, y: pr.abajo + 96, ancho: W - 280, alto: 460 };
  trazos.push(rect(espacio, COLOR.blanco, 40));
  return componer(W, H, COLOR.mentaClaro, [svg(W, H, trazos), marca.capa]);
}

const datosReserva = z.object({
  titulo: texto(40).default('Reserva tu fecha'),
  linea: texto(80).optional(),
  boton: texto(24).default('Escríbenos'),
  foto: archivo.optional(),
});

/** Verde con el patrón, «Reserva tu fecha», el vaso al centro y el botón negro «Escríbenos». */
async function historiaReserva(d: z.infer<typeof datosReserva>, leer: LeerArchivo): Promise<Buffer> {
  const [W, H] = TAMANO.historia;
  const marca = await logo(leer, 'negro', 'historia');
  const t = ajustar(d.titulo, { letra: 'titulo', anchoMax: W - 2 * M, maxLineas: 2, tamanoMax: 120, tamanoMin: 72, que: 'el título' });
  const tit = bloque({ lineas: t.lineas, letra: 'titulo', tamano: t.tamano, arriba: 290, x: W / 2, colores: [COLOR.negro], sobre: COLOR.verdeMarkana, alinear: 'centro' });
  const trazos = [...tit.trazos];
  let abajo = tit.abajo;
  if (d.linea) {
    const l = ajustar(d.linea, { letra: 'texto', anchoMax: W - 2 * M, maxLineas: 2, tamanoMax: 40, tamanoMin: 32, que: 'la línea' });
    const li = bloque({ lineas: l.lineas, letra: 'texto', tamano: l.tamano, arriba: abajo + 52, x: W / 2, colores: [COLOR.negro], sobre: COLOR.verdeMarkana, alinear: 'centro', interlinea: 1.3 });
    trazos.push(...li.trazos);
    abajo = li.abajo;
  }
  const vaso = { x: (W - 600) / 2, y: abajo + 56, ancho: 600, alto: 600 };
  const boton = pildora({
    texto: d.boton, letra: 'textoMedio', tamano: 44, alto: 116, relleno: 64, x: W / 2, y: vaso.y + vaso.alto + 56,
    color: COLOR.blanco, fondo: COLOR.negro, sobre: COLOR.verdeMarkana, centrada: true,
  });
  if (boton.caja.y + boton.caja.alto > marca.caja.y - 40) noCabe('El título con la línea');
  trazos.push(...boton.trazos);
  const patron = await ajustarImagen(await leer(PATRON_VERDE), W, H, { modo: 'cubrir', fondo: COLOR.verdeMarkana });
  const origen = d.foto ?? (await leer(FOTOS_POR_DEFECTO.vaso));
  return componer(W, H, COLOR.verdeMarkana, [
    { imagen: patron.imagen, x: 0, y: 0 },
    await foto(origen, vaso, COLOR.verdeMarkana, 48),
    svg(W, H, trazos),
    marca.capa,
  ]);
}

const producto = z.object({
  nombre: texto(60),
  para: z.enum(['adultos', 'niños']),
  precio: z.number().positive().nullable(),
});
const datosMenu = z.object({
  titulo: texto(30).default('Nuestro menú'),
  productos: z.array(producto).min(1).max(12),
});

/** Precio en soles: «S/ 12» o «S/ 12.50». */
export function precioEnSoles(p: number): string {
  return `S/ ${Number.isInteger(p) ? p : p.toFixed(2)}`;
}

/**
 * Blanco con el título en verde oscuro y la lista de la ficha (marca.productos), separada en
 * adultos y niños. Sin precios en la ficha no se escribe ninguno y el botón invita a cotizar (D99).
 */
async function historiaMenu(d: z.infer<typeof datosMenu>, leer: LeerArchivo): Promise<Buffer> {
  const [W, H] = TAMANO.historia;
  const marca = await logo(leer, 'negro', 'historia');
  const t = ajustar(d.titulo, { letra: 'titulo', anchoMax: W - 2 * M, maxLineas: 2, tamanoMax: 104, tamanoMin: 64, que: 'el título' });
  const tit = bloque({ lineas: t.lineas, letra: 'titulo', tamano: t.tamano, arriba: 290, x: M, colores: [COLOR.verdeOscuro], sobre: COLOR.blanco });
  const trazos = [...tit.trazos];
  const conPrecio = d.productos.some((p) => p.precio !== null);
  const boton = pildora({
    texto: conPrecio ? 'Reserva tu fecha por WhatsApp' : 'Cotiza tu evento por WhatsApp',
    letra: 'textoMedio', tamano: 36, alto: 96, relleno: 44, x: W / 2, y: marca.caja.y - 48 - 96,
    color: COLOR.blanco, fondo: COLOR.negro, sobre: COLOR.blanco, centrada: true,
  });
  let y = tit.abajo + 40;
  for (const [para, nombre] of [['adultos', 'Para adultos'], ['niños', 'Para niños']] as const) {
    const grupo = d.productos.filter((p) => p.para === para);
    if (!grupo.length) continue;
    const g = bloque({ lineas: [preparar(nombre, 'tituloMedio')], letra: 'tituloMedio', tamano: 46, arriba: y + 84, x: M, colores: [COLOR.negro], sobre: COLOR.blanco });
    trazos.push(...g.trazos);
    y = g.abajo + 16;
    for (const p of grupo) {
      const precio = p.precio === null ? null : precioEnSoles(p.precio);
      if (precio) revisarCaracteres(precio, 'titulo');
      const anchoPrecio = precio ? ancho(precio, 'titulo', 44) + 32 : 0;
      const n = ajustar(p.nombre, { letra: 'texto', anchoMax: W - 2 * M - anchoPrecio, maxLineas: 2, tamanoMax: 44, tamanoMin: 34, que: `«${p.nombre}»` });
      const it = bloque({ lineas: n.lineas, letra: 'texto', tamano: n.tamano, arriba: y + 32, x: M, colores: [COLOR.negro], sobre: COLOR.blanco, interlinea: 1.25 });
      trazos.push(...it.trazos);
      if (precio) {
        trazos.push(trazo({ texto: precio, letra: 'titulo', tamano: 44, x: W - M, y: y + 32 + n.tamano * 0.78, color: COLOR.verdeOscuro, sobre: COLOR.blanco, alinear: 'derecha' }));
      }
      y = it.abajo;
    }
  }
  if (y + 48 > boton.caja.y) throw new ErrorPlantilla('TEXTO_LARGO', 'El menú no entra en la historia: deja menos productos');
  trazos.push(...boton.trazos);
  return componer(W, H, COLOR.blanco, [svg(W, H, trazos), marca.capa]);
}

// ─────────────────────────────────── Registro ──────────────────────────────────

function plantilla<S extends z.ZodType>(formato: Formato, datos: S, dibujar: (d: z.output<S>, leer: LeerArchivo) => Promise<Buffer>) {
  const [ancho, alto] = TAMANO[formato];
  return { formato, ancho, alto, datos, dibujar };
}

export const PLANTILLAS = {
  post_producto: plantilla('post', datosProducto, postProducto),
  post_frase: plantilla('post', datosFrase, postFrase),
  post_evento: plantilla('post', datosEvento, postEvento),
  post_testimonio: plantilla('post', datosTestimonio, postTestimonio),
  historia_encuesta: plantilla('historia', datosEncuesta, historiaEncuesta),
  historia_reserva: plantilla('historia', datosReserva, historiaReserva),
  historia_menu: plantilla('historia', datosMenu, historiaMenu),
};

export type NombrePlantilla = keyof typeof PLANTILLAS;
export type DatosPlantilla<N extends NombrePlantilla> = z.input<(typeof PLANTILLAS)[N]['datos']>;

/** Arma una pieza con una plantilla. Datos que no cumplen: ErrorPlantilla DATOS_INVALIDOS. */
export async function renderizar<N extends NombrePlantilla>(nombre: N, datos: DatosPlantilla<N>, leer: LeerArchivo): Promise<Buffer> {
  const p = PLANTILLAS[nombre] as unknown as ReturnType<typeof plantilla<z.ZodType>> | undefined;
  if (!p) throw new ErrorPlantilla('PLANTILLA_DESCONOCIDA', `No existe la plantilla ${String(nombre)}`);
  const r = p.datos.safeParse(datos);
  if (!r.success) {
    const i = r.error.issues[0];
    const campo = i.path.join('.') || 'los datos';
    const problema =
      i.code === 'too_big' ? `es muy largo (máximo ${String(i.maximum)})`
      : i.code === 'too_small' ? 'está vacío o es muy corto'
      : i.code === 'invalid_type' ? 'falta o no es válido'
      : 'no es válido';
    throw new ErrorPlantilla('DATOS_INVALIDOS', `${String(nombre)}: ${campo} ${problema}`);
  }
  return p.dibujar(r.data, leer);
}
