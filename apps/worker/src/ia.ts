// Cliente de IA para el plan Go de OpenCode (OPENCODE_BASE_URL).
// Cada modelo dice en modelos_ia si se llama con el formato de OpenAI o de Anthropic
// (tipo_api) y en qué ruta (ruta_api). Sin ruta, usa la estándar de cada formato.
// El plan Go exige x-opencode-session en cada pedido y pide que el cliente se identifique con su
// User-Agent (D158).
// Una respuesta cortada por el límite de tokens de salida es un error, no un texto a medias: así
// se reintenta y pasa al respaldo como cualquier falla. El tiempo máximo por llamada sale de
// IA_TIEMPO_MAX_MS (5 minutos por defecto), porque los modelos que razonan tardan más (D159), y
// crece con el límite de tokens del agente: 20 ms por token (D160).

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

/** Respuestas que dependen de la cuenta de la clave: sin saldo, sin permiso o en su límite (D179). */
const RECHAZO_DE_CUENTA = new Set([401, 402, 403, 429]);

export const TIEMPO_MAX_POR_DEFECTO_MS = 300_000;
/** 50 tokens por segundo: kimi-k3.1-pro escribió unos 70 en la nube, así queda margen (D160). */
export const MS_POR_TOKEN = 20;

/** Tiempo máximo por llamada: IA_TIEMPO_MAX_MS si es un número positivo; si no, 5 minutos. */
export function tiempoMaxDesdeEntorno(valor = process.env.IA_TIEMPO_MAX_MS): number {
  const ms = Number(valor);
  return valor && Number.isFinite(ms) && ms > 0 ? ms : TIEMPO_MAX_POR_DEFECTO_MS;
}

/** El tiempo de una llamada crece con su límite de tokens, sin bajar del mínimo (D160). */
export function tiempoDePedido(minimoMs: number, maxTokens: number, msPorToken = MS_POR_TOKEN): number {
  return Math.max(minimoMs, maxTokens * msPorToken);
}

export function crearClienteOpenCode(
  baseUrl = process.env.OPENCODE_BASE_URL,
  clave = process.env.OPENCODE_KEY,
  fetchFn: typeof fetch = fetch,
  tiempoMaxMs = tiempoMaxDesdeEntorno(),
  msPorToken = MS_POR_TOKEN,
): ClienteIA {
  if (!baseUrl) throw new Error('Falta OPENCODE_BASE_URL.');
  // D179: una o varias claves separadas por coma, en orden de uso.
  const claves = (clave ?? '').split(',').map((c) => c.trim()).filter(Boolean);
  if (!claves.length) throw new Error('Falta OPENCODE_KEY.');
  const base = baseUrl.replace(/\/+$/, '');
  /** La última clave que no fue rechazada; los pedidos siguientes empiezan por ella. */
  let actual = 0;

  /** Prueba cada clave una vez mientras la respuesta sea un rechazo de la cuenta. */
  async function conRotacion(enviar: (clave: string) => Promise<Response>): Promise<Response> {
    const primera = actual;
    for (let n = 0; ; n++) {
      const i = (primera + n) % claves.length;
      const r = await enviar(claves[i]);
      if (!RECHAZO_DE_CUENTA.has(r.status)) {
        actual = i;
        return r;
      }
      if (n === claves.length - 1) return r;
      // Nunca se escribe la clave, solo su posición.
      console.warn(
        `OpenCode: la clave ${i + 1} de ${claves.length} respondió ${r.status}; se prueba la ${((i + 1) % claves.length) + 1}.`,
      );
      await r.body?.cancel();
    }
  }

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
      const encabezados = (k: string): Record<string, string> =>
        anthropic
          ? { ...comunes, 'x-api-key': k, 'anthropic-version': '2023-06-01' }
          : { ...comunes, authorization: `Bearer ${k}` };

      const tiempo = tiempoDePedido(tiempoMaxMs, p.maxTokens, msPorToken);
      let r: Response;
      try {
        r = await conRotacion((k) =>
          fetchFn(url, {
            method: 'POST',
            headers: encabezados(k),
            body: JSON.stringify(cuerpo),
            signal: AbortSignal.timeout(tiempo),
          }),
        );
      } catch (e) {
        if ((e as Error).name === 'TimeoutError') {
          throw new ErrorIA(`${p.modelo.modelId} no respondió en ${Math.round(tiempo / 1000)} s.`);
        }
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
      const cortada = anthropic ? json.stop_reason === 'max_tokens' : json.choices?.[0]?.finish_reason === 'length';
      if (cortada) {
        const vacia = typeof texto !== 'string' || !texto.trim();
        throw new ErrorIA(
          `${p.modelo.modelId} se cortó al llegar al límite de ${p.maxTokens} tokens de salida` +
            (vacia ? ' sin escribir la respuesta (los usó al razonar).' : '.'),
        );
      }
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
