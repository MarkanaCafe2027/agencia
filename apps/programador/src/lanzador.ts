// Llama al worker de una marca (POST /lanzar, el mismo servidor local que usa el panel) y no
// lanza una tarea si la anterior de esa marca todavía no respondió.

export interface Registro {
  info(m: string): void;
  error(m: string): void;
}

export type ResultadoLanzar = 'lanzada' | 'omitida' | 'fallo';

export function crearLanzador(f: typeof fetch, log: Registro, esperaMs = 10_000) {
  const enVuelo = new Set<string>();
  return async function lanzar(marca: string, url: string, tarea: string): Promise<ResultadoLanzar> {
    const clave = `${marca}:${tarea}`;
    if (enVuelo.has(clave)) {
      log.info(`${clave}: la llamada anterior sigue en curso, se omite esta.`);
      return 'omitida';
    }
    enVuelo.add(clave);
    try {
      const r = await f(new URL('/lanzar', url), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tarea, variables: {} }),
        signal: AbortSignal.timeout(esperaMs),
      });
      if (r.status !== 202) {
        log.error(`${clave}: el worker respondió ${r.status}. ${(await r.text()).slice(0, 300)}`);
        return 'fallo';
      }
      log.info(`${clave}: lanzada.`);
      return 'lanzada';
    } catch (e) {
      log.error(`${clave}: no pude llamar al worker (${(e as Error).message}).`);
      return 'fallo';
    } finally {
      enVuelo.delete(clave);
    }
  };
}
