// Punto de entrada en la nube (Cloud Run Job): lee MARCA y TAREA, hace la tarea y termina.
// Las variables propias de la ejecución (BRIEF, FEEDBACK_ID, MODO...) llegan como variables de entorno.

import { dependenciasDesdeEntorno } from './arranque.js';
import { comprobarModoMedios } from './medios/index.js';
import { ejecutarTarea, leerTarea, variablesDelEntorno } from './tareas.js';

async function main() {
  comprobarModoMedios();
  const tarea = leerTarea(process.env.TAREA);
  const deps = dependenciasDesdeEntorno(variablesDelEntorno(process.env));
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
