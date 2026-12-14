// Ajustes queda fuera del grupo (activa): se abre aunque la marca esté apagada (HU-34).
// Por ahora: Agentes y modelos (HU-28). Marca, medios, voces, estilo y redes llegan en sus bloques.

import { notFound } from "next/navigation";
import { AgentesYModelos } from "@/components/ajustes/agentes";
import { listarAgentes } from "@/lib/agentes";
import { db } from "@/lib/db";
import { esMarca } from "@/lib/marcas";

export default async function Ajustes({ params }: PageProps<"/[marca]/ajustes">) {
  const { marca } = await params;
  if (!esMarca(marca)) notFound();
  const { agentes, modelos } = await listarAgentes(db(marca));

  return (
    <div data-testid="ajustes">
      <h1 className="text-3xl">Ajustes</h1>
      <p className="mt-1 text-sm text-gris">La ficha de la marca, los medios, las voces, el estilo y las redes se suman en los próximos bloques.</p>
      <div className="mt-6">
        <AgentesYModelos marca={marca} agentes={agentes} modelos={modelos} />
      </div>
    </div>
  );
}
