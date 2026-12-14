"use client";

// HU-26: campana arriba a la derecha con los avisos sin leer. Se actualiza con el canal en vivo
// (GET /api/{marca}/eventos, el mismo de la vista 3D): un aviso nuevo aparece al instante. Por si el
// canal se cae sin avisar, también pregunta cada minuto. Al abrir un aviso queda leído y lleva a su pantalla.

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Aviso } from "@/lib/avisos";
import { llamarApi } from "@/lib/cliente";
import { suscribirEnVivo } from "@/lib/en-vivo-cliente";
import { fechaHoraCorta } from "@/lib/formato";

export const CADA_MS = 60_000;

export function Campana({ marca }: { marca: string }) {
  const router = useRouter();
  const [abierta, setAbierta] = useState(false);
  const [datos, setDatos] = useState<{ no_leidos: number; avisos: Aviso[] }>({ no_leidos: 0, avisos: [] });
  const caja = useRef<HTMLDivElement>(null);

  const leer = useCallback(async () => {
    try {
      setDatos(await llamarApi(`/api/${marca}/avisos`, "GET"));
    } catch {
      // Sin red o base caída: se intenta de nuevo en la siguiente vuelta.
    }
  }, [marca]);

  useEffect(() => {
    void leer();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void leer();
    }, CADA_MS);
    const quitar = suscribirEnVivo(marca, (e) => {
      if (e.tipo === "aviso" || e.tipo === "abierto") void leer();
    });
    return () => {
      clearInterval(id);
      quitar();
    };
  }, [leer, marca]);

  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierta(false);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierta(false);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierta]);

  async function abrir(a: Aviso) {
    setAbierta(false);
    if (!a.leido) {
      setDatos((d) => ({
        no_leidos: Math.max(0, d.no_leidos - 1),
        avisos: d.avisos.map((x) => (x.id === a.id ? { ...x, leido: true } : x)),
      }));
      await llamarApi(`/api/${marca}/avisos/${a.id}/leido`, "POST").catch(() => {});
    }
    if (a.enlace) router.push(a.enlace);
  }

  const n = datos.no_leidos;
  return (
    <div ref={caja} className="relative" data-testid="campana">
      <button
        type="button"
        onClick={() => setAbierta((v) => !v)}
        aria-expanded={abierta}
        aria-label={n ? `Avisos: ${n} sin leer` : "Avisos: ninguno sin leer"}
        className="relative flex h-10 w-10 items-center justify-center rounded-full border-2 border-negro hover:bg-menta-claro"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" strokeLinejoin="round" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" strokeLinecap="round" />
        </svg>
        {n > 0 && (
          <span
            data-testid="campana-cuenta"
            className="absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-negro px-1 text-center text-xs font-bold leading-5 text-white"
          >
            {n > 99 ? "99+" : n}
          </span>
        )}
      </button>
      {abierta && (
        <div className="absolute right-0 z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border-2 border-negro bg-white p-2 shadow-lg">
          <p className="px-2 pb-1 text-sm font-semibold">Avisos</p>
          {datos.avisos.length === 0 ? (
            <p className="px-2 py-3 text-sm text-gris">No tienes avisos.</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto">
              {datos.avisos.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => abrir(a)}
                    data-leido={a.leido}
                    className={`w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-menta-claro ${a.leido ? "text-gris" : "font-semibold"}`}
                  >
                    <span className="flex items-start gap-2">
                      {!a.leido && <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-negro" />}
                      <span>
                        {a.mensaje}
                        <span className="block text-xs font-normal text-gris">{fechaHoraCorta(a.creado_en)}</span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
