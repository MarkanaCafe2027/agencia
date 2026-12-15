// Voces de ElevenLabs (Paso 8.3): la clave sale del secreto <marca>-elevenlabs-key, montado como
// MARKANA_ELEVENLABS_KEY (D107). La respuesta es el MP3 mismo.

import { claveDe, type EntornoMedios } from '../medios/http.js';
import { ErrorMedios, type DatosProveedor } from '../medios/tipos.js';
import type { GeneradorVoz } from './tipos.js';

const BASE = 'https://api.elevenlabs.io/v1/text-to-speech';
const MAX_BYTES = 10 * 1024 * 1024;

export function elevenlabs(p: DatosProveedor, entorno: EntornoMedios): GeneradorVoz {
  const clave = claveDe(p.secreto, entorno.env, p.nombre);
  return {
    async hablar(pedido) {
      let r: Response;
      try {
        r = await entorno.fetch(`${BASE}/${encodeURIComponent(pedido.voz.vozId)}?output_format=mp3_44100_128`, {
          method: 'POST',
          headers: { 'xi-api-key': clave, 'content-type': 'application/json', accept: 'audio/mpeg' },
          body: JSON.stringify({
            text: pedido.texto,
            model_id: p.modelo,
            language_code: pedido.voz.idioma.slice(0, 2),
            voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.2 },
          }),
          signal: AbortSignal.timeout(60_000),
        });
      } catch (e) {
        throw new ErrorMedios('FALLO', `${p.nombre} no respondió (${(e as Error).message.split(clave).join('***')})`);
      }
      if (!r.ok) {
        const texto = (await r.text()).split(clave).join('***').replace(/\s+/g, ' ').slice(0, 200);
        const motivo = r.status === 401 || r.status === 403 ? 'la clave no es válida o no tiene permiso' : r.status === 429 ? 'demasiados pedidos seguidos' : `respondió ${r.status}`;
        throw new ErrorMedios('FALLO', `${p.nombre}: ${motivo} (${texto})`);
      }
      const bytes = Buffer.from(await r.arrayBuffer());
      if (!bytes.length) throw new ErrorMedios('FALLO', `${p.nombre} devolvió un audio vacío`);
      if (bytes.length > MAX_BYTES) throw new ErrorMedios('FALLO', `El audio de ${p.nombre} pesa demasiado`);
      return { bytes, mime: 'audio/mpeg', costoUsd: (p.costoUnidad ?? 0) * pedido.texto.length };
    },
  };
}
