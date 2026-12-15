// Un Storage de mentira en memoria con las tres llamadas del emulador que usa el panel:
// subir (POST /upload/...), leer (GET ...?alt=media) y borrar (DELETE). Lo usan las pruebas de
// base (E2d) y las de pantalla (e2e/preparar.ts).

import { createServer, type Server } from "node:http";

export interface AlmacenFalso {
  url: string;
  archivos: Map<string, { bytes: Buffer; tipo: string }>;
  cerrar(): Promise<void>;
}

/** Clave del mapa: «bucket/ruta». */
export async function servidorAlmacen(puerto = 0, inicial: Record<string, { bytes: Buffer; tipo: string }> = {}): Promise<AlmacenFalso> {
  const archivos = new Map(Object.entries(inicial));
  const servidor: Server = createServer((req, res) => {
    const u = new URL(req.url ?? "/", "http://x");
    const trozos: Buffer[] = [];
    req.on("data", (t: Buffer) => trozos.push(t));
    req.on("end", () => {
      const subir = /^\/upload\/storage\/v1\/b\/([^/]+)\/o$/.exec(u.pathname);
      if (req.method === "POST" && subir) {
        const clave = `${decodeURIComponent(subir[1])}/${u.searchParams.get("name")}`;
        archivos.set(clave, { bytes: Buffer.concat(trozos), tipo: String(req.headers["content-type"] ?? "") });
        return res.writeHead(200, { "content-type": "application/json" }).end("{}");
      }
      const objeto = /^\/storage\/v1\/b\/([^/]+)\/o\/(.+)$/.exec(u.pathname);
      if (objeto) {
        const clave = `${decodeURIComponent(objeto[1])}/${decodeURIComponent(objeto[2])}`;
        const a = archivos.get(clave);
        if (req.method === "DELETE") {
          archivos.delete(clave);
          return res.writeHead(a ? 204 : 404).end();
        }
        if (req.method === "GET" && u.searchParams.get("alt") === "media" && a) {
          return res.writeHead(200, { "content-type": a.tipo, "content-length": a.bytes.length }).end(a.bytes);
        }
      }
      res.writeHead(404, { "content-type": "application/json" }).end("{}");
    });
  });
  await new Promise<void>((ok) => servidor.listen(puerto, "127.0.0.1", ok));
  const direccion = servidor.address();
  const real = typeof direccion === "object" && direccion ? direccion.port : puerto;
  return {
    url: `http://127.0.0.1:${real}`,
    archivos,
    cerrar: () => new Promise<void>((ok) => servidor.close(() => ok())),
  };
}
