// Crea el bucket local en fake-gcs-server (Paso 2.5 del plan).
// Uso: npm run local:bucket  (con `docker compose up -d gcs` corriendo).
// Si el bucket ya existe, no hace nada.

const host = process.env.STORAGE_EMULATOR_HOST ?? 'http://localhost:4443';
const bucket = process.env.BUCKET ?? 'markana-local';

const respuesta = await fetch(`${host}/storage/v1/b`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: bucket }),
}).catch((error) => {
  console.error(`No pude conectar con el emulador en ${host}: ${error.message}`);
  console.error('¿Está corriendo? Prueba con: docker compose up -d gcs');
  process.exit(1);
});

if (respuesta.ok) {
  console.log(`Bucket ${bucket} creado en ${host}.`);
} else if (respuesta.status === 409) {
  console.log(`El bucket ${bucket} ya existía en ${host}.`);
} else {
  console.error(`El emulador respondió ${respuesta.status}: ${await respuesta.text()}`);
  process.exit(1);
}
