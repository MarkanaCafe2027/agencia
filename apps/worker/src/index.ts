// Punto de entrada en la nube (Cloud Run Job): lee MARCA y TAREA, hace la tarea y termina.
// Las variables propias de la ejecución (BRIEF, FEEDBACK_ID, MODO...) llegan como variables de entorno.

import { dependenciasDesdeEntorno } from './arranque.js';
import { comprobarModoMedios } from './medios/index.js';
import { ejecutarTarea, leerTarea } from './tareas.js';

const VARIABLES = ['BRIEF', 'FEEDBACK_ID', 'FEEDBACK', 'MODO'];

async function main() {
  comprobarModoMedios();
  const tarea = leerTarea(process.env.TAREA);
  const variables = Object.fromEntries(
    VARIABLES.filter((v) => process.env[v] !== undefined).map((v) => [v, process.env[v]!]),
  );
  const deps = dependenciasDesdeEntorno(variables);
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
