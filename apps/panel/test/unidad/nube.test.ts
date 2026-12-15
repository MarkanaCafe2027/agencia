// H3a (D148): el panel en Cloud Run lanza los trabajos con la API de Cloud Run Jobs.

import { afterEach, describe, expect, it } from 'vitest';
import { lanzarEnCloudRun, TRABAJO_DE_TAREA } from '../../lib/ejecuciones';
import { olvidarToken } from '../../lib/google';

const ENV = { GOOGLE_CLOUD_PROJECT: 'agencia-agentes', REGION: 'southamerica-west1' };

function fetchFalso(respuesta = new Response('{}')) {
  const pedidos: { url: string; init?: RequestInit }[] = [];
  const f = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = String(entrada);
    if (url.startsWith('http://metadata.google.internal/')) return Response.json({ access_token: 'tok-panel', expires_in: 3600 });
    pedidos.push({ url, init });
    return respuesta;
  }) as typeof fetch;
  return { f, pedidos };
}

afterEach(() => olvidarToken());

describe('LANZADOR=cloudrun', () => {
  it('ejecuta markana-plan con TAREA y EJECUCION_ID como entorno de esa ejecución', async () => {
    const { f, pedidos } = fetchFalso();
    await lanzarEnCloudRun('markana', 'plan_semanal', { EJECUCION_ID: 'e-1' }, ENV, f);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].url).toBe('https://run.googleapis.com/v2/projects/agencia-agentes/locations/southamerica-west1/jobs/markana-plan:run');
    expect(new Headers(pedidos[0].init?.headers).get('authorization')).toBe('Bearer tok-panel');
    expect(JSON.parse(String(pedidos[0].init?.body))).toEqual({
      overrides: { containerOverrides: [{ env: [{ name: 'TAREA', value: 'plan_semanal' }, { name: 'EJECUCION_ID', value: 'e-1' }] }] },
    });
  });

  it('las tareas cortas con FFmpeg o medios van al trabajo de alternativas', async () => {
    for (const tarea of ['montaje', 'muestra_voz', 'pieza_foto', 'rehacer']) {
      const { f, pedidos } = fetchFalso();
      await lanzarEnCloudRun('markana', tarea, {}, ENV, f);
      expect(pedidos[0].url, tarea).toMatch(/\/jobs\/markana-rehacer:run$/);
    }
    expect(TRABAJO_DE_TAREA.tendencias).toBe('tendencias');
  });

  it('no deja lanzar tareas del programador ni pisar TAREA o MARCA', async () => {
    const { f } = fetchFalso();
    await expect(lanzarEnCloudRun('markana', 'publicar', {}, ENV, f)).rejects.toMatchObject({ codigo: 'TAREA_SIN_TRABAJO' });
    await expect(lanzarEnCloudRun('markana', 'rehacer', { MARCA: 'consultora' }, ENV, f)).rejects.toMatchObject({ codigo: 'VARIABLE_INVALIDA' });
    await expect(lanzarEnCloudRun('markana', 'rehacer', {}, {}, f)).rejects.toMatchObject({ codigo: 'LANZADOR_SIN_PROYECTO' });
  });

  it('un error de Cloud Run se informa', async () => {
    const { f } = fetchFalso(new Response('{}', { status: 403 }));
    await expect(lanzarEnCloudRun('markana', 'tendencias', { EJECUCION_ID: 'e' }, ENV, f)).rejects.toThrow(/403/);
  });
});
