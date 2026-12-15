// Tarjeta del último reporte del Analista (HU-27): mejores, peores, aprendizajes, cambios sugeridos
// y nivel de confianza. Llega cada lunes con el plan semanal.

import { etiquetaDia } from "@/lib/hora";
import { NOMBRE_RED } from "@/lib/redes";
import type { Destacada, ReporteAnalista } from "@/lib/resultados";

const CONFIANZA = { alta: "Confianza alta", media: "Confianza media", baja: "Confianza baja" } as const;

function Destacadas({ titulo, lista, marca }: { titulo: string; lista: Destacada[]; marca: string }) {
  if (!lista.length) return null;
  return (
    <div>
      <h3 className="font-semibold">{titulo}</h3>
      <ul className="mt-1 grid gap-2">
        {lista.map((d) => (
          <li key={d.pieza_id} className="rounded-lg bg-menta-claro/60 p-2">
            <a href={`/${marca}/pieza/${d.pieza_id}`} className="font-semibold underline">
              {d.red ? `${NOMBRE_RED[d.red] ?? d.red}: ` : ""}
              {d.resumen || "una pieza"}
            </a>
            <p>{d.por_que}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Lista({ titulo, items }: { titulo: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="font-semibold">{titulo}</h3>
      <ul className="mt-1 list-disc pl-5">
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

export function TarjetaReporte({ reporte, marca }: { reporte: ReporteAnalista | null; marca: string }) {
  return (
    <section data-testid="reporte" className="rounded-2xl border-2 border-negro/10 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg">Reporte del Analista</h2>
        {reporte?.confianza && (
          <span data-testid="confianza" className="rounded-full border-2 border-negro px-2 text-xs font-semibold">
            {CONFIANZA[reporte.confianza]}
          </span>
        )}
      </div>
      {!reporte ? (
        <p className="mt-2 text-sm text-gris">Todavía no hay reporte. El Analista lo escribe cada lunes, antes del plan de la semana.</p>
      ) : (
        <div className="mt-2 grid gap-3 text-sm">
          <p className="text-gris">
            {reporte.semana ? `Semana del ${etiquetaDia(reporte.semana.desde)} al ${etiquetaDia(reporte.semana.hasta)}` : "Último reporte"}
            {reporte.piezas_analizadas !== null && ` · ${reporte.piezas_analizadas} ${reporte.piezas_analizadas === 1 ? "pieza" : "piezas"}`}
          </p>
          {reporte.texto !== null ? (
            <p className="whitespace-pre-wrap">{reporte.texto}</p>
          ) : (
            <>
              <Destacadas titulo="Lo que mejor funcionó" lista={reporte.mejores} marca={marca} />
              <Destacadas titulo="Lo que menos funcionó" lista={reporte.peores} marca={marca} />
              <Lista titulo="Aprendizajes" items={reporte.aprendizajes} />
              <Lista titulo="Cambios para la próxima semana" items={reporte.cambios_proxima_semana} />
            </>
          )}
        </div>
      )}
    </section>
  );
}
