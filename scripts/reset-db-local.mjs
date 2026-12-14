// Borra y vuelve a crear las bases locales markana y consultora, y ejecuta
// los scripts de db/sql/ en orden numérico (Paso 3.1 del plan).
// Uso: npm run db:reset:local  (con `docker compose up -d db` corriendo).
//
// Corre psql dentro del contenedor db, así que no necesitas psql en tu computadora.
// Un script con sufijo de marca (003_marca_markana.sql) solo corre en esa base;
// uno sin sufijo (001_esquema.sql) corre en las dos.
// Los usuarios los crea db/init/000_bases_y_usuarios.sh y no se tocan.

import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BASES = ['markana', 'consultora'];
const CARPETA = join(import.meta.dirname, '..', 'db', 'sql');

function psql(base, sql, etiqueta) {
  const r = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'db', 'psql', '-U', 'postgres', '-d', base, '-q', '-v', 'ON_ERROR_STOP=1'],
    { input: sql, encoding: 'utf8' },
  );
  if (r.error || r.status !== 0) {
    console.error(`Falló ${etiqueta} en ${base}:`);
    console.error(r.error?.message ?? r.stderr);
    process.exit(1);
  }
}

const scripts = readdirSync(CARPETA).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();

for (const base of BASES) {
  const otras = BASES.filter((b) => b !== base);
  const propios = scripts.filter((f) => !otras.some((o) => f.endsWith(`_${o}.sql`)));

  psql('postgres', `drop database if exists ${base} with (force);\ncreate database ${base};\n`, 'el reinicio');
  for (const f of propios) {
    psql(base, readFileSync(join(CARPETA, f), 'utf8'), f);
  }
  console.log(`${base}: ${propios.join(', ')}`);
}
console.log('Listo: las dos bases están recreadas.');
