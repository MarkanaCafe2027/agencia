// El Director trabaja con los especialistas como herramientas.
// Protocolo (igual para modelos con formato OpenAI o Anthropic): en cada turno el
// Director responde un solo objeto JSON, o {"llamar": {"agente", "tarea"}} para
// encargar un trabajo, o el plan final. El worker corre al especialista y le devuelve
// su respuesta en el siguiente mensaje.

import { extraerJson } from './json.js';
import { llamarAgente } from './especialista.js';
import { validarEsqueleto, type Esqueleto, type FechaObligatoria } from './piezas.js';
import type { Mensaje } from './ia.js';
import type { ConfigAgente, Dependencias } from './tipos.js';

export const MAX_TURNOS_DIRECTOR = 40;

export class ErrorPlan extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorPlan';
  }
}

const FINAL_PLAN = 'Cuando tengas el plan completo, responde con el JSON del plan (el de "Respuesta").';

export function protocoloEquipo(especialistas: ConfigAgente[], final = FINAL_PLAN): string {
  return [
    '## Cómo llamas a tu equipo (protocolo del worker)',
    'Responde siempre con un solo objeto JSON, sin texto antes ni después.',
    'Para encargar un trabajo a un especialista responde:',
    '{"llamar": {"agente": "<clave>", "tarea": "<instrucción completa, con todo el contexto que necesita>"}}',
    'Recibirás su respuesta en el siguiente mensaje. Encarga un trabajo por turno.',
    'Escribe tareas breves: resume solo el contexto que el especialista necesita; nunca copies completa la respuesta de otro especialista.',
    'Dentro de los textos del JSON, escapa las comillas dobles (\\") y los saltos de línea (\\n).',
    `Especialistas disponibles: ${especialistas.map((e) => e.clave).join(', ')}.`,
    final,
  ].join('\n');
}

/** Lo que devuelve un validador de la respuesta final del Director. */
export type Validacion<T> = { ok: true; valor: T } | { ok: false; error: string };

/**
 * Conversación del Director con su equipo hasta que su respuesta final pase `validar`.
 * `permitidos` limita los especialistas que puede llamar (modo rehacer, HU-12: solo los de lo
 * marcado). `que` nombra la respuesta en los mensajes de corrección («el plan», «las alternativas»).
 */
export async function conversarDirector<T>(
  deps: Dependencias,
  ejecucionId: string,
  agentes: Map<string, ConfigAgente>,
  pedido: string,
  validar: (json: unknown) => Validacion<T>,
  { permitidos, que = 'el plan', final }: { permitidos?: string[]; que?: string; final?: string } = {},
): Promise<T> {
  const director = agentes.get('director');
  if (!director) throw new ErrorPlan('El Director no está activo en agente_config.');
  const especialistas = [...agentes.values()].filter(
    (a) => a.rol === 'especialista' && (!permitidos || permitidos.includes(a.clave)),
  );
  const conProtocolo: ConfigAgente = { ...director, skill: `${director.skill}\n\n${protocoloEquipo(especialistas, final)}` };

  const mensajes: Mensaje[] = [{ rol: 'user', contenido: pedido }];
  let invalidos = 0;

  for (let turno = 1; turno <= MAX_TURNOS_DIRECTOR; turno++) {
    const texto = await llamarAgente(deps, ejecucionId, conProtocolo, mensajes);
    mensajes.push({ rol: 'assistant', contenido: texto });

    let json: unknown;
    try {
      json = extraerJson(texto);
    } catch (e) {
      json = undefined;
      const error = (e as Error).message;
      if (++invalidos >= 2) throw new ErrorPlan(`El Director devolvió un JSON inválido dos veces: ${error}`);
      mensajes.push({ rol: 'user', contenido: `Tu respuesta no es un JSON válido (${error}). Corrígela y responde solo el JSON.` });
      continue;
    }

    const llamada = (json as any)?.llamar;
    if (llamada) {
      const especialista = especialistas.find((e) => e.clave === String(llamada.agente));
      if (!especialista || !llamada.tarea) {
        mensajes.push({
          rol: 'user',
          contenido: `No puedo encargar eso: "${llamada.agente}" no es un especialista disponible o falta la tarea.`,
        });
        continue;
      }
      let respuesta: string;
      try {
        respuesta = await llamarAgente(deps, ejecucionId, especialista, [{ rol: 'user', contenido: String(llamada.tarea) }]);
      } catch (e) {
        respuesta = `ERROR: ${(e as Error).message}. Sigue sin este trabajo o encárgalo de nuevo.`;
      }
      mensajes.push({ rol: 'user', contenido: `Respuesta de ${especialista.clave}:\n${respuesta}` });
      continue;
    }

    const r = validar(json);
    if (r.ok) return r.valor;
    if (++invalidos >= 2) throw new ErrorPlan(`El Director devolvió un JSON inválido dos veces: ${r.error}`);
    mensajes.push({
      rol: 'user',
      contenido: `${que[0].toUpperCase()}${que.slice(1)} no cumple el formato: ${r.error}. Corrígelo y responde solo el JSON.`,
    });
  }
  throw new ErrorPlan(`El Director no entregó ${que} en ${MAX_TURNOS_DIRECTOR} turnos.`);
}

/** J1 (D161): en el plan semanal el Director solo habla con el Investigador y el Estratega. */
export const EQUIPO_ESQUELETO = ['investigador', 'estratega'];

/**
 * Etapa 1 del plan semanal (J1, D161): el Director, con el Investigador y el Estratega, entrega el
 * esqueleto del plan. Lanza ErrorPlan si no lo logra.
 */
export async function correrDirector(
  deps: Dependencias,
  ejecucionId: string,
  agentes: Map<string, ConfigAgente>,
  pedido: string,
  hoy: string,
  { fechas = [], video = true }: { fechas?: FechaObligatoria[]; video?: boolean } = {},
): Promise<Esqueleto> {
  return conversarDirector<Esqueleto>(
    deps, ejecucionId, agentes, pedido,
    (json) => {
      const r = validarEsqueleto(json, hoy, { fechas, video });
      return r.ok ? { ok: true, valor: r.esqueleto } : r;
    },
    {
      permitidos: EQUIPO_ESQUELETO,
      que: 'el esqueleto',
      final: 'Cuando tengas el esqueleto, responde con su JSON (el de «Respuesta del plan semanal: el esqueleto»). Los textos, el arte, el guion, el audio y el montaje los pide el worker después, pieza por pieza.',
    },
  );
}
