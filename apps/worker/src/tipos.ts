import type { Pool } from 'pg';
import type { ClienteIA } from './ia.js';

export type Marca = 'markana' | 'consultora';
export const MARCAS: readonly Marca[] = ['markana', 'consultora'];

export type Tarea = 'plan_semanal' | 'metricas' | 'publicar';
export const TAREAS: readonly Tarea[] = ['plan_semanal', 'metricas', 'publicar'];

export interface ModeloIA {
  uuid: string;
  modelId: string;
  tipoApi: 'openai' | 'anthropic';
  rutaApi: string | null;
  precioInUsdMtok: number | null;
  precioOutUsdMtok: number | null;
}

/** Una fila de v_config_agentes con los datos de sus modelos. */
export interface ConfigAgente {
  agenteId: string;
  clave: string;
  rol: 'orquestador' | 'especialista';
  modelo: ModeloIA;
  respaldo: ModeloIA | null;
  temperatura: number;
  maxTokensSalida: number;
  instruccionesExtra: string | null;
  /** Skill con los marcadores ya llenos. */
  skill: string;
}

export interface Registro {
  info(mensaje: string): void;
  error(mensaje: string): void;
}

/** Todo lo que una tarea necesita de afuera; en las pruebas se reemplaza. */
export interface Dependencias {
  db: Pool;
  ia: ClienteIA;
  marca: Marca;
  ahora: () => Date;
  log: Registro;
  /** Variables propias de la ejecución (BRIEF, FEEDBACK_ID, MODO...). */
  variables: Record<string, string>;
}

export const registroConsola: Registro = {
  info: (m) => console.log(m),
  error: (m) => console.error(m),
};
