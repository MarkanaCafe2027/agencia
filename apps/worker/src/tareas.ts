// Despacha una tarea. plan_semanal se construye en C1b, publicar en D2a, metricas en D2c y
// pieza_foto (una foto tal cual, HU-21) en E2d; montaje (rehacer partes del video, HU-23) y
// muestra_voz (HU-31) en E3b; rehacer (alternativas con tu feedback, HU-12) en F3c;
// tendencias (HU-18) en F4.

import { opcionesMetricasDesdeEntorno, recogerMetricas } from './metricas.js';
import { rehacerMontaje } from './montaje.js';
import { muestraDeVoz } from './muestra-voz.js';
import { piezaConFoto } from './pieza-foto.js';
import { planSemanal } from './plan-semanal.js';
import { opcionesDesdeEntorno, publicar } from './publicador.js';
import { rehacer } from './rehacer.js';
import { recogerTendencias } from './tendencias/index.js';
import { MARCAS, TAREAS, VARIABLES_TAREA, type Dependencias, type Marca, type Tarea } from './tipos.js';

export class ErrorTarea extends Error {
  constructor(
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = 'ErrorTarea';
  }
}

export function leerMarca(valor: string | undefined): Marca {
  if (!valor || !MARCAS.includes(valor as Marca)) {
    throw new ErrorTarea('MARCA_INVALIDA', `MARCA debe ser ${MARCAS.join(' o ')}; llegó "${valor ?? ''}".`);
  }
  return valor as Marca;
}

export function leerTarea(valor: string | undefined): Tarea {
  if (!valor || !TAREAS.includes(valor as Tarea)) {
    throw new ErrorTarea('TAREA_INVALIDA', `La tarea debe ser ${TAREAS.join(', ')}; llegó "${valor ?? ''}".`);
  }
  return valor as Tarea;
}

/**
 * Una marca apagada (marca.reglas->>'activa' = 'false', como la consultora) no corre ninguna
 * tarea: falla con MARCA_APAGADA antes de tocar nada (Paso 14.2, D150).
 */
export async function exigirMarcaEncendida(tarea: Tarea, deps: Dependencias): Promise<void> {
  const { rows } = await deps.db.query(`select coalesce((reglas->>'activa')::boolean, true) as activa from marca`);
  if (rows[0] && rows[0].activa === false) {
    throw new ErrorTarea('MARCA_APAGADA', `La marca ${deps.marca} está apagada: ${tarea} no corre (Paso 14).`);
  }
}

/** Devuelve true si la tarea terminó bien (o se omitió a propósito). */
export async function ejecutarTarea(tarea: Tarea, deps: Dependencias): Promise<boolean> {
  await exigirMarcaEncendida(tarea, deps);
  switch (tarea) {
    case 'plan_semanal': {
      const r = await planSemanal(deps);
      return r.estado !== 'error';
    }
    case 'publicar': {
      const r = await publicar(deps, opcionesDesdeEntorno());
      return r.errores.length === 0;
    }
    case 'pieza_foto': {
      const r = await piezaConFoto(deps);
      return r.estado === 'ok';
    }
    case 'montaje': {
      const r = await rehacerMontaje(deps);
      return r.estado === 'ok';
    }
    case 'muestra_voz': {
      const r = await muestraDeVoz(deps);
      return r.estado === 'ok';
    }
    case 'rehacer': {
      const r = await rehacer(deps);
      return r.estado === 'ok';
    }
    case 'tendencias': {
      const r = await recogerTendencias(deps);
      return r.estado === 'ok';
    }
    case 'metricas': {
      const r = await recogerMetricas(deps, opcionesMetricasDesdeEntorno());
      return r.errores.length === 0;
    }
  }
}

/** Las variables de la ejecución que llegan en el entorno del Cloud Run Job (D148). */
export function variablesDelEntorno(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(VARIABLES_TAREA.filter((v) => env[v] !== undefined).map((v) => [v, env[v]!]));
}
