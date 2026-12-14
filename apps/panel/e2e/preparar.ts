// Antes de las pruebas de pantalla: base local recién creada y un worker de mentira que
// acepta POST /lanzar (para Generar plan ahora), y un Storage de mentira con una imagen
// (para Publicar, D2b). Cada archivo de pruebas carga sus datos.

import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

export const PUERTO_WORKER_FALSO = 3199;
export const PUERTO_STORAGE_FALSO = 3198;
/** Ruta de la imagen de prueba en el bucket markana-local. */
export const IMAGEN_PRUEBA = "piezas/prueba.png";

/** PNG de 90x160 en verde Markana con una franja menta claro, hecho a mano. */
function pngPrueba(): Buffer {
  const [ancho, alto] = [90, 160];
  const crc = (b: Buffer) => {
    let c = ~0;
    for (const x of b) {
      c ^= x;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const trozo = (tipo: string, datos: Buffer) => {
    const t = Buffer.concat([Buffer.from(tipo), datos]);
    const largo = Buffer.alloc(4);
    largo.writeUInt32BE(datos.length);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(t));
    return Buffer.concat([largo, t, c]);
  };
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(ancho, 0);
  cab.writeUInt32BE(alto, 4);
  cab.set([8, 2, 0, 0, 0], 8);
  const filas: number[] = [];
  for (let y = 0; y < alto; y++) {
    filas.push(0);
    for (let x = 0; x < ancho; x++) filas.push(...(y > 100 && y < 120 ? [0xdd, 0xf5, 0xec] : [0x34, 0xc2, 0x9a]));
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    trozo("IHDR", cab),
    trozo("IDAT", deflateSync(Buffer.from(filas))),
    trozo("IEND", Buffer.alloc(0)),
  ]);
}

export default async function preparar() {
  const raiz = join(import.meta.dirname, "..", "..", "..");
  const r = spawnSync("node", ["scripts/reset-db-local.mjs"], { cwd: raiz, encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);

  const worker = createServer((req, res) => {
    req.resume();
    req.on("end", () => res.writeHead(req.url === "/lanzar" ? 202 : 404).end("{}"));
  });
  await new Promise<void>((ok) => worker.listen(PUERTO_WORKER_FALSO, "127.0.0.1", ok));

  const png = pngPrueba();
  const storage = createServer((req, res) => {
    if (req.url === `/storage/v1/b/markana-local/o/${encodeURIComponent(IMAGEN_PRUEBA)}?alt=media`) {
      res.writeHead(200, { "content-type": "image/png", "content-length": png.length }).end(png);
    } else res.writeHead(404).end("{}");
  });
  await new Promise<void>((ok) => storage.listen(PUERTO_STORAGE_FALSO, "127.0.0.1", ok));

  return async () => {
    await new Promise<void>((ok) => worker.close(() => ok()));
    await new Promise<void>((ok) => storage.close(() => ok()));
  };
}
