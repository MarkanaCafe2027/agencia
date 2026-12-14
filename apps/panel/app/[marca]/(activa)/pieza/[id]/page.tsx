// Detalle de una pieza a pantalla completa (se llega desde Inicio o un aviso).
import Link from "next/link";
import { notFound } from "next/navigation";
import { DetallePieza } from "@/components/pieza/detalle";
import { db } from "@/lib/db";
import { ErrorApi } from "@/lib/errores";
import { esMarca } from "@/lib/marcas";
import { detallePieza, reglasEstilo } from "@/lib/piezas";

export default async function Pieza({ params }: PageProps<"/[marca]/pieza/[id]">) {
  const { marca, id } = await params;
  if (!esMarca(marca)) notFound();
  const pool = db(marca);
  const pieza = await detallePieza(pool, id).catch((e) => {
    if (e instanceof ErrorApi && e.estado === 404) notFound();
    throw e;
  });
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/${marca}/semana`} className="mb-4 inline-block text-sm underline">
        ← Volver a Semana
      </Link>
      <DetallePieza marca={marca} pieza={pieza} reglas={await reglasEstilo(pool)} />
    </div>
  );
}
