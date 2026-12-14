// Despacha una tarea. plan_semanal se construye en C1b; metricas y publicar llegan en el Paso 7.

import { planSemanal } from './plan-semanal.js';
import { MARCAS, TAREAS, type Dependencias, type Marca, type Tarea } from './tipos.js';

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

/** Devuelve true si la tarea terminó bien (o se omitió a propósito). */
export async function ejecutarTarea(tarea: Tarea, deps: Dependencias): Promise<boolean> {
  switch (tarea) {
    case 'plan_semanal': {
      const r = await planSemanal(deps);
      return r.estado !== 'error';
    }
    case 'metricas':
    case 'publicar':
      throw new ErrorTarea('TAREA_NO_DISPONIBLE', `La tarea ${tarea} se construye en el Paso 7.`);
  }
}
