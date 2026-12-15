// HU-13 CA3: el historial de una cadena, ronda por ronda, con el comentario y sus alternativas.

import { NOMBRE_CAMBIABLE, type Cambiable } from "@/lib/alternativas-costo";
import type { Versiones } from "@/lib/alternativas";
import { ESTADO_UI } from "@/lib/estados";
import { fechaHoraLarga } from "@/lib/formato";

const ESTADO_FEEDBACK: Record<string, string> = { pendiente: "en cola", procesando: "en curso", listo: "listas", error: "falló" };

export function HistorialVersiones({ marca, datos }: { marca: string; datos: Versiones }) {
  const porId = new Map(datos.piezas.map((v) => [v.id, v]));
  const enlace = (id: string, texto: string) => (
    <a href={`/${marca}/pieza/${id}`} className="underline">
      {texto}
    </a>
  );
  return (
    <section id="historial" className="mt-8" aria-label="Historial de versiones">
      <h2 className="text-lg">Historial</h2>
      {datos.rondas.length === 0 ? (
        <p className="mt-2 text-sm">Esta pieza no tiene rondas de alternativas.</p>
      ) : (
        <ol className="mt-2 space-y-3" data-testid="historial-rondas">
          {datos.rondas.map((r) => {
            const original = porId.get(r.original_id);
            return (
              <li key={`${r.original_id}-${r.creado_en}`} className="rounded-xl border-2 border-negro/20 p-3 text-sm" data-testid="ronda-historial">
                <p className="font-semibold">
                  Ronda {r.ronda} · {fechaHoraLarga(r.creado_en)} · alternativas {ESTADO_FEEDBACK[r.estado] ?? r.estado}
                </p>
                <p className="mt-1">«{r.texto}»</p>
                <p className="mt-1 text-xs">
                  Cambiar: {r.cambiar.map((c) => NOMBRE_CAMBIABLE[c as Cambiable] ?? "Todo").join(", ")}
                </p>
                <ul className="mt-2 space-y-1">
                  {original && (
                    <li>
                      {enlace(original.id, `Versión ${original.version} (de la que partió)`)} · {ESTADO_UI[original.estado]?.etiqueta ?? original.estado}
                    </li>
                  )}
                  {r.alternativas.map((id, i) => {
                    const v = porId.get(id);
                    return v ? (
                      <li key={id}>
                        {enlace(id, `Alternativa ${i + 1}`)} · {ESTADO_UI[v.estado]?.etiqueta ?? v.estado}
                        {v.vigente && " · vigente"}
                        {v.cambio && <span className="text-gris"> · {v.cambio}</span>}
                      </li>
                    ) : null;
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
