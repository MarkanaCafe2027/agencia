// HU-05: POST /api/{marca}/ejecuciones con { "tipo": "plan_semanal" } → 202 { ejecucion_id }.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { ErrorApi, leerJson } from "@/lib/errores";
import { generarPlan } from "@/lib/ejecuciones";

export const POST = rutaDeMarca(async (req, { marca }) => {
  const { tipo } = await leerJson(req);
  if (tipo !== "plan_semanal") throw new ErrorApi(400, "TIPO_INVALIDO", 'Por ahora solo se puede lanzar "plan_semanal".');
  return Response.json({ ejecucion_id: await generarPlan(db(marca), marca) }, { status: 202 });
});
