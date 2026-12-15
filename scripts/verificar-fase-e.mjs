// Comprueba el «Listo cuando» de la Fase E (D140) en la base local, después de un plan:
//   en local, un plan crea piezas con imagen, video, voces y música simulados,
//   y un reel de 10 a 15 s se arma en menos de 5 minutos.
//
// Uso (con `docker compose up -d db` corriendo):
//   docker compose exec worker-markana node dist/lanzar.js plan_semanal
//   npm run verificar:fase-e                 → revisa el último plan de Markana
//   npm run verificar:fase-e -- <id>         → revisa una ejecución concreta
//
// Corre psql dentro del contenedor db, como db:reset:local. Solo lee: no cambia nada.
// Termina con código 1 si algo no cumple, y dice qué.

import { spawnSync } from 'node:child_process';

const BASE = 'markana';
const MINUTOS_MAX = 5;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const pedida = process.argv[2];
if (pedida && !UUID.test(pedida)) {
  console.error(`«${pedida}» no es el id de una ejecución.`);
  process.exit(2);
}
const filtro = pedida ? `e.id = '${pedida}'` : `e.tipo = 'plan_semanal'`;

const sql = `
with e as (
  select e.* from ejecuciones e where ${filtro} order by e.iniciada_en desc limit 1
),
p as (
  select p.id, p.formato, p.idea, p.archivo, p.alerta, p.combinacion, p.modo_fuente
    from piezas p join e on p.ejecucion_id = e.id
),
m as (
  select g.pieza_id, g.tipo, g.estado, pr.clave, g.creado_en
    from medios_generados g join p on p.id = g.pieza_id join proveedores_medios pr on pr.id = g.proveedor_id
),
mo as (
  select distinct on (x.pieza_id) x.pieza_id, x.estado, x.duracion_s::float8 as duracion_s, x.lufs::float8 as lufs,
         x.subtitulos, x.error, x.alerta,
         extract(epoch from x.terminado_en - (select min(m.creado_en) from m where m.pieza_id = x.pieza_id))::float8 as segundos
    from montajes x join p on p.id = x.pieza_id
   order by x.pieza_id, x.creado_en desc
)
select json_build_object(
  'ejecucion', (select json_build_object('id', id, 'tipo', tipo, 'estado', estado, 'redes', redes,
                 'minutos', round((extract(epoch from coalesce(terminada_en, now()) - iniciada_en) / 60)::numeric, 1)) from e),
  'piezas', coalesce((select json_agg(json_build_object(
                 'id', p.id, 'formato', p.formato, 'idea', p.idea, 'archivo', p.archivo, 'alerta', p.alerta,
                 'combinacion', p.combinacion, 'modo_fuente', p.modo_fuente,
                 'medios', (select coalesce(json_agg(json_build_object('tipo', m.tipo, 'estado', m.estado, 'clave', m.clave)), '[]'::json) from m where m.pieza_id = p.id),
                 'montaje', (select row_to_json(mo) from mo where mo.pieza_id = p.id))) from p), '[]'::json)
)::text;`;

const r = spawnSync('docker', ['compose', 'exec', '-T', 'db', 'psql', '-U', 'postgres', '-d', BASE, '-At', '-v', 'ON_ERROR_STOP=1'], {
  input: sql,
  encoding: 'utf8',
});
if (r.error || r.status !== 0) {
  console.error('No pude leer la base local. ¿Está corriendo `docker compose up -d db`?');
  console.error(r.error?.message ?? r.stderr);
  process.exit(2);
}
const datos = JSON.parse(r.stdout.trim());

const resultados = [];
const revisar = (ok, texto) => resultados.push({ ok, texto });

const e = datos.ejecucion;
if (!e) {
  console.log(pedida ? `No existe la ejecución ${pedida}.` : 'No hay ningún plan semanal todavía. Lanza uno y vuelve a correr esto.');
  process.exit(1);
}
console.log(`Ejecución ${e.id} (${e.tipo}): ${e.estado}, ${e.minutos} min${e.redes ? `, redes: ${e.redes.join(', ')}` : ''}.\n`);
revisar(e.estado === 'ok', `El plan terminó bien (estado: ${e.estado}).`);

const piezas = datos.piezas;
revisar(piezas.length > 0, `El plan creó piezas: ${piezas.length}.`);

// Solo texto no lleva medio y una foto tal cual usa la foto subida (HU-07, HU-21).
const llevaMedio = piezas.filter((p) => p.combinacion !== 'solo_texto' && p.modo_fuente !== 'foto_tal_cual');
const conArchivo = llevaMedio.filter((p) => p.archivo);
const sinArchivo = llevaMedio.filter((p) => !p.archivo);
revisar(
  sinArchivo.length === 0,
  sinArchivo.length
    ? `Piezas sin imagen ni video: ${sinArchivo.map((p) => `«${p.idea ?? p.id}»${p.alerta ? ` (${p.alerta})` : ''}`).join('; ')}.`
    : `Todas las piezas que llevan medio tienen imagen o video (${conArchivo.length} de ${piezas.length}).`,
);

const medios = piezas.flatMap((p) => p.medios);
const hay = (tipo) => medios.some((m) => m.tipo === tipo && m.estado === 'ok');
revisar(hay('imagen'), 'Hay al menos una imagen generada.');
revisar(hay('video'), 'Hay al menos un video generado (clip).');
revisar(hay('voz'), 'Hay voces generadas.');
revisar(hay('musica'), 'Hay música generada.');
const fallidos = medios.filter((m) => m.estado === 'error');
if (fallidos.length) revisar(false, `Medios que fallaron: ${fallidos.length} (${[...new Set(fallidos.map((m) => m.clave))].join(', ')}).`);

const reels = piezas.filter((p) => p.montaje);
revisar(reels.length > 0, `Hay al menos un reel montado: ${reels.length}.`);
for (const p of reels) {
  const m = p.montaje;
  const nombre = `«${p.idea ?? p.id}»`;
  if (m.estado !== 'ok') {
    revisar(false, `${nombre}: el montaje quedó en ${m.estado}${m.error ? ` (${m.error})` : ''}.`);
    continue;
  }
  revisar(m.duracion_s >= 10 && m.duracion_s <= 15, `${nombre}: dura ${m.duracion_s} s (de 10 a 15).`);
  revisar(m.lufs !== null && Math.abs(m.lufs + 14) <= 1, `${nombre}: volumen ${m.lufs} LUFS (−14 ±1).`);
  revisar(!!m.subtitulos, `${nombre}: ${m.subtitulos ? 'tiene' : 'no tiene'} subtítulos.`);
  if (m.segundos === null) revisar(false, `${nombre}: no se puede medir el tiempo (¿corriste npm run db:reset:local con 010?).`);
  else revisar(m.segundos < MINUTOS_MAX * 60, `${nombre}: se armó en ${(m.segundos / 60).toFixed(1)} min (menos de ${MINUTOS_MAX}).`);
  if (m.alerta) console.log(`  Aviso de ${nombre}: ${m.alerta}`);
}

const proveedores = [...new Set(medios.map((m) => m.clave))].sort();
console.log(`Proveedores usados: ${proveedores.join(', ') || 'ninguno'}.\n`);

for (const x of resultados) console.log(`${x.ok ? '✓' : '✗'} ${x.texto}`);
const fallas = resultados.filter((x) => !x.ok).length;
console.log(fallas ? `\nNo cumple: ${fallas} punto(s) por revisar.` : '\nCumple el «Listo cuando» de la Fase E.');
process.exit(fallas ? 1 : 0);
