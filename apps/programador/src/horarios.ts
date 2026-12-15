// G0 (Paso 2.3 y 10.1, D146): los mismos horarios que Cloud Scheduler tendrá en la nube (Pasos 13.5
// y 13.6), en hora de Lima. El programador solo corre en local: en la nube no se despliega.

export interface Horario {
  tarea: 'plan_semanal' | 'metricas' | 'publicar' | 'tendencias';
  /** Expresión cron de 5 campos, en hora de Lima. */
  cron: string;
  descripcion: string;
}

export const ZONA = 'America/Lima';

export const HORARIOS: readonly Horario[] = [
  { tarea: 'tendencias', cron: '0 20 * * 0', descripcion: 'domingo a las 8 p.m.' },
  { tarea: 'plan_semanal', cron: '0 7 * * 1', descripcion: 'lunes a las 7 a.m.' },
  { tarea: 'metricas', cron: '0 6 * * *', descripcion: 'todos los días a las 6 a.m.' },
  { tarea: 'publicar', cron: '*/5 * * * *', descripcion: 'cada 5 minutos' },
];

export const MARCAS = ['markana', 'consultora'] as const;
export type Marca = (typeof MARCAS)[number];

/** Las marcas que tienen worker en este entorno (WORKER_URL_{MARCA}); la consultora está apagada. */
export function workers(env: Record<string, string | undefined>): { marca: Marca; url: string }[] {
  return MARCAS.flatMap((marca) => {
    const url = env[`WORKER_URL_${marca.toUpperCase()}`]?.trim();
    return url && /^https?:\/\//.test(url) ? [{ marca, url }] : [];
  });
}
