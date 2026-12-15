// El Director trabaja con los especialistas como herramientas.
// Protocolo (igual para modelos con formato OpenAI o Anthropic): en cada turno el
// Director responde un solo objeto JSON, o {"llamar": {"agente", "tarea"}} para
// encargar un trabajo, o el plan final. El worker corre al especialista y le devuelve
// su respuesta en el siguiente mensaje.

import { extraerJson } from './json.js';
import { llamarAgente } from './especialista.js';
import { validarPlan, type FechaObligatoria, type Plan } from './piezas.js';
import type { Mensaje } from './ia.js';
import type { ConfigAgente, Dependencias } from './tipos.js';

export const MAX_TURNOS_DIRECTOR = 40;

export class ErrorPlan extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorPlan';
  }
}

export function protocoloEquipo(especialistas: ConfigAgente[]): string {
  return [
    '## Cómo llamas a tu equipo (protocolo del worker)',
    'Responde siempre con un solo objeto JSON, sin texto antes ni después.',
    'Para encargar un trabajo a un especialista responde:',
    '{"llamar": {"agente": "<clave>", "tarea": "<instrucción completa, con todo el contexto que necesita>"}}',
    'Recibirás su respuesta en el siguiente mensaje. Encarga un trabajo por turno.',
    `Especialistas disponibles: ${especialistas.map((e) => e.clave).join(', ')}.`,
    'Cuando tengas el plan completo, responde con el JSON del plan (el de "Respuesta").',
  ].join('\n');
}

/** Corre al Director hasta que entregue un plan válido. Lanza ErrorPlan si no lo logra. */
export async function correrDirector(
  deps: Dependencias,
  ejecucionId: string,
  agentes: Map<string, ConfigAgente>,
  pedido: string,
  hoy: string,
  fechas: FechaObligatoria[] = [],
): Promise<Plan> {
  const director = agentes.get('director');
  if (!director) throw new ErrorPlan('El Director no está activo en agente_config.');
  const especialistas = [...agentes.values()].filter((a) => a.rol === 'especialista');
  const conProtocolo: ConfigAgente = { ...director, skill: `${director.skill}\n\n${protocoloEquipo(especialistas)}` };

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
      const especialista = agentes.get(String(llamada.agente));
      if (!especialista || especialista.rol !== 'especialista' || !llamada.tarea) {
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

    const r = validarPlan(json, hoy, { fechas });
    if (r.ok) return r.plan;
    if (++invalidos >= 2) throw new ErrorPlan(`El Director devolvió un JSON inválido dos veces: ${r.error}`);
    mensajes.push({
      rol: 'user',
      contenido: `El plan no cumple el formato: ${r.error}. Corrígelo y responde solo el JSON del plan.`,
    });
  }
  throw new ErrorPlan(`El Director no entregó el plan en ${MAX_TURNOS_DIRECTOR} turnos.`);
}
