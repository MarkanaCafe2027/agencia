// HU-33: GET /api/{marca}/registro.csv con los mismos filtros que la lista. Una fila por paso.
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { fechaLima } from "@/lib/hora";
import { leerFiltrosRegistro, registroCsv } from "@/lib/registro";

export const GET = rutaDeMarca(async (req, { marca }) => {
  const filtros = leerFiltrosRegistro(new URL(req.url).searchParams);
  const csv = await registroCsv(db(marca), filtros);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="registro-${marca}-${fechaLima(new Date())}.csv"`,
      "cache-control": "no-store",
    },
  });
});
