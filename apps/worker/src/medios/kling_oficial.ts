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

import { ajustarVideoAFormato, cuadroAlFormato, NEGATIVO_MARCA } from './normalizar.js';
import { claveDe, descargar, MAX_VIDEO, pedirJson, sondear, type EntornoMedios } from './http.js';
import { ErrorMedios, type DatosProveedor, type FormatoMedio, type GeneradorMedios, type PedidoMedio } from './tipos.js';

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

/** La foto inicial recortada al formato (la proporción del video que devuelve Kling), en base64 sin prefijo. */
export async function cuadroInicial(bytes: Buffer, formato: FormatoMedio): Promise<string> {
  return (await cuadroAlFormato(bytes, formato)).toString('base64');
}

interface Respuesta<T> {
  code?: number;
  message?: string;
  data?: T;
}

interface Tarea {
  id?: string;
  task_id?: string;
  status?: string;
  task_status?: string;
  message?: string;
  task_status_msg?: string;
  outputs?: { type?: string; url?: string; duration?: string }[];
  task_result?: { videos?: { url?: string; duration?: string }[] };
  usage?: { output_duration?: string };
}

// D176: la forma exacta de la respuesta de /tasks no se pudo comprobar en la documentación
// (solo se ve con navegador). Se aceptan las variantes conocidas de Kling: `data` como lista,
// como objeto con `tasks`/`list`, o como la tarea misma; el estado en `status` o `task_status`
// (`succeeded` o `succeed`); y el video en `outputs[]` o en `task_result.videos[]`.

/** La tarea `id` dentro de lo que devolvió /tasks, venga como venga `data`. */
export function tareaDe(data: unknown, id: string): Tarea | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const d = data as Record<string, unknown>;
  const lista = Array.isArray(data) ? data
    : Array.isArray(d.tasks) ? d.tasks
    : Array.isArray(d.list) ? d.list
    : Array.isArray(d.items) ? d.items
    : [data];
  const tareas = lista.filter((t): t is Tarea => !!t && typeof t === 'object');
  return tareas.find((t) => t.id === id || t.task_id === id) ?? (tareas.length === 1 ? tareas[0] : undefined);
}

export type EstadoKling = 'listo' | 'fallo' | 'sigue';

export function estadoKling(t: Tarea): EstadoKling {
  const e = String(t.status ?? t.task_status ?? '').toLowerCase();
  if (['succeeded', 'succeed', 'success', 'completed', 'complete', 'done'].includes(e)) return 'listo';
  if (['failed', 'fail', 'error', 'canceled', 'cancelled'].includes(e)) return 'fallo';
  return 'sigue';
}

/** La URL del video y los segundos facturados de una tarea terminada. */
export function videoDe(t: Tarea): { url?: string; segundos?: number } {
  const salida = t.outputs?.find((o) => o.type === 'video' && o.url) ?? t.outputs?.find((o) => o.url);
  const otro = t.task_result?.videos?.find((v) => v.url);
  const segundos = Number(t.usage?.output_duration ?? salida?.duration ?? otro?.duration);
  return { url: salida?.url ?? otro?.url, segundos: Number.isFinite(segundos) && segundos > 0 ? segundos : undefined };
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
      const id = creada.data?.id ?? creada.data?.task_id;
      if (creada.code !== 0 || !id) throw new ErrorMedios('FALLO', `${quien} no aceptó la tarea (${creada.code ?? '?'}: ${creada.message ?? 'sin mensaje'})`);

      let visto: string | undefined;
      const tarea = await sondear(entorno, 'video', quien, async () => {
        let r: Respuesta<unknown>;
        try {
          r = await pedirJson<Respuesta<unknown>>(entorno, `${BASE_KLING}/tasks?task_ids=${encodeURIComponent(id)}`, { headers: cabeceras, secretos: [clave], quien });
        } catch (e) {
          traducir(e, quien);
        }
        const t = tareaDe(r.data, id);
        // Lo último que se vio queda en el error si se acaba la espera (D176).
        visto = t ? String(t.status ?? t.task_status ?? 'sin estado') : `sin la tarea en la respuesta (${JSON.stringify(r).slice(0, 150)})`;
        if (!t) return undefined;
        const estado = estadoKling(t);
        if (estado === 'sigue') return undefined;
        if (estado === 'listo') return t;
        throw new ErrorMedios('FALLO', `${quien}: la tarea falló (${t.message || t.task_status_msg || t.status || t.task_status || 'sin estado'})`);
      }, () => visto);

      const { url, segundos: facturados } = videoDe(tarea);
      if (!url) throw new ErrorMedios('FALLO', `${quien} terminó sin video (${JSON.stringify(tarea).slice(0, 150)})`);
      const bytes = await descargar(entorno, url, quien, MAX_VIDEO);
      // Se cobra lo que Kling dice que facturó; si no lo dice, lo pedido.
      const costoUsd = (p.costoUnidad ?? 0) * (facturados ?? duracion);
      return { bytes: await ajustarVideoAFormato(bytes, pedido.formato, segundos), mime: 'video/mp4', costoUsd };
    },
  };
}
