// HU-26: POST /api/{marca}/avisos/{id}/leido
import { rutaDeMarca } from "@/lib/api";
import { marcarLeido } from "@/lib/avisos";
import { db } from "@/lib/db";

type P = { marca: string; id: string };

export const POST = rutaDeMarca<P>(async (_req, { marca, params }) => {
  await marcarLeido(db(marca), params.id);
  return Response.json({ ok: true });
});
