// HU-25: Publicar. Paquetes de hoy y los próximos 7 días para publicar a mano, ordenados por
// hora y con los vencidos arriba. ?pieza={id} resalta el paquete al que lleva el aviso.

import { notFound } from "next/navigation";
import { TarjetaPaquete } from "@/components/publicar/paquete";
import { db } from "@/lib/db";
import { fechaHoraCorta } from "@/lib/formato";
import { esMarca } from "@/lib/marcas";
import { DIAS_PUBLICAR, listarPaquetes, rangoPaquetes } from "@/lib/paquetes";

export default async function Publicar({ params, searchParams }: PageProps<"/[marca]/publicar">) {
  const { marca } = await params;
  if (!esMarca(marca)) notFound();
  const busqueda = await searchParams;
  const abierta = typeof busqueda.pieza === "string" ? busqueda.pieza : undefined;
  const ahora = new Date();
  const paquetes = await listarPaquetes(db(marca), marca, rangoPaquetes(new URLSearchParams(), ahora), ahora);
  const vencidos = paquetes.filter((p) => p.vencido).length;

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl">Publicar</h1>
      <p className="mt-1 text-gris">
        Paquetes para publicar a mano: hoy y los próximos {DIAS_PUBLICAR} días.
        {vencidos > 0 && ` ${vencidos === 1 ? "Hay 1 vencido" : `Hay ${vencidos} vencidos`} arriba.`}
      </p>
      {paquetes.length === 0 ? (
        <p data-testid="sin-paquetes" className="mt-8 rounded-2xl border-2 border-dashed border-negro/30 p-6 text-center">
          No hay paquetes por publicar. Instagram y Facebook salen solos.
        </p>
      ) : (
        <div className="mt-6 grid gap-4">
          {paquetes.map((p) => (
            <TarjetaPaquete key={p.id} marca={marca} paquete={p} hora={fechaHoraCorta(p.programada_para)} abierto={p.id === abierta} />
          ))}
        </div>
      )}
    </div>
  );
}
