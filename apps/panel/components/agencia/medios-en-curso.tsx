"use client";

// J2 (D162): los medios de la ejecución que se mira, uno por fila: la pieza, el tipo, el proveedor
// y su estado (generando con los segundos que lleva, listo con su costo o error con el motivo).
// Arriba, el total. Los cambios se anuncian a los lectores de pantalla; el estado va en palabras.

import Link from "next/link";
import type { MedioVista } from "@/lib/agencia";
import { usd } from "@/lib/formato";
import {
  COLOR_ESTADO,
  NOMBRE_MEDIO,
  anuncioMedios,
  resumenMedios,
  textoEstadoMedio,
} from "@/lib/vista-agencia";

export function MediosEnCurso({
  marca,
  medios,
  ahora,
}: {
  marca: string;
  medios: MedioVista[];
  ahora: string;
}) {
  const r = resumenMedios(medios);
  return (
    <section
      aria-labelledby="titulo-medios"
      data-testid="medios-en-curso"
      className="rounded-xl border-2 border-negro p-3"
    >
      <h2 id="titulo-medios" className="text-lg">
        Medios en curso
      </h2>
      <p className="mt-1 text-sm" data-testid="resumen-medios">
        {r.listos} listos · {r.enCurso} en curso · {r.conError} con error ·{" "}
        {usd(r.gastoUsd, 4)}
      </p>
      {/* Solo el resumen se anuncia: los segundos que avanzan no. */}
      <p className="sr-only" aria-live="polite">
        {anuncioMedios(r)}
      </p>
      {!medios.length ? (
        <p className="mt-2 text-sm text-gris">
          Esta ejecución todavía no genera imágenes, videos, voces ni música.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-negro/10 text-sm">
          {medios.map((m) => (
            <li
              key={m.id}
              className="py-2"
              data-testid={`medio-${m.id}`}
              data-estado={m.estado}
            >
              <div className="flex items-start gap-2">
                <span
                  aria-hidden
                  className={`mt-1 h-3 w-3 shrink-0 rounded-full ${m.estado === "generando" ? "animate-pulse" : ""}`}
                  style={{
                    background:
                      COLOR_ESTADO[
                        m.estado === "generando"
                          ? "generando"
                          : m.estado === "ok"
                            ? "terminado"
                            : "error"
                      ],
                  }}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {NOMBRE_MEDIO[m.tipo]}
                    {m.proveedor && (
                      <span className="font-normal text-gris">
                        {" "}
                        · {m.proveedor}
                      </span>
                    )}
                  </p>
                  {m.pieza_id ? (
                    <Link
                      href={`/${marca}/pieza/${m.pieza_id}`}
                      className="block truncate underline"
                    >
                      {m.idea || "Ver la pieza"}
                    </Link>
                  ) : (
                    <span className="block truncate">{m.idea}</span>
                  )}
                  <p
                    className={
                      m.estado === "error" ? "font-semibold" : "text-gris"
                    }
                    data-testid="estado-medio"
                  >
                    {textoEstadoMedio(m, ahora)}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
