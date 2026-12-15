"use client";

// Tabla de piezas del período, ordenable por cualquier métrica (HU-27). Es también la vista en
// tabla de los gráficos. En el celular se desliza hacia los lados.

import { useMemo, useState } from "react";
import { fechaHoraCorta } from "@/lib/formato";
import { METRICAS, NOMBRE_METRICA, type Metrica, type PiezaResultado } from "@/lib/resultados";
import { NOMBRE_RED } from "@/lib/redes";

const numero = new Intl.NumberFormat("es-PE");
type Columna = "publicada_en" | Metrica;

export function TablaPiezas({ marca, piezas }: { marca: string; piezas: PiezaResultado[] }) {
  const [orden, setOrden] = useState<{ col: Columna; desc: boolean }>({ col: "publicada_en", desc: true });
  const filas = useMemo(() => {
    const copia = [...piezas];
    copia.sort((a, b) => {
      const va = a[orden.col];
      const vb = b[orden.col];
      // Sin dato, siempre al final.
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      const c = va < vb ? -1 : va > vb ? 1 : 0;
      return orden.desc ? -c : c;
    });
    return copia;
  }, [piezas, orden]);

  const cabecera = (col: Columna, nombre: string) => {
    const activa = orden.col === col;
    return (
      <th scope="col" aria-sort={activa ? (orden.desc ? "descending" : "ascending") : "none"} className="whitespace-nowrap px-2 py-2 text-right first:text-left">
        <button
          type="button"
          onClick={() => setOrden({ col, desc: activa ? !orden.desc : true })}
          className={`font-semibold ${activa ? "underline decoration-2 underline-offset-4" : ""}`}
        >
          {nombre}
          <span aria-hidden> {activa ? (orden.desc ? "↓" : "↑") : ""}</span>
        </button>
      </th>
    );
  };

  return (
    <section className="min-w-0 rounded-2xl border-2 border-negro/10 bg-white p-4">
      <h2 className="text-lg">Piezas publicadas</h2>
      {piezas.length === 0 ? (
        <p className="mt-3 text-sm text-gris">No hay piezas publicadas en este período.</p>
      ) : (
        <>
        <p className="mt-1 text-xs text-gris sm:hidden">Desliza la tabla hacia un lado para ver todas las métricas.</p>
        <div className="mt-3 overflow-x-auto">
          <table data-testid="tabla-piezas" className="w-full min-w-[56rem] text-sm">
            <thead className="border-b-2 border-negro/10">
              <tr>
                {cabecera("publicada_en", "Publicada")}
                <th scope="col" className="px-2 py-2 text-left">
                  Pieza
                </th>
                {METRICAS.map((m) => cabecera(m, NOMBRE_METRICA[m]))}
              </tr>
            </thead>
            <tbody>
              {filas.map((p) => (
                <tr key={p.id} className="border-b border-negro/10" data-testid="fila-pieza" data-id={p.id}>
                  <td className="whitespace-nowrap px-2 py-2 tabular-nums">{fechaHoraCorta(p.publicada_en)}</td>
                  <td className="max-w-72 px-2 py-2">
                    <span className="font-semibold">{NOMBRE_RED[p.red] ?? p.red}</span> · {p.formato}
                    <span className="block truncate text-gris">
                      <a href={`/${marca}/pieza/${p.id}`} className="underline">
                        {p.resumen || "Sin texto"}
                      </a>
                    </span>
                    {p.enlace && (
                      <a href={p.enlace} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold underline">
                        Ver la publicación
                      </a>
                    )}
                    {p.sin_metricas && <span className="block text-xs text-gris">Sin métricas automáticas</span>}
                  </td>
                  {METRICAS.map((m) => (
                    <td key={m} className="px-2 py-2 text-right tabular-nums">
                      {p[m] === null ? "—" : numero.format(p[m] as number)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </section>
  );
}
