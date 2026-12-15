"use client";

// HU-18: Semana › Tendencias. Lista agrupada por fuente con tema, relevancia, motivo, enlace e
// interruptor Usar. Arriba, la última actualización, el estado de cada fuente y Actualizar ahora.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente";
import { fechaHoraCorta } from "@/lib/formato";
import { NOMBRE_FUENTE, type Tendencia, type Tendencias as Datos } from "@/lib/tendencias";

const ESTADO: Record<string, string> = { ok: "ok", fallo: "falló", omitida: "sin clave" };

function Fila({ marca, t: inicial }: { marca: string; t: Tendencia }) {
  const [t, setT] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  async function cambiar(usar: boolean) {
    setError(null);
    const antes = t;
    setT({ ...t, usar }); // se ve al instante; si la API lo rechaza, vuelve atrás
    try {
      setT(await llamarApi<Tendencia>(`/api/${marca}/tendencias/${t.id}`, "PATCH", { usar }));
    } catch (e) {
      setT(antes);
      setError((e as Error).message);
    }
  }
  return (
    <li data-testid="tendencia" data-tema={t.tema} className="flex items-start gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {t.enlace ? (
            <a href={t.enlace} target="_blank" rel="noreferrer" className="underline">
              {t.tema}
            </a>
          ) : (
            t.tema
          )}
        </p>
        {t.detalle && <p className="text-sm text-gris">{t.detalle}</p>}
        <p className="text-sm">
          <span className="font-semibold" data-testid="relevancia">
            {t.relevancia ? `Relevancia ${t.relevancia} de 5` : "Sin puntuar"}
          </span>
          {t.motivo && <span> · {t.motivo}</span>}
          {t.ajustada && <span className="text-gris"> · ajustada por ti</span>}
        </p>
        {error && (
          <p role="alert" className="text-sm font-semibold">
            {error}
          </p>
        )}
      </div>
      <label className="flex shrink-0 items-center gap-2 text-sm">
        Usar
        <input
          type="checkbox"
          role="switch"
          aria-label={`Usar «${t.tema}»`}
          checked={t.usar}
          onChange={(e) => cambiar(e.target.checked)}
          className="h-5 w-5 accent-negro"
        />
      </label>
    </li>
  );
}

export function Tendencias({ marca, datos }: { marca: string; datos: Datos }) {
  const router = useRouter();
  const [lanzado, setLanzado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const corriendo = datos.en_curso || lanzado;

  async function actualizar() {
    setError(null);
    try {
      await llamarApi(`/api/${marca}/ejecuciones`, "POST", { tipo: "tendencias" });
      setLanzado(true);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const u = datos.ultima;
  return (
    <div className="mt-4 space-y-6">
      <section aria-label="Última actualización" data-testid="estado-tendencias" className="rounded-xl border-2 border-negro/15 p-3">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm" data-testid="ultima-actualizacion">
            {u ? `Última actualización: ${fechaHoraCorta(u.terminada_en ?? u.iniciada_en)}${u.estado === "error" ? " (falló)" : ""}` : "Todavía no se han traído tendencias."}
          </p>
          <button
            type="button"
            onClick={actualizar}
            disabled={corriendo}
            className="rounded-full bg-acento px-4 py-1.5 font-semibold text-sobre-acento disabled:opacity-60"
          >
            {corriendo ? "Actualizando…" : "Actualizar ahora"}
          </button>
        </div>
        {u && u.fuentes.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2 text-sm" data-testid="fuentes">
            {u.fuentes.map((f) => (
              <li
                key={f.fuente}
                data-fuente={f.fuente}
                data-estado={f.estado}
                title={f.error ?? f.motivo ?? undefined}
                className={`rounded-full border-2 px-3 py-0.5 ${f.estado === "fallo" ? "border-negro font-semibold" : "border-negro/20"}`}
              >
                {NOMBRE_FUENTE[f.fuente]}: {ESTADO[f.estado]}
                {f.estado === "ok" && typeof f.filas === "number" ? ` (${f.filas})` : ""}
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm font-semibold">
            {error}
          </p>
        )}
      </section>

      {datos.grupos.length === 0 ? (
        <p className="text-sm text-gris" data-testid="sin-tendencias">
          No hay tendencias para esta semana. Se traen el domingo a las 8 p.m., o con Actualizar ahora.
        </p>
      ) : (
        datos.grupos.map((g) => (
          <section key={g.fuente} aria-labelledby={`fuente-${g.fuente}`} data-testid="grupo-fuente" data-fuente={g.fuente}>
            <h2 id={`fuente-${g.fuente}`} className="text-xl">
              {NOMBRE_FUENTE[g.fuente]}
            </h2>
            <ul className="divide-y divide-negro/15">
              {g.tendencias.map((t) => (
                <Fila key={t.id} marca={marca} t={t} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
