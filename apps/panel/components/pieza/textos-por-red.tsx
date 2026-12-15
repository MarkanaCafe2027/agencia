"use client";

// HU-07 CA3: una pestaña por red (la principal y las redes extra), cada una con su texto adaptado.

import { useState } from "react";
import type { RedExtra } from "@/lib/combinacion";
import { NOMBRE_RED } from "@/lib/redes";

export function TextosPorRed({ red, formato, texto, extra }: { red: string; formato: string; texto: string; extra: RedExtra[] }) {
  const pestanas = [{ red, formato, texto, principal: true }, ...extra.map((e) => ({ ...e, texto: e.texto ?? "", principal: false }))];
  const [activa, setActiva] = useState(0);
  if (pestanas.length === 1) {
    return (
      <p className="whitespace-pre-wrap" data-testid="texto-pieza">
        {texto || "Sin texto"}
      </p>
    );
  }
  const p = pestanas[activa];
  return (
    <div data-testid="textos-por-red">
      <div role="tablist" aria-label="Texto por red" className="flex flex-wrap gap-2">
        {pestanas.map((t, i) => (
          <button
            key={`${t.red}-${i}`}
            type="button"
            role="tab"
            id={`pestana-red-${i}`}
            aria-selected={i === activa}
            aria-controls="panel-texto-red"
            onClick={() => setActiva(i)}
            className={`rounded-full border-2 px-3 py-0.5 text-sm font-semibold ${
              i === activa ? "border-negro bg-negro text-white" : "border-negro/30 bg-white"
            }`}
          >
            {NOMBRE_RED[t.red] ?? t.red}
            {t.principal ? " (principal)" : ""}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="panel-texto-red" aria-labelledby={`pestana-red-${activa}`} className="mt-2">
        <p className="text-xs text-gris">{p.formato}</p>
        <p className="whitespace-pre-wrap" data-testid={p.principal ? "texto-pieza" : "texto-red-extra"}>
          {p.texto || "Sin texto adaptado: se usa el de la red principal."}
        </p>
      </div>
    </div>
  );
}
