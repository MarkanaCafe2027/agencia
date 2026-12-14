"use client";

// HU-05: Generar plan ahora, con confirmación. Mientras corre: "Generando…" y enlace a la vista 3D.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente";

export const CONFIRMAR_PLAN =
  "Se generará un plan nuevo para los próximos 7 días. Las piezas en borrador que ya existan se mantienen";

export function GenerarPlan({ marca, enCurso }: { marca: string; enCurso: boolean }) {
  const router = useRouter();
  const [preguntando, setPreguntando] = useState(false);
  const [lanzado, setLanzado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generando = enCurso || lanzado;

  async function lanzar() {
    setPreguntando(false);
    setError(null);
    try {
      await llamarApi(`/api/${marca}/ejecuciones`, "POST", { tipo: "plan_semanal" });
      setLanzado(true);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="generar-plan">
      <button
        type="button"
        disabled={generando}
        onClick={() => setPreguntando(true)}
        className="rounded-full bg-acento px-4 py-2 font-semibold text-sobre-acento disabled:cursor-not-allowed disabled:opacity-60"
      >
        {generando ? "Generando…" : "Generar plan ahora"}
      </button>
      {generando && (
        <Link href={`/${marca}/agencia`} className="text-sm underline">
          Ver a los agentes trabajando
        </Link>
      )}
      {preguntando && (
        <div role="dialog" aria-modal="false" aria-label="Confirmar" className="w-full rounded-xl border-2 border-negro bg-white p-3 text-sm">
          <p>{CONFIRMAR_PLAN}.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={lanzar} className="rounded-full bg-negro px-4 py-1.5 font-semibold text-white">
              Generar
            </button>
            <button type="button" onClick={() => setPreguntando(false)} className="rounded-full border-2 border-negro px-4 py-1.5">
              Cancelar
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="w-full text-sm font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}
