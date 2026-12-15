"use client";

// HU-13: vista comparativa. La original a la izquierda y las alternativas a su derecha (en el
// celular, deslizables). Cada una con su vista previa, texto, combinación, red y la frase de qué
// cambió, y los botones Usar esta y Usar y aprobar. Arriba, el comentario que diste.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { NOMBRE_CAMBIABLE, type Cambiable } from "@/lib/alternativas-costo";
import type { Version, Versiones } from "@/lib/alternativas";
import { llamarApi } from "@/lib/cliente";
import { aspectoDe, COMBINACION } from "@/lib/combinacion";
import { fechaHoraLarga } from "@/lib/formato";
import { NOMBRE_RED } from "@/lib/redes";
import { MediosDePieza } from "./medios";

export function CompararAlternativas({ marca, datos }: { marca: string; datos: Versiones }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = datos.pendiente!;
  const porId = new Map(datos.piezas.map((v) => [v.id, v]));
  const columnas = [p.original_id, ...p.alternativas].map((id) => porId.get(id)!).filter(Boolean);
  const ronda = [...datos.rondas].reverse().find((r) => r.original_id === p.original_id);

  async function usar(v: Version, aprobar: boolean) {
    setOcupado(true);
    setError(null);
    try {
      await llamarApi(`/api/${marca}/piezas/${p.original_id}/elegir`, "POST", { alternativa_id: v.id, aprobar });
      router.push(`/${marca}/pieza/${v.id}`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setOcupado(false);
    }
  }

  return (
    <section aria-label="Alternativas" data-testid="comparar-alternativas">
      {ronda && (
        <div className="rounded-xl bg-menta-claro p-3 text-sm" data-testid="comentario-ronda">
          <p className="font-semibold">Ronda {ronda.ronda}: lo que pediste</p>
          <p className="mt-1">«{ronda.texto}»</p>
          <p className="mt-1 text-xs">
            Cambiar: {ronda.cambiar.map((c) => NOMBRE_CAMBIABLE[c as Cambiable] ?? "Todo").join(", ")} ·{" "}
            <a href="#historial" className="underline">
              Ver historial
            </a>
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold">
          {error}
        </p>
      )}
      <div className="mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 lg:grid lg:overflow-visible" style={{ gridTemplateColumns: `repeat(${columnas.length}, minmax(0, 1fr))` }}>
        {columnas.map((v, i) => (
          <article
            key={v.id}
            data-testid={i === 0 ? "version-original" : "version-alternativa"}
            className="w-[85vw] max-w-sm shrink-0 snap-center rounded-2xl border-2 border-negro bg-white p-3 lg:w-auto lg:max-w-none"
          >
            <h3 className="text-base">{i === 0 ? "Original" : `Alternativa ${i}`}</h3>
            <p className="mt-1 flex flex-wrap gap-2 text-xs font-semibold">
              {v.combinacion && <span className="rounded-full border-2 border-negro px-2 py-0.5">{COMBINACION[v.combinacion] ?? v.combinacion}</span>}
              <span className="rounded-full border-2 border-negro px-2 py-0.5">{NOMBRE_RED[v.red] ?? v.red}</span>
              <span className="rounded-full border-2 border-negro/30 px-2 py-0.5">{v.formato}</span>
            </p>
            {i > 0 && v.cambio && (
              <p className="mt-2 text-sm" data-testid="que-cambio">
                <span className="font-semibold">Qué cambió:</span> {v.cambio}
              </p>
            )}
            {v.programada_para && <p className="mt-1 text-xs text-gris">{fechaHoraLarga(v.programada_para)}</p>}
            <MediosDePieza marca={marca} piezaId={v.id} aspecto={aspectoDe(v.formato, v.combinacion)} />
            <p className="mt-3 whitespace-pre-wrap text-sm">{v.texto}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={ocupado} onClick={() => usar(v, false)} className="rounded-full border-2 border-negro px-4 py-2 font-semibold disabled:opacity-50">
                Usar esta
              </button>
              <button type="button" disabled={ocupado} onClick={() => usar(v, true)} className="rounded-full bg-acento px-4 py-2 font-semibold text-sobre-acento disabled:opacity-50">
                Usar y aprobar
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
