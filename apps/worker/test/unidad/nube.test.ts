// H3a (D148): lo que el worker necesita para correr como Cloud Run Job.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { almacenDesdeEntorno } from '../../src/almacen.js';
import { crearPool } from '../../src/db.js';
import { variablesDelEntorno } from '../../src/tareas.js';
import { VARIABLES_TAREA } from '../../src/tipos.js';

const SRC = join(import.meta.dirname, '..', '..', 'src');

function archivosTs(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? archivosTs(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : [],
  );
}

describe('variables de la ejecución en la nube', () => {
  it('toda variable que leen las tareas llega desde el entorno del trabajo', () => {
    const leidas = new Set<string>();
    for (const f of archivosTs(SRC)) {
      for (const m of readFileSync(f, 'utf8').matchAll(/variables\.([A-Z_]+)/g)) leidas.add(m[1]);
    }
    expect(leidas.size).toBeGreaterThan(5);
    for (const v of leidas) expect(VARIABLES_TAREA, v).toContain(v);
  });

  it('pasa solo las variables conocidas y presentes', () => {
    expect(variablesDelEntorno({ EJECUCION_ID: 'e1', PIEZA_ID: 'p1', PARTE: 'voz', DB_PASS: 'secreto', OTRA: 'x' })).toEqual({
      EJECUCION_ID: 'e1',
      PIEZA_ID: 'p1',
      PARTE: 'voz',
    });
  });
});

describe('Cloud Storage en la nube', () => {
  it('sube y lee con la API JSON y el token de la cuenta de servicio', async () => {
    const pedidos: { url: string; metodo: string; auth: string | null }[] = [];
    let tokens = 0;
    const fetchFalso = (async (entrada: string | URL | Request, init?: RequestInit) => {
      const url = String(entrada);
      const h = new Headers(init?.headers);
      if (url.startsWith('http://metadata.google.internal/')) {
        tokens++;
        expect(h.get('metadata-flavor')).toBe('Google');
        return Response.json({ access_token: 'tok-worker', expires_in: 3600 });
      }
      pedidos.push({ url, metodo: init?.method ?? 'GET', auth: h.get('authorization') });
      return new Response('bytes');
    }) as typeof fetch;

    const a = almacenDesdeEntorno('markana', { ALMACENAMIENTO: 'gcs', BUCKET: 'proyecto-markana' }, fetchFalso);
    expect(a.bucket).toBe('proyecto-markana');
    await a.subir('medios/a.jpg', Buffer.from('x'), 'image/jpeg');
    expect((await a.leer('marca/referencias/vaso.png')).toString()).toBe('bytes');
    expect(pedidos).toEqual([
      {
        url: 'https://storage.googleapis.com/upload/storage/v1/b/proyecto-markana/o?uploadType=media&name=medios%2Fa.jpg',
        metodo: 'POST',
        auth: 'Bearer tok-worker',
      },
      {
        url: 'https://storage.googleapis.com/storage/v1/b/proyecto-markana/o/marca%2Freferencias%2Fvaso.png?alt=media',
        metodo: 'GET',
        auth: 'Bearer tok-worker',
      },
    ]);
    expect(tokens).toBe(1);
  });

  it('nunca usa el bucket de otra marca', () => {
    expect(() => almacenDesdeEntorno('markana', { ALMACENAMIENTO: 'gcs', BUCKET: 'proyecto-consultora' })).toThrow(/bucket de markana/);
    expect(() => almacenDesdeEntorno('markana', { ALMACENAMIENTO: 'gcs' })).toThrow(/bucket de markana/);
  });

  it('sin emulador ni gcs, avisa al usarlo', async () => {
    await expect(almacenDesdeEntorno('markana', {}).leer('a.jpg')).rejects.toThrow(/ALMACENAMIENTO=gcs/);
  });
});

describe('Cloud SQL en la nube', () => {
  it('acepta el socket que monta Cloud Run como DB_HOST', async () => {
    const pool = crearPool('markana', { DB_HOST: '/cloudsql/proyecto:southamerica-west1:agencia-db', DB_PASS: 'x' });
    expect(pool.options.host).toBe('/cloudsql/proyecto:southamerica-west1:agencia-db');
    await pool.end();
  });
});
