"use client";

// Selector de marca, arriba a la izquierda (HU-02). Al cambiar, la URL pasa a /{marca}/...
// en la misma pantalla; el proxy guarda la marca en la cookie. Es un <details> con enlaces:
// funciona con teclado y sin esperar a que cargue JavaScript.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import type { ResumenMarca } from "@/lib/marca-datos";
import { rutaEnMarca } from "@/lib/marcas";

export function SelectorMarca({ actual, marcas }: { actual: ResumenMarca; marcas: ResumenMarca[] }) {
  const ruta = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);

  return (
    <details ref={menu} className="relative" data-testid="selector-marca">
      <summary
        className="flex cursor-pointer list-none items-center gap-2 rounded-full border-2 border-negro px-4 py-2 font-semibold"
        aria-label={`Marca: ${actual.nombre}. Cambiar de marca`}
      >
        <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: actual.color }} />
        {actual.nombre}
        {!actual.activa && <span className="rounded bg-negro px-2 text-xs text-white">Apagada</span>}
        <span aria-hidden>▾</span>
      </summary>
      <ul className="absolute left-0 z-10 mt-2 min-w-60 rounded-xl border-2 border-negro bg-white p-2 shadow-lg">
        {marcas.map((m) => (
          <li key={m.slug}>
            <Link
              href={rutaEnMarca(ruta, m.slug)}
              onClick={() => menu.current?.removeAttribute("open")}
              className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-menta-claro"
              aria-current={m.slug === actual.slug ? "true" : undefined}
            >
              <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: m.color }} />
              {m.nombre}
              {!m.activa && <span className="ml-auto text-xs text-gris">Apagada</span>}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
