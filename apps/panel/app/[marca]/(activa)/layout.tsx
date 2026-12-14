import Link from "next/link";
import { notFound } from "next/navigation";
import { resumenMarca } from "@/lib/marca-datos";
import { esMarca } from "@/lib/marcas";

// Pantallas que solo funcionan con la marca encendida. Ajustes queda fuera de este grupo.
export default async function LayoutActiva({ children, params }: LayoutProps<"/[marca]">) {
  const { marca } = await params;
  if (!esMarca(marca)) notFound();
  const datos = await resumenMarca(marca);

  if (!datos.activa) {
    return (
      <section className="rounded-2xl bg-menta-claro p-8" data-testid="marca-apagada">
        <h1 className="text-2xl">Esta marca está apagada</h1>
        <p className="mt-2 max-w-prose">
          {datos.nombre} no tiene agentes trabajando ni nada que revisar. Puedes encenderla desde Ajustes cuando quieras.
        </p>
        <Link
          href={`/${marca}/ajustes`}
          className="mt-4 inline-block rounded-full bg-negro px-5 py-2 font-semibold text-white"
        >
          Ir a Ajustes
        </Link>
      </section>
    );
  }
  return children;
}
