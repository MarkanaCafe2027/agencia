// Atajo para correr una tarea a mano en local:
//   docker compose exec worker-markana node dist/lanzar.js plan_semanal
// La marca sale de la variable MARCA del contenedor.

import { dependenciasDesdeEntorno } from './arranque.js';
import { ejecutarTarea, leerTarea } from './tareas.js';

async function main() {
  const tarea = leerTarea(process.argv[2]);
  const deps = dependenciasDesdeEntorno();
  try {
    process.exitCode = (await ejecutarTarea(tarea, deps)) ? 0 : 1;
  } finally {
    await deps.db.end();
  }
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exitCode = 1;
});
