"use client";

// HU-09: Aprobar todo lo de la semana que no tenga alertas, con confirmación.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente";
import { mensajeLote, type ResultadoLote } from "@/lib/lote";

export function AprobarTodo({ marca, desde, hasta, borradores }: { marca: string; desde: string; hasta: string; borradores: number }) {
  const router = useRouter();
  const [preguntando, setPreguntando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function aprobar() {
    setPreguntando(false);
    setOcupado(true);
    try {
      const r = await llamarApi<ResultadoLote>(`/api/${marca}/piezas/aprobar-lote`, "POST", { desde, hasta });
      setMensaje(mensajeLote(r));
      router.refresh();
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={!borradores || ocupado}
        onClick={() => setPreguntando(true)}
        className="rounded-full border-2 border-negro px-4 py-1.5 font-semibold disabled:opacity-50"
      >
        Aprobar todo
      </button>
      {preguntando && (
        <div role="dialog" aria-label="Confirmar" className="w-full rounded-xl border-2 border-negro bg-white p-3 text-sm">
          <p>Se aprobarán los borradores de esta semana que no tengan alertas y cuya hora no haya pasado.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={aprobar} className="rounded-full bg-negro px-4 py-1.5 font-semibold text-white">
              Aprobar
            </button>
            <button type="button" onClick={() => setPreguntando(false)} className="rounded-full border-2 border-negro px-4 py-1.5">
              Cancelar
            </button>
          </div>
        </div>
      )}
      {mensaje && (
        <p role="status" data-testid="mensaje-lote" className="text-sm font-semibold">
          {mensaje}
        </p>
      )}
    </div>
  );
}
