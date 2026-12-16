// Voces de Google Cloud Text-to-Speech (Gemini-TTS y Chirp 3 HD, Paso 8.3) y música de Lyria en
// Vertex AI (8.4). Como Imagen y Veo, entran con el token de la cuenta de servicio, sin clave, por
// la API REST (D107). Se conectan de verdad en la nube (subpasos 11.3 y 13.7).

import { credencialesGoogle, urlModelo } from '../medios/vertex.js';
import { pedirJson, type EntornoMedios } from '../medios/http.js';
import { ErrorMedios, type DatosProveedor } from '../medios/tipos.js';
import { type GeneradorMusica, type GeneradorVoz, type PedidoVoz } from './tipos.js';
import { pareceIngles } from './idioma.js';

const TTS = 'https://texttospeech.googleapis.com/v1/text:synthesize';

/** El estilo de la voz y el de la línea, juntos, como instrucción para Gemini-TTS. */
export function instruccionDeEstilo(p: PedidoVoz): string {
  return [p.voz.estilo, p.estilo].map((x) => x?.trim()).filter(Boolean).join('. ');
}

async function sintetizar(entorno: EntornoMedios, quien: string, cuerpo: unknown): Promise<Buffer> {
  const cred = credencialesGoogle(entorno);
  const r = await pedirJson<{ audioContent?: string }>(entorno, TTS, {
    method: 'POST',
    headers: { authorization: `Bearer ${await cred.token()}`, 'x-goog-user-project': await cred.proyecto(), 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
    quien,
  });
  if (!r.audioContent) throw new ErrorMedios('FALLO', `${quien} no devolvió audio`);
  return Buffer.from(r.audioContent, 'base64');
}

/** Gemini-TTS: la voz del catálogo más una instrucción de estilo en lenguaje natural. */
export function geminiTts(p: DatosProveedor, entorno: EntornoMedios): GeneradorVoz {
  return {
    async hablar(pedido) {
      const prompt = instruccionDeEstilo(pedido);
      const bytes = await sintetizar(entorno, p.nombre, {
        input: { text: pedido.texto, ...(prompt ? { prompt } : {}) },
        voice: { languageCode: pedido.voz.idioma, name: pedido.voz.vozId, modelName: p.modelo },
        audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 },
      });
      return { bytes, mime: 'audio/wav', costoUsd: (p.costoUnidad ?? 0) * pedido.texto.length };
    },
  };
}

/** Chirp 3 HD: voces fijas (es-US-Chirp3-HD-…); no acepta instrucción de estilo. */
export function chirp3(p: DatosProveedor, entorno: EntornoMedios): GeneradorVoz {
  return {
    async hablar(pedido) {
      const bytes = await sintetizar(entorno, p.nombre, {
        input: { text: pedido.texto },
        voice: { languageCode: pedido.voz.idioma, name: pedido.voz.vozId },
        audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 },
      });
      return { bytes, mime: 'audio/wav', costoUsd: (p.costoUnidad ?? 0) * pedido.texto.length };
    },
  };
}

/** Lyria en Vertex AI: una pista instrumental de unos 30 s, sin voces cantadas. Lyria 2 solo está
 * en la región global (D155): LYRIA_REGION la cambia si Google la abre en otra. */
export function lyria(p: DatosProveedor, entorno: EntornoMedios): GeneradorMusica {
  const cred = credencialesGoogle(entorno);
  return {
    async componer(pedido) {
      // Con español, Lyria responde 400: mejor un error claro sin llamarla (D163).
      if (!pareceIngles(pedido.prompt)) {
        throw new ErrorMedios('FALLO', `${p.nombre} solo acepta el prompt de la música en inglés, y este no lo está: «${pedido.prompt.slice(0, 80)}»`);
      }
      const region = entorno.env.LYRIA_REGION?.trim() || 'global';
      const url = `${urlModelo(region, await cred.proyecto(), p.modelo)}:predict`;
      const r = await pedirJson<{ predictions?: { bytesBase64Encoded?: string; audioContent?: string }[] }>(entorno, url, {
        method: 'POST',
        headers: { authorization: `Bearer ${await cred.token()}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          instances: [{ prompt: `${pedido.prompt}. Instrumental only.`, negative_prompt: 'vocals, singing, lyrics, speech, harsh, distorted' }],
          parameters: { sample_count: 1 },
        }),
        quien: p.nombre,
      });
      const b64 = r.predictions?.map((x) => x.bytesBase64Encoded ?? x.audioContent).find(Boolean);
      if (!b64) throw new ErrorMedios('FALLO', `${p.nombre} no devolvió música`);
      // Una pista de 30 s alcanza para un video de 15 s; se cobra por pista.
      return { bytes: Buffer.from(b64, 'base64'), mime: 'audio/wav', costoUsd: p.costoUnidad ?? 0 };
    },
  };
}
