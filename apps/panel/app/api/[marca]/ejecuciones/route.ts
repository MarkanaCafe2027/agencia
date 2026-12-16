// HU-05: POST /api/{marca}/ejecuciones con { "tipo": "plan_semanal", "redes"?: [...], "comentario"?: "..." } → 202 { ejecucion_id }.
// D167: "comentario" es lo que el dueño espera del plan (hasta 1000 caracteres); llega al Director.
// E3c (D139): sin "redes", el plan usa las sugeridas. F4 (HU-18, D145): { "tipo": "tendencias" } es Actualizar ahora.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { ErrorApi, leerJson } from "@/lib/errores";
import { generarPlan } from "@/lib/ejecuciones";
import { actualizarTendencias } from "@/lib/tendencias";

export const POST = rutaDeMarca(async (req, { marca }) => {
  const { tipo, redes, comentario } = await leerJson(req);
  if (tipo === "tendencias") return Response.json({ ejecucion_id: await actualizarTendencias(db(marca), marca) }, { status: 202 });
  if (tipo !== "plan_semanal") throw new ErrorApi(400, "TIPO_INVALIDO", 'Solo se puede lanzar "plan_semanal" o "tendencias".');
  return Response.json({ ejecucion_id: await generarPlan(db(marca), marca, undefined, redes, comentario) }, { status: 202 });
});
