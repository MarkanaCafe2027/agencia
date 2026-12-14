// Conexión a la base de la marca, siempre con el usuario worker_<marca>.
// En local: Postgres de Docker (DB_HOST). En la nube (Paso 13) se agrega el
// conector de Cloud SQL; hasta entonces, sin DB_HOST el worker no arranca.

import pg from 'pg';
import type { Marca } from './tipos.js';

export function crearPool(marca: Marca, env: NodeJS.ProcessEnv = process.env): pg.Pool {
  const usuario = env.DB_USER ?? `worker_${marca}`;
  if (usuario !== `worker_${marca}`) {
    throw new Error(`DB_USER=${usuario} no corresponde a la marca ${marca}: debe ser worker_${marca}.`);
  }
  const base = env.DB_NAME ?? marca;
  if (base !== marca) {
    throw new Error(`DB_NAME=${base} no corresponde a la marca ${marca}.`);
  }
  if (!env.DB_HOST) {
    throw new Error('Falta DB_HOST. En local es "db" (docker compose) o 127.0.0.1.');
  }
  if (!env.DB_PASS) throw new Error('Falta DB_PASS.');

  return new pg.Pool({
    host: env.DB_HOST,
    port: Number(env.DB_PORT ?? 5432),
    database: base,
    user: usuario,
    password: env.DB_PASS,
    max: 5,
  });
}
