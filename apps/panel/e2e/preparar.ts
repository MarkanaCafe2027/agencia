// Antes de las pruebas de pantalla: base local recién creada y piezas de ejemplo de Markana
// (3 borradores esta semana y 2 aprobadas en los próximos días).

import { spawnSync } from "node:child_process";
import { join } from "node:path";
import pg from "pg";

export default async function preparar() {
  const raiz = join(import.meta.dirname, "..", "..", "..");
  const r = spawnSync("node", ["scripts/reset-db-local.mjs"], { cwd: raiz, encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);

  const admin = new pg.Client({
    host: process.env.DB_HOST_PRUEBAS ?? "127.0.0.1",
    port: Number(process.env.DB_PORT_PRUEBAS ?? 5432),
    database: "markana",
    user: "postgres",
    password: process.env.POSTGRES_PASSWORD,
  });
  await admin.connect();
  try {
    const { rows } = await admin.query(
      `insert into cuentas_sociales (red, handle, publica_auto) values ('instagram', '@markanacafe', true) returning id`,
    );
    await admin.query(
      `insert into piezas (cuenta_social_id, formato, estado, programada_para)
       select $1, 'post', e, now() + d * interval '1 day'
         from (values ('borrador', 1), ('borrador', 2), ('borrador', 3), ('aprobada', 2), ('aprobada', 1)) v(e, d)`,
      [rows[0].id],
    );
  } finally {
    await admin.end();
  }
}
