// Paso 14.2 y D150: una marca apagada (la consultora) no corre tareas. Falla con MARCA_APAGADA
// antes de tocar nada, en su base y en la de Markana. Necesita: docker compose up -d db.

import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { ejecutarTarea, exigirMarcaEncendida } from '../../src/tareas.ts';
import { TAREAS } from '../../src/tipos.ts';
import { IAGrabada, clave, deps, poolAdmin, poolWorker } from '../ayuda.ts';

const conexion = { host: process.env.DB_HOST_PRUEBAS ?? '127.0.0.1', port: Number(process.env.DB_PORT_PRUEBAS ?? 5432) };
const consultora = new pg.Pool({ ...conexion, database: 'consultora', user: 'worker_consultora', password: clave('CLAVE_WORKER_CONSULTORA') });
const adminConsultora = new pg.Pool({ ...conexion, database: 'consultora', user: 'postgres', password: clave('POSTGRES_PASSWORD') });
const markana = poolWorker();
const adminMarkana = poolAdmin();

afterAll(async () => {
  await Promise.all([consultora.end(), adminConsultora.end(), markana.end(), adminMarkana.end()]);
});

const cuenta = async (p: pg.Pool) =>
  (await p.query(`select (select count(*) from ejecuciones)::int as e, (select count(*) from piezas)::int as p`)).rows[0];

describe('marca apagada (14.2, D150)', () => {
  it('la consultora apagada no corre ninguna tarea: MARCA_APAGADA y nada nuevo en ninguna base', async () => {
    const antesC = await cuenta(adminConsultora);
    const antesM = await cuenta(adminMarkana);
    const d = { ...deps(consultora, new IAGrabada({})), marca: 'consultora' as const };
    for (const tarea of TAREAS) {
      await expect(ejecutarTarea(tarea, d), tarea).rejects.toMatchObject({ codigo: 'MARCA_APAGADA' });
    }
    expect(await cuenta(adminConsultora)).toEqual(antesC);
    expect(await cuenta(adminMarkana)).toEqual(antesM);
  });

  it('Markana está encendida: pasa', async () => {
    await expect(exigirMarcaEncendida('plan_semanal', deps(markana, new IAGrabada({})))).resolves.toBeUndefined();
  });
});
