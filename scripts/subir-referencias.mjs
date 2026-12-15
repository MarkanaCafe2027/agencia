// Sube el paquete de marca al bucket local y registra las referencias (E1, D93).
// Uso: npm run referencias:subir  (con `docker compose up -d gcs db` corriendo).
//
// 1. Crea el bucket si falta (BUCKET o markana-local).
// 2. Sube cada archivo de markana_marca/{logos,referencias,patrones} con la ruta marca/<carpeta>/<archivo>.
//    Si ya estaba, lo reemplaza: así un logo corregido llega al bucket.
// 3. Ejecuta markana_marca/referencias_marca.sql en la base markana, solo si la tabla
//    referencias_marca ya existe (la crea 005_medios.sql en E2) y si aún no tiene filas del libro.
//
// Solo es para el emulador local; en la nube los archivos se suben en el Paso 11.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { archivosDeMarca, faltantes, leerSql } from './lib/referencias.mjs';

const RAIZ_MARCA = join(import.meta.dirname, '..', 'markana_marca');
const host = process.env.STORAGE_EMULATOR_HOST ?? 'http://localhost:4443';
const bucket = process.env.BUCKET ?? 'markana-local';
const base = 'markana';

function fallar(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

const sql = leerSql(RAIZ_MARCA);
const archivos = archivosDeMarca(RAIZ_MARCA);
if (archivos.length === 0) fallar('No encontré archivos en markana_marca/logos, referencias ni patrones.');
const sinArchivo = faltantes(sql, archivos);
if (sinArchivo.length) fallar(`referencias_marca.sql nombra archivos que no están en markana_marca/:\n  ${sinArchivo.join('\n  ')}`);

// 1. Bucket.
const creado = await fetch(`${host}/storage/v1/b`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: bucket }),
}).catch((e) => fallar(`No pude conectar con el emulador en ${host}: ${e.message}\n¿Está corriendo? Prueba con: docker compose up -d gcs`));
if (!creado.ok && creado.status !== 409) fallar(`El emulador respondió ${creado.status} al crear el bucket: ${await creado.text()}`);

// 2. Archivos.
for (const a of archivos) {
  const r = await fetch(
    `${host}/upload/storage/v1/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(a.ruta)}`,
    { method: 'POST', headers: { 'Content-Type': a.tipo }, body: readFileSync(a.local) },
  );
  if (!r.ok) fallar(`No pude subir ${a.ruta}: ${r.status} ${await r.text()}`);
}
console.log(`Subí ${archivos.length} archivos a ${bucket} (marca/logos, marca/referencias, marca/patrones).`);

// 3. Referencias en la base.
function psql(consulta) {
  const r = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'db', 'psql', '-U', 'postgres', '-d', base, '-q', '-tA', '-v', 'ON_ERROR_STOP=1'],
    { input: consulta, encoding: 'utf8' },
  );
  if (r.error || r.status !== 0) fallar(`Falló psql en ${base}: ${r.error?.message ?? r.stderr}`);
  return r.stdout.trim();
}

if (psql("select to_regclass('referencias_marca') is not null;") !== 't') {
  console.log('La tabla referencias_marca todavía no existe (llega con 005_medios.sql en E2).');
  console.log('Vuelve a correr npm run referencias:subir después de E2 para registrar las referencias.');
} else if (Number(psql("select count(*) from referencias_marca where origen = 'libro_marca';")) > 0) {
  console.log('Las referencias del libro de marca ya estaban registradas: no las repito.');
} else {
  psql(sql);
  console.log('Registré las referencias de referencias_marca.sql en la base markana.');
}
