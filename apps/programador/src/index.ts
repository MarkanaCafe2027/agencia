// Programador local (Paso 2.3): un proceso con node-cron que copia los horarios de Cloud Scheduler
// y llama al worker de cada marca. Solo para local; se niega a correr en Cloud Run.

import cron from 'node-cron';
import { HORARIOS, ZONA, workers } from './horarios.js';
import { crearLanzador } from './lanzador.js';

if (process.env.K_SERVICE || process.env.CLOUD_RUN_JOB) {
  console.error('El programador es solo para local: en la nube los horarios son de Cloud Scheduler.');
  process.exit(1);
}

const destinos = workers(process.env);
if (!destinos.length) {
  console.error('Falta WORKER_URL_MARKANA (o la de otra marca): no hay a quién llamar.');
  process.exit(1);
}

const log = { info: (m: string) => console.log(m), error: (m: string) => console.error(m) };
const lanzar = crearLanzador(fetch, log);

for (const h of HORARIOS) {
  cron.schedule(
    h.cron,
    async () => {
      for (const d of destinos) await lanzar(d.marca, d.url, h.tarea);
    },
    { timezone: ZONA, name: h.tarea },
  );
  console.log(`${h.tarea}: ${h.descripcion} (${h.cron}, ${ZONA}) → ${destinos.map((d) => d.marca).join(', ')}`);
}

process.on('SIGTERM', () => process.exit(0));
