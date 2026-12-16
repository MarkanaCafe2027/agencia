// Vertex AI (Paso 8.2, subpaso 13.7): Imagen para imágenes y Veo para video. No usa API key: el
// worker pide un token de su cuenta de servicio al servidor de metadatos de Cloud Run. Se habla
// con la API REST en vez del SDK de Google (D107): menos dependencias y se prueba con respuestas
// grabadas igual que los otros proveedores.

import { ajustarImagen, ajustarVideoAFormato, NEGATIVO_MARCA, prepararReferencia } from './normalizar.js';
import { pedirJson, sondear, type EntornoMedios } from './http.js';
import { ErrorMedios, type DatosProveedor, type FormatoMedio, type GeneradorMedios, type PedidoMedio } from './tipos.js';

const METADATOS = 'http://metadata.google.internal/computeMetadata/v1';

interface Token {
  valor: string;
  vence: number;
}

/** Token y proyecto de la cuenta de servicio, guardados hasta un minuto antes de vencer. */
export function credencialesGoogle(entorno: EntornoMedios) {
  let token: Token | undefined;
  let proyecto: string | undefined = entorno.env.GOOGLE_CLOUD_PROJECT?.trim() || undefined;
  const cabecera = { 'Metadata-Flavor': 'Google' };
  return {
    async token(): Promise<string> {
      if (token && token.vence > Date.now()) return token.valor;
      const r = await pedirJson<{ access_token: string; expires_in: number }>(entorno, `${METADATOS}/instance/service-accounts/default/token`, {
        headers: cabecera,
        quien: 'La cuenta de servicio de Google',
      });
      if (!r.access_token) throw new ErrorMedios('FALLO', 'La cuenta de servicio de Google no entregó un token');
      token = { valor: r.access_token, vence: Date.now() + (Number(r.expires_in) - 60) * 1000 };
      return token.valor;
    },
    async proyecto(): Promise<string> {
      if (proyecto) return proyecto;
      let r: Response;
      try {
        r = await entorno.fetch(`${METADATOS}/project/project-id`, { headers: cabecera, signal: AbortSignal.timeout(10_000) });
      } catch {
        throw new ErrorMedios('SIN_ADAPTADOR', 'Vertex solo funciona en Google Cloud: falta GOOGLE_CLOUD_PROJECT y no hay servidor de metadatos');
      }
      if (!r.ok) throw new ErrorMedios('SIN_ADAPTADOR', 'No se pudo leer el proyecto de Google Cloud');
      proyecto = (await r.text()).trim();
      return proyecto;
    },
  };
}

/** Imagen acepta 1:1, 3:4, 4:3, 9:16 y 16:9: el 4:5 se pide en 3:4 y se recorta. */
const ASPECTO_IMAGEN: Record<FormatoMedio, string> = { '1:1': '1:1', '4:5': '3:4', '9:16': '9:16' };

/**
 * La URL de un modelo de Google en Vertex AI. La región «global» (Lyria, Gemini Image) usa el host
 * sin prefijo; las demás, <región>-aiplatform (D155).
 */
export function urlModelo(region: string, proyecto: string, modelo: string): string {
  const host = region === 'global' ? 'aiplatform.googleapis.com' : `${region}-aiplatform.googleapis.com`;
  return `https://${host}/v1/projects/${proyecto}/locations/${region}/publishers/google/models/${modelo}`;
}

function base(entorno: EntornoMedios, proyecto: string, modelo: string): string {
  return urlModelo(entorno.env.VERTEX_REGION?.trim() || 'us-central1', proyecto, modelo);
}

export function vertexImagen(p: DatosProveedor, entorno: EntornoMedios): GeneradorMedios {
  const cred = credencialesGoogle(entorno);
  const quien = p.nombre;
  return {
    async generar(pedido: PedidoMedio) {
      const parametros: Record<string, unknown> = { sampleCount: 1, aspectRatio: ASPECTO_IMAGEN[pedido.formato] };
      const instancia: Record<string, unknown> = { prompt: pedido.prompt };
      // Solo los modelos «capability» aceptan una referencia del producto (D108).
      if (pedido.referencia && p.modelo.includes('capability')) {
        const ref = await prepararReferencia(pedido.referencia);
        instancia.prompt = `${pedido.prompt}. The product must look exactly like reference [1].`;
        instancia.referenceImages = [
          {
            referenceType: 'REFERENCE_TYPE_SUBJECT',
            referenceId: 1,
            referenceImage: { bytesBase64Encoded: ref.base64 },
            subjectImageConfig: { subjectType: 'SUBJECT_TYPE_PRODUCT', subjectDescription: 'Markana product' },
          },
        ];
      }
      const url = `${base(entorno, await cred.proyecto(), p.modelo)}:predict`;
      const r = await pedirJson<{ predictions?: { bytesBase64Encoded?: string; raiFilteredReason?: string }[] }>(entorno, url, {
        method: 'POST',
        headers: { authorization: `Bearer ${await cred.token()}`, 'content-type': 'application/json' },
        body: JSON.stringify({ instances: [instancia], parameters: parametros }),
        quien,
      });
      const pred = r.predictions?.find((x) => x.bytesBase64Encoded);
      if (!pred?.bytesBase64Encoded) {
        const motivo = r.predictions?.find((x) => x.raiFilteredReason)?.raiFilteredReason;
        throw new ErrorMedios('FALLO', `${quien} no devolvió imagen${motivo ? `: el filtro de seguridad la bloqueó (${motivo})` : ''}`);
      }
      return { bytes: await ajustarImagen(Buffer.from(pred.bytesBase64Encoded, 'base64'), pedido.formato), mime: 'image/jpeg', costoUsd: p.costoUnidad ?? 0 };
    },
  };
}

/** D168: los productos del libro de marca salen lisos; el logo real lo pone la plantilla. */
export const SIN_LOGO_IMPRESO = 'leave any printed logo, label or text on it blank (a plain, unbranded surface)';

/** D169: una foto que subió el dueño es de su producto real: se respeta su diseño impreso. */
export const CON_DISENO_IMPRESO = 'keep its printed design, logo and text exactly as in the photo (it is our real product)';

/** ¿La referencia es una foto que subió el dueño (subidas/...) y no una del libro de marca (marca/...)? */
export const esFotoDelDueno = (r: { ruta: string }) => r.ruta.startsWith('subidas/');

const lista = (ns: number[]) => (ns.length === 1 ? `reference image ${ns[0]}` : `reference images ${ns.slice(0, -1).join(', ')} and ${ns.at(-1)}`);

/**
 * Lo que se le dice a Gemini de sus referencias (D168 y D169): copiar forma, material, tamaño y
 * colores; las del libro de marca, sin su logo impreso; las fotos del dueño, con su diseño impreso.
 */
export function textoReferencias(refs: { ruta: string }[]): string {
  if (!refs.length) return '';
  if (refs.length === 1) {
    const regla = esFotoDelDueno(refs[0]) ? CON_DISENO_IMPRESO : SIN_LOGO_IMPRESO;
    return `. Match the product's shape, material, size and colors to the reference image, but ${regla}`;
  }
  const del = refs.map((r, i) => (esFotoDelDueno(r) ? i + 1 : 0)).filter(Boolean);
  const libro = refs.map((r, i) => (esFotoDelDueno(r) ? 0 : i + 1)).filter(Boolean);
  let t = `. Reference images 1 to ${refs.length} are given in that order; match each product's shape, material, size and colors to its reference image`;
  if (del.length) t += `. For ${lista(del)}, ${CON_DISENO_IMPRESO}`;
  if (libro.length) t += `. For ${lista(libro)}, ${SIN_LOGO_IMPRESO}`;
  return t;
}

/** Motivos de Gemini que sí son del filtro de seguridad. */
const MOTIVOS_SEGURIDAD = new Set(['SAFETY', 'IMAGE_SAFETY', 'PROHIBITED_CONTENT', 'IMAGE_PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII']);

/**
 * Por qué Gemini no devolvió imagen, en palabras (D168). Antes todo lo que no era STOP decía «el
 * filtro de seguridad», también NO_IMAGE, que es solo una respuesta sin imagen y suele salir al
 * reintentar.
 */
export function motivoSinImagen(r: RespuestaGemini): string {
  if (r.promptFeedback?.blockReason) return `: el filtro de seguridad la bloqueó (${r.promptFeedback.blockReason})`;
  const motivo = r.candidates?.[0]?.finishReason;
  if (!motivo || motivo === 'STOP') return '';
  if (MOTIVOS_SEGURIDAD.has(motivo)) return `: el filtro de seguridad la bloqueó (${motivo})`;
  if (motivo === 'RECITATION') return ': la bloqueó por parecerse a una obra existente (RECITATION)';
  return ` (${motivo})`;
}

export interface RespuestaGemini {
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; inlineData?: { mimeType?: string; data?: string } }[] } }[];
  promptFeedback?: { blockReason?: string };
}

/**
 * Gemini 2.5 Flash Image en Vertex AI (D155): reemplaza a Imagen, que Google retiró. Usa
 * generateContent con la referencia del producto como imagen de entrada; hace 4:5 sin recortar.
 * Corre en la región GEMINI_REGION (global por defecto).
 */
export function vertexGeminiImagen(p: DatosProveedor, entorno: EntornoMedios): GeneradorMedios {
  const cred = credencialesGoogle(entorno);
  const quien = p.nombre;
  return {
    async generar(pedido: PedidoMedio) {
      const partes: Record<string, unknown>[] = [];
      let texto = pedido.prompt.trim().replace(/\.+$/, '');
      // Todas las referencias del prompt, en orden: «reference image 1» es la primera (D166).
      const refs = (pedido.referencias?.length ? pedido.referencias : pedido.referencia ? [pedido.referencia] : []).slice(0, 3);
      for (const r of refs) {
        const ref = await prepararReferencia(r);
        partes.push({ inlineData: { mimeType: ref.mime, data: ref.base64 } });
      }
      texto = `${texto}${textoReferencias(refs)}`;
      partes.push({ text: `${texto}. Avoid: ${NEGATIVO_MARCA}.` });
      const region = entorno.env.GEMINI_REGION?.trim() || 'global';
      const url = `${urlModelo(region, await cred.proyecto(), p.modelo)}:generateContent`;
      const r = await pedirJson<RespuestaGemini>(entorno, url, {
        method: 'POST',
        headers: { authorization: `Bearer ${await cred.token()}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: partes }],
          generationConfig: { responseModalities: ['IMAGE'], candidateCount: 1, imageConfig: { aspectRatio: pedido.formato } },
        }),
        quien,
      });
      const datos = r.candidates?.[0]?.content?.parts?.find((x) => x.inlineData?.data)?.inlineData?.data;
      if (!datos) throw new ErrorMedios('FALLO', `${quien} no devolvió imagen${motivoSinImagen(r)}`);
      return { bytes: await ajustarImagen(Buffer.from(datos, 'base64'), pedido.formato), mime: 'image/jpeg', costoUsd: p.costoUnidad ?? 0 };
    },
  };
}

/** Veo 3 hace clips de 4, 6 u 8 s; Veo 2, de 5 a 8 s. Se pide el menor que alcance. */
export function segundosVeo(modelo: string, segundos: number): number {
  const s = Math.ceil(segundos);
  if (/veo-3/.test(modelo)) return [4, 6, 8].find((x) => x >= s) ?? 8;
  return Math.min(8, Math.max(5, s));
}

interface OperacionVeo {
  done?: boolean;
  error?: { message?: string };
  response?: { raiMediaFilteredCount?: number; raiMediaFilteredReasons?: string[]; videos?: { bytesBase64Encoded?: string; gcsUri?: string }[] };
}

export function vertexVeo(p: DatosProveedor, entorno: EntornoMedios): GeneradorMedios {
  const cred = credencialesGoogle(entorno);
  const quien = p.nombre;
  const cobrados = (s: number) => segundosVeo(p.modelo, s);
  return {
    segundosCobrados: cobrados,
    async generar(pedido: PedidoMedio) {
      const segundos = pedido.segundos ?? 5;
      const duracion = cobrados(segundos);
      const instancia: Record<string, unknown> = { prompt: pedido.prompt };
      if (pedido.referencia) {
        const ref = await prepararReferencia(pedido.referencia);
        instancia.image = { bytesBase64Encoded: ref.base64, mimeType: ref.mime };
      }
      // Veo solo hace 16:9 y 9:16: el 4:5 y el 1:1 salen de un 9:16 recortado.
      const parametros: Record<string, unknown> = { aspectRatio: '9:16', durationSeconds: duracion, sampleCount: 1, negativePrompt: NEGATIVO_MARCA };
      if (/veo-3/.test(p.modelo)) {
        parametros.generateAudio = false;
        // D166: 1080p (probado en 9:16 con veo-3.1-generate-001: 1080x1920). VEO_RESOLUCION=720p lo baja.
        parametros.resolution = entorno.env.VEO_RESOLUCION?.trim() || '1080p';
      }
      const raiz = base(entorno, await cred.proyecto(), p.modelo);
      const cabeceras = async () => ({ authorization: `Bearer ${await cred.token()}`, 'content-type': 'application/json' });
      const inicio = await pedirJson<{ name?: string }>(entorno, `${raiz}:predictLongRunning`, {
        method: 'POST',
        headers: await cabeceras(),
        body: JSON.stringify({ instances: [instancia], parameters: parametros }),
        quien,
      });
      if (!inicio.name) throw new ErrorMedios('FALLO', `${quien} no devolvió el número de la operación`);
      const fin = await sondear(entorno, 'video', quien, async () => {
        const op = await pedirJson<OperacionVeo>(entorno, `${raiz}:fetchPredictOperation`, {
          method: 'POST',
          headers: await cabeceras(),
          body: JSON.stringify({ operationName: inicio.name }),
          quien,
        });
        if (op.error) throw new ErrorMedios('FALLO', `${quien}: ${op.error.message ?? 'la operación falló'}`);
        return op.done ? op : undefined;
      });
      const video = fin.response?.videos?.[0];
      if (!video) {
        const motivo = fin.response?.raiMediaFilteredReasons?.[0];
        throw new ErrorMedios('FALLO', `${quien} no devolvió video${motivo ? `: el filtro de seguridad lo bloqueó (${motivo})` : ''}`);
      }
      if (!video.bytesBase64Encoded) {
        throw new ErrorMedios('FALLO', `${quien} dejó el video en ${video.gcsUri ?? 'otro lugar'} en vez de devolverlo`);
      }
      const bytes = Buffer.from(video.bytesBase64Encoded, 'base64');
      return {
        bytes: await ajustarVideoAFormato(bytes, pedido.formato, segundos),
        mime: 'video/mp4',
        costoUsd: (p.costoUnidad ?? 0) * duracion,
      };
    },
  };
}
