// POST /api/{marca}/voces/{clave}/muestra (HU-31): la muestra de la voz, en caché o pedida al
// worker (202 mientras se genera). GET: en qué va. Con la marca apagada responde 423: la muestra
// la genera el worker y una marca apagada no corre tareas (D150).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { estadoMuestra, pedirMuestra } from "@/lib/voces";

type P = { marca: string; clave: string };

export const GET = rutaDeMarca<P>(async (_req, { marca, params }) =>
  Response.json(await estadoMuestra(db(marca), marca, params.clave), { headers: { "cache-control": "no-store" } }),
);

export const POST = rutaDeMarca<P>(async (_req, { marca, params }) => {
  const m = await pedirMuestra(db(marca), marca, params.clave);
  return Response.json(m, { status: m.estado === "ok" ? 200 : 202 });
});
