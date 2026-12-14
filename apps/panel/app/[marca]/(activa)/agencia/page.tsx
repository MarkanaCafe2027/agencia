// HU-32 · Paso 6: Agencia de Marketing en 3D, en vivo.

import { notFound } from "next/navigation";
import { VistaAgencia } from "@/components/agencia/vista-agencia";
import { fotoAgencia } from "@/lib/agencia";
import { db } from "@/lib/db";
import { esMarca } from "@/lib/marcas";

export default async function Agencia({ params }: PageProps<"/[marca]/agencia">) {
  const { marca } = await params;
  if (!esMarca(marca)) notFound();
  const foto = await fotoAgencia(db(marca));
  return (
    <div>
      <h1 className="text-3xl">Agencia de Marketing</h1>
      <p className="mt-1 mb-4 text-sm text-gris">Los 10 agentes trabajando en vivo. Gira la sala con el dedo o el ratón.</p>
      <VistaAgencia marca={marca} inicial={foto} />
    </div>
  );
}
