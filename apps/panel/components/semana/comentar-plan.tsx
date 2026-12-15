"use client";

// HU-14: Comentar el plan. Un comentario para toda la semana y la lista de piezas en borrador que
// se van a rehacer, con casillas para excluir alguna. Las aprobadas y publicadas no se tocan.

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { PlanParaComentar } from "@/lib/comentar-plan";
import { llamarApi } from "@/lib/cliente";
import { etiquetaDia } from "@/lib/hora";
import { NOMBRE_RED } from "@/lib/redes";

const MIN = 10;
const MAX = 1000;

export function ComentarPlan({ marca, plan }: { marca: string; plan: PlanParaComentar }) {
  const router = useRouter();
  const titulo = useId();
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [excluir, setExcluir] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const largo = texto.trim().length;
  const quedan = plan.piezas.length - excluir.length;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError(null);
    try {
      const r = await llamarApi<{ piezas: number }>(`/api/${marca}/ejecuciones/${plan.ejecucion_id}/feedback`, "POST", { texto, excluir });
      setMensaje(`Listo. Estamos rehaciendo ${r.piezas} ${r.piezas === 1 ? "pieza" : "piezas"}; te avisamos en la campana.`);
      setAbierto(false);
      setTexto("");
      setExcluir([]);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setAbierto(true)}
        disabled={!plan.piezas.length}
        className="rounded-full border-2 border-negro px-4 py-1.5 font-semibold disabled:opacity-50"
      >
        Comentar el plan
      </button>
      {mensaje && (
        <p role="status" data-testid="plan-comentado" className="text-sm font-semibold">
          {mensaje}
        </p>
      )}
      {abierto && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-negro/40 md:items-center" onClick={() => setAbierto(false)}>
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby={titulo}
            data-testid="comentar-plan"
            onClick={(e) => e.stopPropagation()}
            onSubmit={enviar}
            className="max-h-[90vh] w-full space-y-4 overflow-y-auto rounded-t-2xl bg-white p-4 md:max-w-lg md:rounded-2xl"
          >
            <h2 id={titulo} className="text-lg">
              Comentar el plan
            </h2>
            <div>
              <label htmlFor={`${titulo}-texto`} className="block text-sm font-semibold">
                ¿Qué cambiamos en toda la semana?
              </label>
              <textarea
                id={`${titulo}-texto`}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                maxLength={MAX}
                rows={4}
                placeholder="Más videos y nada de carruseles"
                className="mt-1 w-full rounded-lg border-2 border-negro bg-white p-2"
              />
              <p className="text-xs text-gris">{largo < MIN ? `Escribe al menos ${MIN} caracteres.` : `${largo} de ${MAX}`}</p>
            </div>
            <fieldset>
              <legend className="text-sm font-semibold">Se rehacen estas piezas en borrador</legend>
              <p className="text-xs text-gris">Desmarca las que quieras dejar como están. Las aprobadas no se tocan.</p>
              <ul className="mt-2 space-y-1" data-testid="piezas-a-rehacer">
                {plan.piezas.map((p) => (
                  <li key={p.id}>
                    <label className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!excluir.includes(p.id)}
                        onChange={() => setExcluir((l) => (l.includes(p.id) ? l.filter((x) => x !== p.id) : [...l, p.id]))}
                        className="mt-1"
                      />
                      <span>
                        <span className="font-semibold">
                          {etiquetaDia(p.fecha)} {p.hora} · {NOMBRE_RED[p.red] ?? p.red}
                        </span>{" "}
                        {p.resumen}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            {error && (
              <p role="alert" className="text-sm font-semibold">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={largo < MIN || largo > MAX || !quedan || ocupado}
                className="rounded-full bg-acento px-4 py-2 font-semibold text-sobre-acento disabled:opacity-50"
              >
                Rehacer {quedan} {quedan === 1 ? "pieza" : "piezas"}
              </button>
              <button type="button" onClick={() => setAbierto(false)} className="rounded-full border-2 border-negro px-4 py-2 font-semibold">
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
