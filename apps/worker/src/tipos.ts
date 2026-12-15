import type { Pool } from 'pg';
import type { Almacen } from './almacen.js';
import type { ClienteIA } from './ia.js';
import type { OpcionesMedios } from './medios/index.js';
import type { OpcionesAudio } from './audio/index.js';

export type Marca = 'markana' | 'consultora';
export const MARCAS: readonly Marca[] = ['markana', 'consultora'];

export type Tarea = 'plan_semanal' | 'metricas' | 'publicar' | 'pieza_foto' | 'montaje' | 'muestra_voz' | 'rehacer' | 'tendencias';
export const TAREAS: readonly Tarea[] = ['plan_semanal', 'metricas', 'publicar', 'pieza_foto', 'montaje', 'muestra_voz', 'rehacer', 'tendencias'];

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
  /** Bucket de la marca; si falta, sale de STORAGE_EMULATOR_HOST y BUCKET (D104). */
  almacen?: Almacen;
  /** Generadores de medios; si falta, sale de MEDIOS_MODO (Paso 8.1). */
  medios?: OpcionesMedios & OpcionesAudio;
}

export const registroConsola: Registro = {
  info: (m) => console.log(m),
  error: (m) => console.error(m),
};
