// GET /api/{marca}/reportes/ultimo (HU-27): el último reporte del Analista; 404 si todavía no hay.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { ErrorApi } from "@/lib/errores";
import { ultimoReporte } from "@/lib/resultados";

export const dynamic = "force-dynamic";

export const GET = rutaDeMarca(async (_req, { marca }) => {
  const r = await ultimoReporte(db(marca));
  if (!r) throw new ErrorApi(404, "SIN_REPORTE", "Todavía no hay reporte del Analista: llega el lunes con el plan.");
  return Response.json(r);
});
