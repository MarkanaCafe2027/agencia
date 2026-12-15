// HU-18 (F4, D145): Semana › Tendencias. Lo que está de moda en el Perú para la semana del plan,
// para apagar lo que no va con la marca antes del lunes.

import Link from "next/link";
import { notFound } from "next/navigation";
import { Tendencias } from "@/components/semana/tendencias";
import { db } from "@/lib/db";
import { esFecha, etiquetaDia, sumarDias } from "@/lib/hora";
import { esMarca } from "@/lib/marcas";
import { listarTendencias } from "@/lib/tendencias";

export const dynamic = "force-dynamic";

export default async function PaginaTendencias({ params, searchParams }: PageProps<"/[marca]/semana/tendencias">) {
  const { marca } = await params;
  if (!esMarca(marca)) notFound();
  const { semana } = await searchParams;
  const datos = await listarTendencias(db(marca), typeof semana === "string" && esFecha(semana) ? semana : null);
  return (
    <div data-testid="tendencias">
      <p className="text-sm">
        <Link href={`/${marca}/semana`} className="underline">
          ← Semana
        </Link>
      </p>
      <h1 className="mt-2 text-3xl">Tendencias</h1>
      <p className="text-sm text-gris" data-testid="semana-tendencias">
        Para la semana del {etiquetaDia(datos.semana)} al {etiquetaDia(sumarDias(datos.semana, 6))}. Solo las que tienen Usar encendido llegan al plan.
      </p>
      <Tendencias marca={marca} datos={datos} />
    </div>
  );
}
