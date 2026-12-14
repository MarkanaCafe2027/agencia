// Antes de las pruebas de pantalla: base local recién creada y un worker de mentira que
// acepta POST /lanzar (para Generar plan ahora). Cada archivo de pruebas carga sus datos.

import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { join } from "node:path";

export const PUERTO_WORKER_FALSO = 3199;

export default async function preparar() {
  const raiz = join(import.meta.dirname, "..", "..", "..");
  const r = spawnSync("node", ["scripts/reset-db-local.mjs"], { cwd: raiz, encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);

  const worker = createServer((req, res) => {
    req.resume();
    req.on("end", () => res.writeHead(req.url === "/lanzar" ? 202 : 404).end("{}"));
  });
  await new Promise<void>((ok) => worker.listen(PUERTO_WORKER_FALSO, "127.0.0.1", ok));
  return () => new Promise<void>((ok) => worker.close(() => ok()));
}
