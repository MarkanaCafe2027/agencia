// Runway (subpaso 13.8): video a partir de una imagen. Se crea la tarea en /v1/image_to_video y se
// consulta /v1/tasks/{id} hasta SUCCEEDED. Runway siempre necesita una imagen de partida: sin
// referencia, falla y el generador pasa al respaldo.

import { ajustarVideoAFormato, prepararReferencia } from './normalizar.js';
import { claveDe, descargar, MAX_VIDEO, pedirJson, sondear, type EntornoMedios } from './http.js';
import { ErrorMedios, type DatosProveedor, type FormatoMedio, type GeneradorMedios, type PedidoMedio } from './tipos.js';

const API = 'https://api.dev.runwayml.com/v1';
const VERSION = '2024-11-06';

const RATIO: Record<FormatoMedio, string> = { '9:16': '720:1280', '4:5': '832:1104', '1:1': '960:960' };

/** Runway cobra clips de 5 o 10 segundos. */
export function segundosRunway(segundos: number): 5 | 10 {
  return segundos <= 5 ? 5 : 10;
}

interface Tarea {
  status?: string;
  output?: string[];
  failure?: string;
  failureCode?: string;
}

export function runway(p: DatosProveedor, entorno: EntornoMedios): GeneradorMedios {
  const quien = p.nombre;
  const clave = claveDe(p.secreto, entorno.env, quien);
  return {
    segundosCobrados: segundosRunway,
    async generar(pedido: PedidoMedio) {
      if (!pedido.referencia) throw new ErrorMedios('FALLO', `${quien} necesita una imagen de partida y la pieza no tiene referencia`);
      const segundos = pedido.segundos ?? 5;
      const duracion = segundosRunway(segundos);
      const cabeceras = { authorization: `Bearer ${clave}`, 'x-runway-version': VERSION, 'content-type': 'application/json' };
      const tarea = await pedirJson<{ id?: string }>(entorno, `${API}/image_to_video`, {
        method: 'POST',
        headers: cabeceras,
        body: JSON.stringify({
          model: p.modelo,
          promptImage: (await prepararReferencia(pedido.referencia)).dataUri,
          promptText: pedido.prompt.slice(0, 1000),
          ratio: RATIO[pedido.formato],
          duration: duracion,
        }),
        secretos: [clave],
        quien,
      });
      if (!tarea.id) throw new ErrorMedios('FALLO', `${quien} no devolvió el número de la tarea`);
      const url = await sondear(entorno, 'video', quien, async () => {
        const t = await pedirJson<Tarea>(entorno, `${API}/tasks/${encodeURIComponent(tarea.id!)}`, { headers: cabeceras, secretos: [clave], quien });
        if (t.status === 'SUCCEEDED') {
          if (!t.output?.[0]) throw new ErrorMedios('FALLO', `${quien} terminó sin video`);
          return t.output[0];
        }
        if (t.status === 'FAILED' || t.status === 'CANCELLED') throw new ErrorMedios('FALLO', `${quien}: la tarea falló (${t.failure ?? t.failureCode ?? t.status})`);
        return undefined;
      });
      const bytes = await descargar(entorno, url, quien, MAX_VIDEO);
      return { bytes: await ajustarVideoAFormato(bytes, pedido.formato, segundos), mime: 'video/mp4', costoUsd: (p.costoUnidad ?? 0) * duracion };
    },
  };
}
