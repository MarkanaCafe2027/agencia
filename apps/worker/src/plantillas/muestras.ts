// Genera una muestra de cada plantilla en .local/muestras/ para compararlas con el libro (E1b).
// Uso: npm run plantillas:muestras  (desde la raíz; necesita las imágenes de markana_marca/).
//
// Las fotos son las referencias del libro. La muestra del testimonio no trae un testimonio:
// dice dónde va la frase real de un cliente, porque los testimonios nunca se inventan.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { conMemoria, desdeCarpeta } from './recursos.js';
import { PLANTILLAS, renderizar, type DatosPlantilla, type NombrePlantilla } from './plantillas.js';

const RAIZ = resolve(import.meta.dirname, '..', '..', '..', '..');
const MARCA = join(RAIZ, 'markana_marca');
const SALIDA = join(RAIZ, '.local', 'muestras');

/** Los productos de la ficha, tal como están en db/sql/003_marca_markana.sql. */
async function productosDeLaFicha() {
  const sql = await readFile(join(RAIZ, 'db', 'sql', '003_marca_markana.sql'), 'utf8');
  const bloque = sql.split('$json$').find((b) => b.trimStart().startsWith('[') && b.includes('"para"'));
  if (!bloque) throw new Error('No encontré los productos en 003_marca_markana.sql');
  return JSON.parse(bloque) as DatosPlantilla<'historia_menu'>['productos'];
}

const leer = conMemoria(desdeCarpeta(MARCA));
const ref = (archivo: string) => leer(`marca/referencias/${archivo}`);

const muestras: { [N in NombrePlantilla]: () => Promise<DatosPlantilla<N>> } = {
  post_producto: async () => ({
    etiqueta: 'Para tu evento',
    titulo: 'Frappé',
    destacado: 'de vainilla',
    linea: 'Hecho al momento, con crema y mucho hielo.',
    foto: await ref('vaso_frio_12-16oz.png'),
  }),
  post_frase: async () => ({ frase: 'Un buen café donde estés' }),
  post_evento: async () => ({
    titulo: 'Tu evento',
    destacado: 'con café de verdad',
    etiquetas: ['Cumpleaños', 'Baby shower', 'Bautizos', 'Empresas'],
  }),
  post_testimonio: async () => ({
    frase: 'Aquí va la frase real de un cliente, tal como la escribió.',
    autor: 'Nombre del cliente · tipo de evento',
    foto: await ref('foto_estilo_evento_jardin.png'),
  }),
  historia_encuesta: async () => ({ apoyo: 'Queremos saber', pregunta: '¿Café o frappé para tu cumple?' }),
  historia_reserva: async () => ({ linea: 'Cafés y frappés hechos al momento en tu evento.' }),
  historia_menu: async () => ({ productos: await productosDeLaFicha() }),
};

await mkdir(SALIDA, { recursive: true });
for (const nombre of Object.keys(PLANTILLAS) as NombrePlantilla[]) {
  const datos = await muestras[nombre]();
  const jpg = await renderizar(nombre, datos as never, leer);
  await writeFile(join(SALIDA, `${nombre}.jpg`), jpg);
  console.log(`${nombre}.jpg (${PLANTILLAS[nombre].ancho}x${PLANTILLAS[nombre].alto})`);
}
console.log(`Listo: ${Object.keys(PLANTILLAS).length} muestras en .local/muestras/`);
