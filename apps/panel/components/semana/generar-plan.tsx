"use client";

// HU-05: Generar plan ahora, con confirmación. Mientras corre: "Generando…" y enlace a la vista 3D.
// E3c (D139): en la confirmación se eligen las redes; las sugeridas vienen marcadas, con su motivo.
// D167: y se puede escribir qué se espera de este plan; el Director lo recibe con el pedido.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente";
import { MAX_COMENTARIO_PLAN } from "@/lib/comentario-plan";
import type { RedPlan } from "@/lib/redes-plan";

export const CONFIRMAR_PLAN =
  "Se generará un plan nuevo para los próximos 7 días. Las piezas en borrador que ya existan se mantienen";

const sugeridas = (redes: RedPlan[]) => redes.filter((r) => r.sugerida).map((r) => r.red);

export function GenerarPlan({
  marca,
  enCurso,
  redes,
  sinDistritos = false,
}: {
  marca: string;
  enCurso: boolean;
  redes: RedPlan[];
  /** HU-16 CA3: sin distritos activos, el plan habla de Lima en general. */
  sinDistritos?: boolean;
}) {
  const router = useRouter();
  const [preguntando, setPreguntando] = useState(false);
  const [lanzado, setLanzado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elegidas, setElegidas] = useState<string[]>(() => sugeridas(redes));
  const [comentario, setComentario] = useState("");
  const generando = enCurso || lanzado;
  const largo = [...comentario.trim()].length;

  async function lanzar() {
    setPreguntando(false);
    setError(null);
    try {
      const texto = comentario.trim();
      await llamarApi(`/api/${marca}/ejecuciones`, "POST", { tipo: "plan_semanal", redes: elegidas, ...(texto ? { comentario: texto } : {}) });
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
        onClick={() => {
          setElegidas(sugeridas(redes));
          setPreguntando(true);
        }}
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
          {sinDistritos && (
            <p role="note" data-testid="aviso-distritos" className="mt-2 rounded-lg bg-menta-claro p-2">
              <span className="font-semibold">Agrega al menos un distrito</span> en{" "}
              <a href={`/${marca}/ajustes#publico`} className="underline">
                Ajustes › Público
              </a>
              . Sin distritos, el plan habla de Lima en general.
            </p>
          )}
          <fieldset className="mt-3" data-testid="redes-plan">
            <legend className="font-semibold">¿Para qué redes?</legend>
            {redes.length === 0 ? (
              <p className="mt-1 text-gris">No hay redes activas. Regístralas en Ajustes antes de generar el plan.</p>
            ) : (
              <ul className="mt-1 grid gap-2">
                {redes.map((r) => (
                  <li key={r.red}>
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4 accent-negro"
                        checked={elegidas.includes(r.red)}
                        onChange={(e) =>
                          setElegidas((ya) => (e.target.checked ? [...ya, r.red] : ya.filter((x) => x !== r.red)))
                        }
                      />
                      <span>
                        <span className="font-semibold">{r.nombre}</span>
                        {r.sugerida && <span className="ml-2 rounded-full border-2 border-negro px-2 text-xs font-semibold">Sugerida</span>}
                        {!r.publica_auto && <span className="ml-2 text-xs text-gris">va a mano</span>}
                        <span className="block text-gris">{r.motivo}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
          {redes.length > 0 && elegidas.length === 0 && <p className="mt-2 font-semibold">Elige al menos una red.</p>}
          <label className="mt-3 block" data-testid="comentario-plan">
            <span className="font-semibold">¿Qué esperas de este plan?</span> <span className="text-gris">(opcional)</span>
            <textarea
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              rows={3}
              maxLength={MAX_COMENTARIO_PLAN + 50}
              placeholder="Por ejemplo: esta semana quiero mover los baby showers de enero y un post para empresas."
              aria-describedby="comentario-plan-ayuda"
              className="mt-1 block w-full rounded-lg border-2 border-negro p-2"
            />
            <span id="comentario-plan-ayuda" className={`mt-1 block text-xs ${largo > MAX_COMENTARIO_PLAN ? "font-semibold" : "text-gris"}`}>
              {largo > MAX_COMENTARIO_PLAN
                ? `Tienes ${largo} caracteres: el máximo es ${MAX_COMENTARIO_PLAN.toLocaleString("es-PE")}.`
                : `El Director lo tendrá en cuenta al armar el plan. ${largo} de ${MAX_COMENTARIO_PLAN.toLocaleString("es-PE")}.`}
            </span>
          </label>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={lanzar}
              disabled={elegidas.length === 0 || largo > MAX_COMENTARIO_PLAN}
              className="rounded-full bg-negro px-4 py-1.5 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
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
