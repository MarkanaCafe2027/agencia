// Una llamada a un agente = un paso en pasos_ejecucion (pensando → ok o error).
// El modelo principal se intenta 2 veces; si falla las dos, se usa el de respaldo
// y el paso queda con uso_respaldo = true. La Agencia de Marketing 3D ve cada cambio
// por el aviso pg_notify('pasos') de 001_esquema.sql.

import { sesionDe, type Mensaje } from './ia.js';
import type { ConfigAgente, Dependencias, ModeloIA } from './tipos.js';

export const INTENTOS_PRINCIPAL = 2;

function esperaEntreIntentos(): number {
  const ms = Number(process.env.REINTENTO_ESPERA_MS ?? 2000);
  return Number.isFinite(ms) && ms >= 0 ? ms : 2000;
}

export function costoUsd(modelo: ModeloIA, tokensEntrada: number | null, tokensSalida: number | null): number | null {
  if (modelo.precioInUsdMtok === null && modelo.precioOutUsdMtok === null) return null;
  const entrada = ((tokensEntrada ?? 0) / 1e6) * (modelo.precioInUsdMtok ?? 0);
  const salida = ((tokensSalida ?? 0) / 1e6) * (modelo.precioOutUsdMtok ?? 0);
  return Math.round((entrada + salida) * 1e5) / 1e5;
}

/**
 * Llama a un agente con su skill como instrucción de sistema y devuelve el texto de su respuesta.
 * `mensajes` permite conversaciones de varios turnos (el Director con su equipo).
 */
export async function llamarAgente(
  deps: Dependencias,
  ejecucionId: string,
  agente: ConfigAgente,
  mensajes: Mensaje[],
): Promise<string> {
  const { db, ia } = deps;
  const entrada = mensajes[mensajes.length - 1]?.contenido ?? '';
  const {
    rows: [paso],
  } = await db.query(
    `insert into pasos_ejecucion (ejecucion_id, agente_id, modelo_id, estado, entrada)
     values ($1, $2, $3, 'pensando', $4) returning id`,
    [ejecucionId, agente.agenteId, agente.modelo.uuid, entrada],
  );
  const inicio = Date.now();
  const sistema = agente.instruccionesExtra ? `${agente.skill}\n\n${agente.instruccionesExtra}` : agente.skill;
  const pedir = (modelo: ModeloIA) =>
    ia.pedir({
      agente: agente.clave,
      modelo,
      sistema,
      mensajes,
      temperatura: agente.temperatura,
      maxTokens: agente.maxTokensSalida,
      sesion: sesionDe(ejecucionId, agente.clave),
    });

  const errores: string[] = [];
  let usado = agente.modelo;
  let respaldo = false;
  let respuesta;
  for (let intento = 1; intento <= INTENTOS_PRINCIPAL && !respuesta; intento++) {
    try {
      respuesta = await pedir(agente.modelo);
    } catch (e) {
      errores.push(`${agente.modelo.modelId} (intento ${intento}): ${(e as Error).message}`);
      if (intento < INTENTOS_PRINCIPAL) await new Promise((r) => setTimeout(r, esperaEntreIntentos()));
    }
  }
  if (!respuesta && agente.respaldo) {
    respaldo = true;
    usado = agente.respaldo;
    try {
      respuesta = await pedir(agente.respaldo);
    } catch (e) {
      errores.push(`${agente.respaldo.modelId} (respaldo): ${(e as Error).message}`);
    }
  }

  if (!respuesta) {
    const error = errores.join(' | ');
    await db.query(
      `update pasos_ejecucion set estado = 'error', modelo_id = $2, uso_respaldo = $3, error = $4,
         duracion_ms = $5, actualizado_en = now() where id = $1`,
      [paso.id, usado.uuid, respaldo, error, Date.now() - inicio],
    );
    throw new Error(`El agente ${agente.clave} no respondió: ${error}`);
  }

  // Con respaldo, el paso sale ok pero guarda por qué falló el principal (D159).
  const fallaPrincipal = respaldo && errores.length ? `El principal falló: ${errores.join(' | ')}` : null;
  await db.query(
    `update pasos_ejecucion set estado = 'ok', modelo_id = $2, uso_respaldo = $3, salida = $4,
       tokens_entrada = $5, tokens_salida = $6, costo_usd = $7, duracion_ms = $8, error = $9, actualizado_en = now()
     where id = $1`,
    [
      paso.id,
      usado.uuid,
      respaldo,
      respuesta.texto,
      respuesta.tokensEntrada,
      respuesta.tokensSalida,
      costoUsd(usado, respuesta.tokensEntrada, respuesta.tokensSalida),
      Date.now() - inicio,
      fallaPrincipal,
    ],
  );
  return respuesta.texto;
}
