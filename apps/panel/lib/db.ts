// HU-02: un pool por marca, con el usuario panel_{marca}. Todas las consultas se hacen en
// el servidor; el navegador nunca recibe una contraseña.
// En local: Postgres de Docker (DB_HOST=db). En la nube, el socket de Cloud SQL que monta Cloud Run:
// DB_HOST=/cloudsql/PROYECTO:REGION:agencia-db (D148).

import pg from "pg";
import { ErrorApi } from "./errores";
import { esMarca, type Marca } from "./marcas";

const globales = globalThis as unknown as { poolsPanel?: Map<Marca, pg.Pool> };
const pools = (globales.poolsPanel ??= new Map<Marca, pg.Pool>());

/** Datos de conexión de panel_{marca}. También los usa el canal en vivo (lib/en-vivo.ts). */
export function configuracionDb(marca: Marca): pg.ClientConfig {
  const clave = process.env[`DB_PASS_PANEL_${marca.toUpperCase()}`];
  if (!process.env.DB_HOST) throw new Error("Falta DB_HOST.");
  if (!clave) throw new Error(`Falta DB_PASS_PANEL_${marca.toUpperCase()}.`);
  return {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    database: marca,
    user: `panel_${marca}`,
    password: clave,
  };
}

function crearPool(marca: Marca): pg.Pool {
  return new pg.Pool({ ...configuracionDb(marca), max: 5 });
}

/** Conexión de la marca. Lanza 404 MARCA_DESCONOCIDA si la marca no existe. */
export function db(marca: string): pg.Pool {
  if (!esMarca(marca)) throw new ErrorApi(404, "MARCA_DESCONOCIDA", `No existe la marca "${marca}".`);
  let pool = pools.get(marca);
  if (!pool) {
    pool = crearPool(marca);
    pools.set(marca, pool);
  }
  return pool;
}

/** Solo para pruebas: cierra las conexiones. */
export async function cerrarPools() {
  await Promise.all([...pools.values()].map((p) => p.end()));
  pools.clear();
}
