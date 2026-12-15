// Pruebas de las 7 plantillas (E1b). Usan archivos de marca de prueba hechos con sharp, así no
// dependen de las imágenes del libro (que no están en Git, D01).

import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { COLOR } from '@agencia/estilo';
import { ajustar, parPermitido, trazo } from '../../src/plantillas/letras.ts';
import {
  CAJA_LOGO, ErrorPlantilla, FOTOS_POR_DEFECTO, LOGOS, PATRON_VERDE, PLANTILLAS, precioEnSoles, renderizar,
  type LeerArchivo, type NombrePlantilla,
} from '../../src/plantillas/index.ts';

// Un color que no es de la marca, para encontrar el logo de prueba en la imagen.
const MARCADOR = { r: 255, g: 0, b: 255 };

const png = (ancho: number, alto: number, color: { r: number; g: number; b: number }) =>
  sharp({ create: { width: ancho, height: alto, channels: 3, background: color } }).png().toBuffer();

let archivos: Map<string, Buffer>;
const leer: LeerArchivo = async (ruta) => {
  const b = archivos.get(ruta);
  if (!b) throw new Error(`no existe ${ruta}`);
  return b;
};

beforeAll(async () => {
  archivos = new Map([
    [LOGOS.negro, await png(1839, 533, MARCADOR)],
    [LOGOS.blanco, await png(1839, 533, MARCADOR)],
    [LOGOS.circulo, await png(2000, 2000, MARCADOR)],
    [PATRON_VERDE, await png(505, 715, { r: 52, g: 194, b: 154 })],
    [FOTOS_POR_DEFECTO.carrito, await png(420, 740, { r: 240, g: 240, b: 235 })],
    [FOTOS_POR_DEFECTO.vaso, await png(752, 720, { r: 230, g: 240, b: 235 })],
  ]);
});

async function datosDePrueba(nombre: NombrePlantilla) {
  const foto = await png(1200, 1200, { r: 200, g: 220, b: 210 });
  const datos: Record<NombrePlantilla, unknown> = {
    post_producto: { etiqueta: 'Para tu evento', titulo: 'Frappé', destacado: 'de vainilla', linea: 'Hecho al momento.', foto },
    post_frase: { frase: 'Un buen café donde estés' },
    post_evento: { titulo: 'Tu evento', etiquetas: ['Cumpleaños', 'Empresas'] },
    post_testimonio: { frase: 'Frase real de un cliente.', autor: 'Cliente · evento', foto },
    historia_encuesta: { pregunta: '¿Café o frappé?' },
    historia_reserva: {},
    historia_menu: { productos: [{ nombre: 'Frappés', para: 'adultos', precio: null }, { nombre: 'Chocolatada', para: 'niños', precio: null }] },
  };
  return datos[nombre] as never;
}

const nombres = Object.keys(PLANTILLAS) as NombrePlantilla[];

describe('plantillas', () => {
  it('son las 7 del libro de marca, en 1080x1350 (post) o 1080x1920 (historia)', () => {
    expect(nombres).toEqual([
      'post_producto', 'post_frase', 'post_evento', 'post_testimonio', 'historia_encuesta', 'historia_reserva', 'historia_menu',
    ]);
    for (const n of nombres) {
      expect([PLANTILLAS[n].ancho, PLANTILLAS[n].alto]).toEqual(n.startsWith('post') ? [1080, 1350] : [1080, 1920]);
    }
  });

  it.each(nombres)('%s entrega un JPEG de su tamaño, sin metadatos, con el logo en su caja', async (nombre) => {
    const jpg = await renderizar(nombre, await datosDePrueba(nombre), leer);
    const meta = await sharp(jpg).metadata();
    expect(meta.format).toBe('jpeg');
    expect([meta.width, meta.height]).toEqual([PLANTILLAS[nombre].ancho, PLANTILLAS[nombre].alto]);
    expect(meta.exif).toBeUndefined();
    // Un punto dentro de la caja del logo (abajo a la derecha) para todas las versiones del logo.
    const caja = CAJA_LOGO[PLANTILLAS[nombre].formato];
    const x = PLANTILLAS[nombre].ancho - caja.derecha - 40;
    const y = PLANTILLAS[nombre].alto - caja.abajo - 30;
    const { data } = await sharp(jpg).extract({ left: x, top: y, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
    expect(Math.abs(data[0] - MARCADOR.r) + Math.abs(data[1] - MARCADOR.g) + Math.abs(data[2] - MARCADOR.b)).toBeLessThan(40);
  });

  it('un título de más de dos líneas no entra', async () => {
    const largo = 'Un frappé de vainilla con crema batida y chispas de chocolate para tu cumpleaños';
    await expect(renderizar('post_evento', { titulo: largo, etiquetas: ['Cumpleaños'] }, leer))
      .rejects.toMatchObject({ codigo: 'DATOS_INVALIDOS', message: 'post_evento: titulo es muy largo (máximo 40)' });
    expect(() => ajustar(largo, { letra: 'titulo', anchoMax: 936, maxLineas: 2, tamanoMax: 96, tamanoMin: 60, que: 'el título' })).toThrow(/2 líneas/);
  });

  it('con destacado, el título y el destacado van en una línea cada uno', () => {
    const r = ajustar('Frappé', { letra: 'titulo', anchoMax: 936, maxLineas: 1, tamanoMax: 84, tamanoMin: 52, que: 'el título' });
    expect(r.lineas).toEqual(['FRAPPÉ']);
  });

  it('un emoji en el texto de la imagen se rechaza en vez de salir como cuadrito', async () => {
    await expect(renderizar('post_frase', { frase: 'Un buen café ☕' }, leer)).rejects.toMatchObject({ codigo: 'CARACTER_NO_SOPORTADO' });
  });

  it('nunca menta ni menta claro como texto sobre blanco', () => {
    expect(parPermitido(COLOR.verdeMenta, COLOR.blanco)).toBe(false);
    expect(parPermitido(COLOR.mentaClaro, COLOR.blanco)).toBe(false);
    expect(parPermitido(COLOR.verdeMarkana, COLOR.celeste)).toBe(false);
    expect(parPermitido(COLOR.negro, COLOR.verdeMarkana)).toBe(true);
    expect(parPermitido(COLOR.verdeOscuro, COLOR.blanco)).toBe(true);
    expect(() => trazo({ texto: 'HOLA', letra: 'titulo', tamano: 40, x: 0, y: 40, color: COLOR.verdeMenta, sobre: COLOR.blanco }))
      .toThrow(ErrorPlantilla);
  });

  it('el testimonio exige la foto real y el nombre del cliente', async () => {
    await expect(renderizar('post_testimonio', { frase: 'Todo muy rico.', autor: 'Ana' } as never, leer)).rejects.toMatchObject({ codigo: 'DATOS_INVALIDOS' });
    await expect(renderizar('post_testimonio', { frase: 'Todo muy rico.', foto: Buffer.from('x') } as never, leer)).rejects.toMatchObject({ codigo: 'DATOS_INVALIDOS' });
  });

  it('el menú con muchos productos avisa en vez de salirse de la historia', async () => {
    const productos = Array.from({ length: 12 }, (_, i) => ({ nombre: `Bebida con un nombre bastante largo número ${i + 1}`, para: 'adultos' as const, precio: null }));
    await expect(renderizar('historia_menu', { productos }, leer)).rejects.toMatchObject({ codigo: 'TEXTO_LARGO' });
  });

  it('precios en soles, solo cuando la ficha los tiene', () => {
    expect(precioEnSoles(12)).toBe('S/ 12');
    expect(precioEnSoles(12.5)).toBe('S/ 12.50');
  });
});
