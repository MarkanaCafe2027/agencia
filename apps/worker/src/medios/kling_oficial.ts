// Kling por su API oficial (D173): Kling 4.0 Flash (principal) y Kling 4.0 (respaldo) animan la foto
// de la escena (image-to-video). La clave del Developer Console (kling.ai/dev/api-key) va tal cual
// como `Authorization: Bearer`, sin JWT; sale del secreto <marca>-kling-key (MARKANA_KLING_KEY).
// El modelo va en la ruta: proveedores_medios.modelo es `kling-4.0-flash` o `kling-4.0`, y puede
// llevar la resolución tras dos puntos (`kling-4.0:720p`). Se manda la tarea, se consulta en
// /tasks hasta `succeeded` y se baja el video.
//
// Lo que cambia frente a Kling por FAL (kling.ts):
// - No hay `aspect_ratio`: el video sale con la proporción de la foto inicial, así que la foto se
//   recorta antes al formato de la pieza.
// - No hay prompt negativo: lo que la marca nunca quiere ver va dentro del prompt.
// - Cobra el segundo exacto (de 3 a 20 en Flash, de 3 a 30 en 4.0), no clips de 5 o 10.
// - El audio que genera el modelo se descarta al ajustar el clip (el editor monta voz y música).

import sharp from 'sharp';
import { COLOR } from '@agencia/estilo';
import { ajustarVideoAFormato, NEGATIVO_MARCA } from './normalizar.js';
import { claveDe, descargar, MAX_VIDEO, pedirJson, sondear, type EntornoMedios } from './http.js';
import { ErrorMedios, PX, type DatosProveedor, type FormatoMedio, type GeneradorMedios, type PedidoMedio } from './tipos.js';

export const BASE_KLING = 'https://api-singapore.klingai.com';

interface Limites {
  min: number;
  max: number;
  resoluciones: string[];
  resolucion: string;
}

const MODELOS: Record<string, Limites> = {
  'kling-4.0-flash': { min: 3, max: 20, resoluciones: ['720p'], resolucion: '720p' },
  'kling-4.0': { min: 3, max: 30, resoluciones: ['720p', '1080p', '4k'], resolucion: '1080p' },
};

/** `kling-4.0:720p` → modelo y resolución, validados contra lo que acepta cada uno. */
export function leerModeloKling(modelo: string, quien: string): { ruta: string; resolucion: string; limites: Limites } {
  const [ruta, pedida] = modelo.split(':');
  const limites = MODELOS[ruta];
  if (!limites) throw new ErrorMedios('SIN_ADAPTADOR', `${quien}: el modelo ${ruta} no es uno de ${Object.keys(MODELOS).join(', ')}`);
  const resolucion = pedida ?? limites.resolucion;
  if (!limites.resoluciones.includes(resolucion)) {
    throw new ErrorMedios('SIN_ADAPTADOR', `${quien}: ${ruta} no hace ${resolucion} (solo ${limites.resoluciones.join(', ')})`);
  }
  return { ruta, resolucion, limites };
}

/** Segundos que se cobran por un clip: el entero de arriba, entre el mínimo y el máximo del modelo. */
export function segundosKlingOficial(modelo: string, segundos: number): number {
  const { limites } = leerModeloKling(modelo, 'Kling');
  return Math.min(limites.max, Math.max(limites.min, Math.ceil(segundos)));
}

/**
 * La foto inicial, recortada a la proporción del formato (la del video que devuelve Kling) con 1536
 * px de lado mayor. Las referencias con fondo transparente quedan sobre blanco. Base64 sin prefijo.
 */
export async function cuadroInicial(bytes: Buffer, formato: FormatoMedio): Promise<string> {
  const [w, h] = PX[formato];
  const escala = 1536 / Math.max(w, h);
  const png = await sharp(bytes)
    .rotate()
    .resize(Math.round(w * escala), Math.round(h * escala), { fit: 'cover', position: sharp.strategy.attention })
    .flatten({ background: COLOR.blanco })
    .png()
    .toBuffer();
  return png.toString('base64');
}

interface Respuesta<T> {
  code?: number;
  message?: string;
  data?: T;
}

interface Tarea {
  id?: string;
  status?: 'submitted' | 'processing' | 'succeeded' | 'failed';
  message?: string;
  outputs?: { type?: string; url?: string; duration?: string }[];
  usage?: { output_duration?: string };
}

/** Los errores de Kling que no son «espera y vuelve a probar» se dicen claro y sin el 429. */
function traducir(e: unknown, quien: string): never {
  if (e instanceof ErrorMedios) {
    const codigo = Number(/"code"\s*:\s*(\d+)/.exec(e.message)?.[1]);
    if (codigo === 1101 || codigo === 1102) {
      throw new ErrorMedios('FALLO', `${quien}: no queda saldo o el paquete de recursos venció (código ${codigo})`);
    }
    if (codigo === 1300 || codigo === 1301) {
      throw new ErrorMedios('FALLO', `${quien}: la política de contenido de Kling rechazó el pedido (código ${codigo})`);
    }
  }
  throw e;
}

export function klingOficial(p: DatosProveedor, entorno: EntornoMedios): GeneradorMedios {
  const clave = claveDe(p.secreto, entorno.env, p.nombre);
  const { ruta, resolucion, limites } = leerModeloKling(p.modelo, p.nombre);
  const quien = p.nombre;
  const cabeceras = { authorization: `Bearer ${clave}`, 'content-type': 'application/json', accept: 'application/json' };
  const cobrados = (s: number) => Math.min(limites.max, Math.max(limites.min, Math.ceil(s)));

  return {
    segundosCobrados: cobrados,
    async generar(pedido: PedidoMedio) {
      if (pedido.tipo !== 'video') throw new ErrorMedios('SIN_ADAPTADOR', `${quien} solo hace video`);
      // Kling 4 anima una foto: sin foto de la escena no hay video (pasa al respaldo o falla claro).
      if (!pedido.referencia) throw new ErrorMedios('FALLO', `${quien} necesita una foto de referencia para animar la escena y esta no tiene`);
      const segundos = pedido.segundos ?? 5;
      const duracion = cobrados(segundos);
      const cuerpo = {
        contents: [
          { type: 'prompt', text: `${pedido.prompt}\nAvoid: ${NEGATIVO_MARCA}.` },
          { type: 'first_frame', url: await cuadroInicial(pedido.referencia.bytes, pedido.formato) },
        ],
        settings: { resolution: resolucion, duration: duracion },
      };

      let creada: Respuesta<Tarea>;
      try {
        creada = await pedirJson<Respuesta<Tarea>>(entorno, `${BASE_KLING}/image-to-video/${ruta}`, {
          method: 'POST', headers: cabeceras, body: JSON.stringify(cuerpo), secretos: [clave], quien,
        });
      } catch (e) {
        traducir(e, quien);
      }
      const id = creada.data?.id;
      if (creada.code !== 0 || !id) throw new ErrorMedios('FALLO', `${quien} no aceptó la tarea (${creada.code ?? '?'}: ${creada.message ?? 'sin mensaje'})`);

      const tarea = await sondear(entorno, 'video', quien, async () => {
        let r: Respuesta<Tarea[]>;
        try {
          r = await pedirJson<Respuesta<Tarea[]>>(entorno, `${BASE_KLING}/tasks?task_ids=${encodeURIComponent(id)}`, { headers: cabeceras, secretos: [clave], quien });
        } catch (e) {
          traducir(e, quien);
        }
        const t = r.data?.[0];
        if (!t || t.status === 'submitted' || t.status === 'processing') return undefined;
        if (t.status === 'succeeded') return t;
        throw new ErrorMedios('FALLO', `${quien}: la tarea falló (${t.message || t.status || 'sin estado'})`);
      });

      const url = tarea.outputs?.find((o) => o.type === 'video')?.url;
      if (!url) throw new ErrorMedios('FALLO', `${quien} terminó sin video`);
      const bytes = await descargar(entorno, url, quien, MAX_VIDEO);
      // Se cobra lo que Kling dice que facturó; si no lo dice, lo pedido.
      const facturados = Number(tarea.usage?.output_duration);
      const costoUsd = (p.costoUnidad ?? 0) * (Number.isFinite(facturados) && facturados > 0 ? facturados : duracion);
      return { bytes: await ajustarVideoAFormato(bytes, pedido.formato, segundos), mime: 'video/mp4', costoUsd };
    },
  };
}
