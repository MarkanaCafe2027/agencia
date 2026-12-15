// FLUX de Black Forest Labs (subpaso 13.8): imágenes. Se pide el trabajo, se consulta su
// `polling_url` hasta que está listo y se baja la imagen de la URL firmada que devuelve.

import { ajustarImagen, prepararReferencia } from './normalizar.js';
import { claveDe, descargar, MAX_IMAGEN, pedirJson, sondear, type EntornoMedios } from './http.js';
import { ErrorMedios, type DatosProveedor, type FormatoMedio, type GeneradorMedios, type PedidoMedio } from './tipos.js';

const API = 'https://api.bfl.ai/v1';

/** Los modelos «pro 1.1» piden ancho y alto en múltiplos de 32; los demás, una proporción. */
const MEDIDAS: Record<FormatoMedio, { width: number; height: number }> = {
  '4:5': { width: 1024, height: 1280 },
  '9:16': { width: 864, height: 1536 },
  '1:1': { width: 1024, height: 1024 },
};

/** La clave solo viaja a los servidores de BFL, aunque la URL de consulta cambie de región. */
function esDeBfl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'bfl.ai' || u.hostname.endsWith('.bfl.ai'));
  } catch {
    return false;
  }
}

interface EstadoFlux {
  status?: string;
  result?: { sample?: string };
}

export function flux(p: DatosProveedor, entorno: EntornoMedios): GeneradorMedios {
  const quien = p.nombre;
  // Sin clave el adaptador no se crea: el generador pasa al respaldo sin gastar intentos.
  const clave = claveDe(p.secreto, entorno.env, quien);
  return {
    async generar(pedido: PedidoMedio) {
      const cuerpo: Record<string, unknown> = { prompt: pedido.prompt, output_format: 'jpeg', safety_tolerance: 2 };
      // Kontext y Ultra trabajan con proporción; Kontext además acepta la imagen de referencia.
      if (/kontext|ultra/.test(p.modelo)) cuerpo.aspect_ratio = pedido.formato;
      else Object.assign(cuerpo, MEDIDAS[pedido.formato]);
      if (pedido.referencia && p.modelo.includes('kontext')) cuerpo.input_image = (await prepararReferencia(pedido.referencia)).base64;
      const cabeceras = { 'x-key': clave, 'content-type': 'application/json', accept: 'application/json' };
      const inicio = await pedirJson<{ id?: string; polling_url?: string }>(entorno, `${API}/${p.modelo}`, {
        method: 'POST',
        headers: cabeceras,
        body: JSON.stringify(cuerpo),
        secretos: [clave],
        quien,
      });
      const consulta = inicio.polling_url ?? (inicio.id ? `${API}/get_result?id=${encodeURIComponent(inicio.id)}` : undefined);
      if (!consulta || !esDeBfl(consulta)) throw new ErrorMedios('FALLO', `${quien} no devolvió una dirección para consultar el trabajo`);
      const url = await sondear(entorno, 'imagen', quien, async () => {
        const e = await pedirJson<EstadoFlux>(entorno, consulta, { headers: { 'x-key': clave, accept: 'application/json' }, secretos: [clave], quien });
        if (e.status === 'Ready') {
          if (!e.result?.sample) throw new ErrorMedios('FALLO', `${quien} terminó sin imagen`);
          return e.result.sample;
        }
        if (e.status === 'Content Moderated' || e.status === 'Request Moderated') {
          throw new ErrorMedios('FALLO', `${quien}: el filtro de seguridad bloqueó la imagen`);
        }
        if (e.status === 'Error' || e.status === 'Failed' || e.status === 'Task not found') throw new ErrorMedios('FALLO', `${quien}: el trabajo falló (${e.status})`);
        return undefined;
      });
      const bytes = await descargar(entorno, url, quien, MAX_IMAGEN);
      return { bytes: await ajustarImagen(bytes, pedido.formato), mime: 'image/jpeg', costoUsd: p.costoUnidad ?? 0 };
    },
  };
}
