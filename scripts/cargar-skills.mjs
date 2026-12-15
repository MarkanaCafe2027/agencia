// Carga skills/<clave>/SKILL.md en skill_versiones como versión nueva,
// solo si el contenido cambió respecto de la última versión de ese agente.
// Uso: npm run skills:cargar            (las dos bases)
//      npm run skills:cargar -- markana (una sola base)
// Corre psql dentro del contenedor db (docker compose up -d db).
//      node scripts/cargar-skills.mjs --sql  (solo imprime el SQL: lo usa infra/08_db_scripts.sh
//                                             para cargar los skills en Cloud SQL, D157)

import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const TODAS = ['markana', 'consultora'];
const soloSql = process.argv.includes('--sql');
const pedidas = process.argv.slice(2).filter((a) => a !== '--sql');
const bases = pedidas.length ? pedidas : TODAS;
for (const b of bases) {
  if (!TODAS.includes(b)) {
    console.error(`Base desconocida: ${b}. Usa markana o consultora.`);
    process.exit(1);
  }
}

const CARPETA = join(import.meta.dirname, '..', 'skills');
const skills = readdirSync(CARPETA, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(CARPETA, d.name, 'SKILL.md')))
  .map((d) => {
    // Siempre LF, para que un checkout en Windows (CRLF) no cree versiones nuevas.
    const contenido = readFileSync(join(CARPETA, d.name, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
    const nombre = contenido.match(/^---\nname:\s*(\S+)/)?.[1];
    if (nombre !== d.name) {
      console.error(`skills/${d.name}/SKILL.md dice name: ${nombre}; debe ser ${d.name}.`);
      process.exit(1);
    }
    return { clave: d.name, contenido };
  });

// Texto entre comillas de dólar con una etiqueta que no aparece en el texto.
function literal(texto) {
  let etiqueta;
  do etiqueta = `s${randomBytes(4).toString('hex')}`;
  while (texto.includes(`$${etiqueta}$`));
  return `$${etiqueta}$${texto}$${etiqueta}$`;
}

function sqlDe({ clave, contenido }) {
  const c = literal(contenido);
  const k = literal(clave);
  return `
do $$ begin
  if not exists (select 1 from agentes where clave = ${k}) then
    raise exception 'No existe el agente %', ${k};
  end if;
end $$;
with ult as (
  select s.version, s.contenido from skill_versiones s join agentes a on a.id = s.agente_id
  where a.clave = ${k} order by s.version desc limit 1)
insert into skill_versiones (agente_id, version, contenido)
select a.id, coalesce((select version from ult), 0) + 1, ${c}
from agentes a
where a.clave = ${k} and coalesce((select contenido from ult), '') <> ${c}
returning ${k} || ' v' || version;`;
}

// Sin begin/commit: quien lo reciba lo corre en una transacción (psql -1 en 08_db_scripts.sh).
// Cada versión nueva sale como una línea «<clave> v<n>».
if (soloSql) {
  process.stdout.write(`${skills.map(sqlDe).join('\n')}\n`);
  process.exit(0);
}

for (const base of bases) {
  const sql = `begin;\n${skills.map(sqlDe).join('\n')}\ncommit;\n`;
  const r = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'db', 'psql', '-U', 'postgres', '-d', base, '-q', '-At', '-v', 'ON_ERROR_STOP=1'],
    { input: sql, encoding: 'utf8' },
  );
  if (r.error || r.status !== 0) {
    console.error(`Falló la carga en ${base}:`);
    console.error(r.error?.message ?? r.stderr);
    process.exit(1);
  }
  const nuevas = r.stdout.split('\n').filter((l) => / v\d+$/.test(l));
  const n = nuevas.length;
  console.log(
    `${base}: ${n} ${n === 1 ? 'versión nueva' : 'versiones nuevas'}, ${skills.length - n} sin cambios` +
      (nuevas.length ? ` (${nuevas.join(', ')})` : ''),
  );
}
