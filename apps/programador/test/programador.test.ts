// G0 (D146): los horarios del programador local y la llamada al worker, sin red.

import cron from 'node-cron';
import { describe, expect, it } from 'vitest';
import { HORARIOS, ZONA, workers } from '../src/horarios.ts';
import { crearLanzador } from '../src/lanzador.ts';

const silencio = { info: () => {}, error: () => {} };

describe('horarios', () => {
  it('son los de Cloud Scheduler (13.5 y 13.6), válidos y en hora de Lima', () => {
    expect(ZONA).toBe('America/Lima');
    expect(Object.fromEntries(HORARIOS.map((h) => [h.tarea, h.cron]))).toEqual({
      tendencias: '0 20 * * 0',
      plan_semanal: '0 7 * * 1',
      metricas: '0 6 * * *',
      publicar: '*/5 * * * *',
    });
    for (const h of HORARIOS) expect(cron.validate(h.cron)).toBe(true);
  });

  it('solo llama a las marcas con WORKER_URL', () => {
    expect(workers({ WORKER_URL_MARKANA: 'http://worker-markana:8081' })).toEqual([{ marca: 'markana', url: 'http://worker-markana:8081' }]);
    expect(workers({ WORKER_URL_MARKANA: 'worker' })).toEqual([]);
    expect(workers({})).toEqual([]);
  });
});

describe('lanzador', () => {
  it('manda POST /lanzar con la tarea y sin variables; 202 es lanzada', async () => {
    const pedidos: { url: string; cuerpo: unknown }[] = [];
    const f = (async (url: URL, init: RequestInit) => {
      pedidos.push({ url: String(url), cuerpo: JSON.parse(String(init.body)) });
      return new Response('{}', { status: 202 });
    }) as unknown as typeof fetch;
    expect(await crearLanzador(f, silencio)('markana', 'http://worker-markana:8081', 'tendencias')).toBe('lanzada');
    expect(pedidos).toEqual([{ url: 'http://worker-markana:8081/lanzar', cuerpo: { tarea: 'tendencias', variables: {} } }]);
  });

  it('si la anterior sigue en curso se omite; un error del worker o de red es un fallo y no detiene al programador', async () => {
    let soltar!: () => void;
    const espera = new Promise<void>((r) => (soltar = r));
    const lenta = (async () => {
      await espera;
      return new Response('{}', { status: 202 });
    }) as unknown as typeof fetch;
    const lanzar = crearLanzador(lenta, silencio);
    const primera = lanzar('markana', 'http://w', 'publicar');
    expect(await lanzar('markana', 'http://w', 'publicar')).toBe('omitida');
    soltar();
    expect(await primera).toBe('lanzada');

    const errores: string[] = [];
    const log = { info: () => {}, error: (m: string) => errores.push(m) };
    const mal = (async () => Response.json({ error: { codigo: 'TAREA_INVALIDA' } }, { status: 400 })) as unknown as typeof fetch;
    expect(await crearLanzador(mal, log)('markana', 'http://w', 'publicar')).toBe('fallo');
    const caida = (async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;
    expect(await crearLanzador(caida, log)('markana', 'http://w', 'publicar')).toBe('fallo');
    expect(errores[0]).toContain('respondió 400');
    expect(errores[1]).toContain('ECONNREFUSED');
  });
});
