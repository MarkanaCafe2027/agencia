// Cliente de IA para el plan Go de OpenCode (OPENCODE_BASE_URL).
// Cada modelo dice en modelos_ia si se llama con el formato de OpenAI o de Anthropic
// (tipo_api) y en qué ruta (ruta_api). Sin ruta, usa la estándar de cada formato.
// El plan Go exige x-opencode-session en cada pedido y pide que el cliente se identifique con su
// User-Agent (D158).

import { randomBytes } from 'node:crypto';
import type { ModeloIA } from './tipos.js';

export const USER_AGENT = 'markana-agencia/1.0';
/** Para los pedidos sin sesión propia: una por proceso (cada trabajo de Cloud Run es un proceso). */
const PROCESO = randomBytes(6).toString('hex');

/** Sesión estable de un agente en una ejecución: los reintentos y el respaldo cuentan como la misma. */
export function sesionDe(ejecucionId: string, agente: string): string {
  return `ses_${ejecucionId}_${agente}`.replace(/[^A-Za-z0-9_]/g, '');
}

export interface Mensaje {
  rol: 'user' | 'assistant';
  contenido: string;
}

export interface PedidoIA {
  agente: string;
  modelo: ModeloIA;
  sistema: string;
  mensajes: Mensaje[];
  temperatura: number;
  maxTokens: number;
  /** x-opencode-session (D158); sin ella, ses_<proceso>_<agente>. */
  sesion?: string;
}

export interface RespuestaIA {
  texto: string;
  tokensEntrada: number | null;
  tokensSalida: number | null;
}

export interface ClienteIA {
  pedir(p: PedidoIA): Promise<RespuestaIA>;
}

export class ErrorIA extends Error {
  constructor(
    mensaje: string,
    readonly estado?: number,
  ) {
    super(mensaje);
    this.name = 'ErrorIA';
  }
}

const RUTA_POR_DEFECTO = { openai: 'v1/chat/completions', anthropic: 'v1/messages' } as const;

export function crearClienteOpenCode(
  baseUrl = process.env.OPENCODE_BASE_URL,
  clave = process.env.OPENCODE_KEY,
  fetchFn: typeof fetch = fetch,
  tiempoMaxMs = 120_000,
): ClienteIA {
  if (!baseUrl) throw new Error('Falta OPENCODE_BASE_URL.');
  if (!clave) throw new Error('Falta OPENCODE_KEY.');
  const base = baseUrl.replace(/\/+$/, '');

  return {
    async pedir(p) {
      const ruta = (p.modelo.rutaApi ?? RUTA_POR_DEFECTO[p.modelo.tipoApi]).replace(/^\/+/, '');
      const url = `${base}/${ruta}`;
      const anthropic = p.modelo.tipoApi === 'anthropic';
      const cuerpo = anthropic
        ? {
            model: p.modelo.modelId,
            system: p.sistema,
            messages: p.mensajes.map((m) => ({ role: m.rol, content: m.contenido })),
            temperature: p.temperatura,
            max_tokens: p.maxTokens,
          }
        : {
            model: p.modelo.modelId,
            messages: [
              { role: 'system', content: p.sistema },
              ...p.mensajes.map((m) => ({ role: m.rol, content: m.contenido })),
            ],
            temperature: p.temperatura,
            max_tokens: p.maxTokens,
          };
      const comunes = {
        'content-type': 'application/json',
        'user-agent': USER_AGENT,
        'x-opencode-session': p.sesion ?? sesionDe(PROCESO, p.agente),
      };
      const encabezados: Record<string, string> = anthropic
        ? { ...comunes, 'x-api-key': clave, 'anthropic-version': '2023-06-01' }
        : { ...comunes, authorization: `Bearer ${clave}` };

      let r: Response;
      try {
        r = await fetchFn(url, {
          method: 'POST',
          headers: encabezados,
          body: JSON.stringify(cuerpo),
          signal: AbortSignal.timeout(tiempoMaxMs),
        });
      } catch (e) {
        throw new ErrorIA(`No se pudo llamar a ${p.modelo.modelId}: ${(e as Error).message}`);
      }
      if (!r.ok) {
        const detalle = (await r.text().catch(() => '')).slice(0, 300);
        throw new ErrorIA(`${p.modelo.modelId} respondió ${r.status}: ${detalle}`, r.status);
      }
      const json = (await r.json()) as any;
      const texto = anthropic
        ? (json.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('')
        : json.choices?.[0]?.message?.content;
      if (typeof texto !== 'string' || !texto.trim()) {
        throw new ErrorIA(`${p.modelo.modelId} devolvió una respuesta vacía.`);
      }
      return {
        texto,
        tokensEntrada: (anthropic ? json.usage?.input_tokens : json.usage?.prompt_tokens) ?? null,
        tokensSalida: (anthropic ? json.usage?.output_tokens : json.usage?.completion_tokens) ?? null,
      };
    },
  };
}
