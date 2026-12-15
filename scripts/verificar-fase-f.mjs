// Comprueba el «Listo cuando» de la Fase F (Paso 9, D145) en la base local de Markana:
//   9.1 distritos y fechas de los próximos 30 días; 9.2 tendencias de 3 fuentes y un plan que cita
//   alguna real; 9.3 al menos 3 combinaciones y motivo en cada pieza; 9.4 alternativas en menos de
//   10 minutos; 9.5 una preferencia activa antes del plan. Lo que pide criterio se marca «a mano».
//
// Uso (con `docker compose up -d db` corriendo):
//   npm run verificar:fase-f            → revisa el último plan
//   npm run verificar:fase-f -- <id>    → revisa un plan concreto
//
// Corre psql dentro del contenedor db, como db:reset:local. Solo lee: no cambia nada.
// Termina con código 1 si algo no cumple, y dice qué.

import { spawnSync } from 'node:child_process';
import { CONSULTA_FASE_F, evaluarFaseF } from './lib/fase-f.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pedida = process.argv[2] ?? '';
if (pedida && !UUID.test(pedida)) {
  console.error(`«${pedida}» no es el id de una ejecución.`);
  process.exit(2);
}
// psql no tiene parámetros: el id ya se validó como UUID.
const sql = CONSULTA_FASE_F.replaceAll('$1', `'${pedida}'`);
const r = spawnSync('docker', ['compose', 'exec', '-T', 'db', 'psql', '-U', 'postgres', '-d', 'markana', '-At', '-v', 'ON_ERROR_STOP=1'], {
  input: sql,
  encoding: 'utf8',
});
if (r.error || r.status !== 0) {
  console.error('No pude leer la base local. ¿Está corriendo `docker compose up -d db` y aplicaste 015 con db:reset:local?');
  console.error(r.error?.message ?? r.stderr);
  process.exit(2);
}
const resultados = evaluarFaseF(JSON.parse(r.stdout.trim()));
for (const x of resultados) console.log(`${x.manual ? '•' : x.ok ? '✓' : '✗'} ${x.texto}`);
const fallas = resultados.filter((x) => !x.ok).length;
console.log(fallas ? `\nNo cumple: ${fallas} punto(s) por revisar.` : '\nCumple el «Listo cuando» de la Fase F (revisa también los puntos «a mano»).');
process.exit(fallas ? 1 : 0);
