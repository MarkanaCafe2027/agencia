// HU-13: alternativas de una pieza lado a lado con la original, y el historial de la cadena.
import Link from "next/link";
import { notFound } from "next/navigation";
import { CompararAlternativas } from "@/components/pieza/comparar-alternativas";
import { HistorialVersiones } from "@/components/pieza/historial-versiones";
import { versiones } from "@/lib/alternativas";
import { db } from "@/lib/db";
import { ErrorApi } from "@/lib/errores";
import { esMarca } from "@/lib/marcas";

export default async function Alternativas({ params }: PageProps<"/[marca]/pieza/[id]/alternativas">) {
  const { marca, id } = await params;
  if (!esMarca(marca)) notFound();
  const datos = await versiones(db(marca), id).catch((e) => {
    if (e instanceof ErrorApi && e.estado === 404) notFound();
    throw e;
  });
  return (
    <div className="mx-auto max-w-6xl">
      <Link href={`/${marca}/semana`} className="mb-4 inline-block text-sm underline">
        ← Volver a Semana
      </Link>
      <h1 className="mb-4 text-2xl">Alternativas</h1>
      {datos.pendiente ? (
        <CompararAlternativas marca={marca} datos={datos} />
      ) : (
        <p className="rounded-xl bg-menta-claro p-3 text-sm" data-testid="sin-pendientes">
          No hay alternativas por elegir.{" "}
          {datos.vigente_id && (
            <Link href={`/${marca}/pieza/${datos.vigente_id}`} className="font-semibold underline">
              Ver la versión vigente
            </Link>
          )}
        </p>
      )}
      <HistorialVersiones marca={marca} datos={datos} />
    </div>
  );
}
