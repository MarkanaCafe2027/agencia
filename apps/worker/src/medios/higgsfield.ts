// Video por Higgsfield (D175, D178): otra empresa que Kling. Seedance 2.0 (el respaldo), Wan 3.0,
// Kling 3.0 Turbo y Kling 3.0 4K animan la foto de la escena (image-to-video).
// La clave es el Key ID y el Secret de console.higgsfield.ai juntos, `ID:SECRET`, en el secreto
// <marca>-higgsfield-key (MARKANA_HIGGSFIELD_KEY); va como `Authorization: Key ID:SECRET`.
// proveedores_medios.modelo es el endpoint (`bytedance/seedance-2.0/image-to-video`) y puede llevar
// la resolución tras dos puntos (`...:1080p`).
//
// Pasos: (1) la foto, recortada al formato, se sube a Higgsfield con una URL firmada (solo acepta
// URLs públicas); (2) se pide el video; (3) se consulta `status_url` hasta `completed`; (4) se baja
// y (5) se borra el pedido en Higgsfield, que si no guarda la foto y el video 7 días.
// No hay `aspect_ratio` (el video sale con la proporción de la foto) ni prompt negativo: lo que la
// marca nunca quiere ver va en el prompt. Se pide sin audio: el editor monta voz y música.
// El video siempre se entrega al tamaño del formato (1080 px de ancho), también el del modelo 4K.

import { ajustarVideoAFormato, cuadroAlFormato, NEGATIVO_MARCA } from './normalizar.js';
import { claveDe, descargar, MAX_VIDEO, pedirJson, sondear, type EntornoMedios } from './http.js';
import { ErrorMedios, type DatosProveedor, type GeneradorMedios, type PedidoMedio } from './tipos.js';

export const BASE_HIGGSFIELD = 'https://api.higgsfield.ai';

interface Modelo {
  min: number;
  max: number;
  resoluciones: string[];
  /** La que se pide si el modelo no dice otra (720p si no se indica aquí). */
  porDefecto?: string;
  /** El endpoint no recibe el campo `resolution` (su resolución es fija). */
  sinResolucion?: boolean;
  /** Campos fijos del pedido de ese modelo. */
  extra?: Record<string, unknown>;
}

const MODELOS: Record<string, Modelo> = {
  'bytedance/seedance-2.0/image-to-video': { min: 4, max: 15, resoluciones: ['480p', '720p', '1080p', '4k'], extra: { generate_audio: false } },
  'kling-video/v3.0-turbo/image-to-video': { min: 3, max: 15, resoluciones: ['720p', '1080p'] },
  'alibaba/wan-3.0/image-to-video': { min: 2, max: 30, resoluciones: ['480p', '720p', '1080p'], extra: { generate_audio: false } },
  'kling-video/v3.0/4k/image-to-video': { min: 3, max: 15, resoluciones: ['4k'], porDefecto: '4k', sinResolucion: true, extra: { sound: 'off' } },
};

/** `bytedance/seedance-2.0/image-to-video:1080p` → endpoint y resolución (sin «:», la del modelo). */
export function leerModeloHiggsfield(modelo: string, quien: string): { ruta: string; resolucion: string; datos: Modelo } {
  const [ruta, pedida] = modelo.split(':');
  const datos = MODELOS[ruta];
  if (!datos) throw new ErrorMedios('SIN_ADAPTADOR', `${quien}: el modelo ${ruta} no es uno de ${Object.keys(MODELOS).join(', ')}`);
  const resolucion = pedida ?? datos.porDefecto ?? '720p';
  if (!datos.resoluciones.includes(resolucion)) {
    throw new ErrorMedios('SIN_ADAPTADOR', `${quien}: ${ruta} no hace ${resolucion} (solo ${datos.resoluciones.join(', ')})`);
  }
  return { ruta, resolucion, datos };
}

/** Segundos que se cobran: el entero de arriba, entre el mínimo y el máximo del modelo. */
export function segundosHiggsfield(modelo: string, segundos: number): number {
  const { datos } = leerModeloHiggsfield(modelo, 'Higgsfield');
  return Math.min(datos.max, Math.max(datos.min, Math.ceil(segundos)));
}

/** Solo se manda la clave a la API de Higgsfield, nunca a otra dirección que venga en una respuesta. */
function esDeHiggsfield(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === 'api.higgsfield.ai';
  } catch {
    return false;
  }
}

/** 403 en Higgsfield suele ser «sin saldo»; 423 y 503, el modelo bloqueado o apagado por ellos. */
function traducir(e: unknown, quien: string): never {
  if (e instanceof ErrorMedios && e.estadoHttp === 403) {
    throw new ErrorMedios('FALLO', `${quien}: no queda saldo en Higgsfield o la clave no tiene permiso (403)`);
  }
  if (e instanceof ErrorMedios && (e.estadoHttp === 423 || e.estadoHttp === 503)) {
    throw new ErrorMedios('FALLO', `${quien}: Higgsfield tiene el modelo bloqueado o apagado por ahora (${e.estadoHttp})`);
  }
  throw e;
}

interface Estado {
  status?: 'queued' | 'in_progress' | 'completed' | 'failed' | 'nsfw' | 'canceled';
  request_id?: string;
  status_url?: string;
  error?: string | null;
  video?: { url?: string };
}

export function higgsfieldVideo(p: DatosProveedor, entorno: EntornoMedios): GeneradorMedios {
  const clave = claveDe(p.secreto, entorno.env, p.nombre);
  const [id, secreto] = clave.split(':');
  if (!id || !secreto) {
    throw new ErrorMedios('SIN_ADAPTADOR', `${p.nombre}: la clave de Higgsfield va como «KEY_ID:KEY_SECRET» (un ID y su secreto, separados por dos puntos)`);
  }
  const { ruta, resolucion, datos } = leerModeloHiggsfield(p.modelo, p.nombre);
  const quien = p.nombre;
  const secretos = [clave, secreto];
  const auth = { authorization: `Key ${clave}`, accept: 'application/json' };
  const json = { ...auth, 'content-type': 'application/json' };
  const cobrados = (s: number) => Math.min(datos.max, Math.max(datos.min, Math.ceil(s)));

  /** Sube la foto con la URL firmada (sin la clave) y devuelve su URL pública. */
  async function subir(png: Buffer): Promise<string> {
    let destino: { public_url?: string; upload_url?: string; upload_headers?: Record<string, string> };
    try {
      destino = await pedirJson(entorno, `${BASE_HIGGSFIELD}/files/generate-upload-url`, {
        method: 'POST', headers: json, body: JSON.stringify({ content_type: 'image/png' }), secretos, quien,
      });
    } catch (e) {
      traducir(e, quien);
    }
    if (!destino.upload_url || !destino.public_url) throw new ErrorMedios('FALLO', `${quien} no devolvió dónde subir la foto`);
    let r: Response;
    try {
      r = await entorno.fetch(destino.upload_url, {
        method: 'PUT',
        // D180: las firmadas van tal cual; otro content-type se uniría al suyo y la firma no coincide.
        headers: destino.upload_headers ?? { 'content-type': 'image/png' },
        body: new Uint8Array(png),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (e) {
      throw new ErrorMedios('FALLO', `${quien}: no se pudo subir la foto (${(e as Error).message})`);
    }
    if (!r.ok) throw new ErrorMedios('FALLO', `${quien}: no se pudo subir la foto (respondió ${r.status})`);
    return destino.public_url;
  }

  /** Borra el pedido (foto y video) en Higgsfield. Si falla, se borra solo a los 7 días: no detiene nada. */
  async function borrar(requestId: string) {
    try {
      await entorno.fetch(`${BASE_HIGGSFIELD}/requests/${encodeURIComponent(requestId)}`, { method: 'DELETE', headers: auth, signal: AbortSignal.timeout(30_000) });
    } catch {
      // Sin consecuencia: Higgsfield lo borra solo.
    }
  }

  return {
    segundosCobrados: cobrados,
    async generar(pedido: PedidoMedio) {
      if (pedido.tipo !== 'video') throw new ErrorMedios('SIN_ADAPTADOR', `${quien} solo hace video`);
      if (!pedido.referencia) throw new ErrorMedios('FALLO', `${quien} necesita una foto de referencia para animar la escena y esta no tiene`);
      const segundos = pedido.segundos ?? 5;
      const duracion = cobrados(segundos);
      const imagen = await subir(await cuadroAlFormato(pedido.referencia.bytes, pedido.formato));

      let pedidoHecho: Estado;
      try {
        pedidoHecho = await pedirJson<Estado>(entorno, `${BASE_HIGGSFIELD}/${ruta}`, {
          method: 'POST',
          headers: json,
          body: JSON.stringify({
            prompt: `${pedido.prompt}\nAvoid: ${NEGATIVO_MARCA}.`.slice(0, 2500),
            image_url: imagen,
            duration: duracion,
            ...(datos.sinResolucion ? {} : { resolution: resolucion }),
            ...datos.extra,
          }),
          secretos,
          quien,
        });
      } catch (e) {
        traducir(e, quien);
      }
      const requestId = pedidoHecho.request_id;
      const consulta = pedidoHecho.status_url ?? (requestId ? `${BASE_HIGGSFIELD}/requests/${encodeURIComponent(requestId)}/status` : undefined);
      if (!requestId || !esDeHiggsfield(consulta)) throw new ErrorMedios('FALLO', `${quien} no devolvió el pedido para consultarlo`);

      try {
        const final = await sondear(entorno, 'video', quien, async () => {
          let e: Estado;
          try {
            e = await pedirJson<Estado>(entorno, consulta, { headers: auth, secretos, quien });
          } catch (x) {
            traducir(x, quien);
          }
          if (e.status === 'completed') return e;
          if (e.status === 'nsfw') throw new ErrorMedios('FALLO', `${quien}: el filtro de contenido de Higgsfield bloqueó el video`);
          if (e.status === 'failed' || e.status === 'canceled') {
            throw new ErrorMedios('FALLO', `${quien}: el pedido terminó como ${e.status === 'failed' ? 'fallido' : 'cancelado'} (${e.error || 'sin motivo'})`);
          }
          return undefined;
        });
        const url = final.video?.url;
        if (!url) throw new ErrorMedios('FALLO', `${quien} terminó sin video`);
        const bytes = await descargar(entorno, url, quien, MAX_VIDEO);
        return { bytes: await ajustarVideoAFormato(bytes, pedido.formato, segundos), mime: 'video/mp4', costoUsd: (p.costoUnidad ?? 0) * duracion };
      } finally {
        await borrar(requestId);
      }
    },
  };
}
