// Barras horizontales de una sola serie (magnitud): un solo tono, verde oscuro de la marca, que
// pasa el contraste 3:1 sobre blanco (el verde Markana no). Cada barra lleva su número al final y
// muestra el detalle al pasar el mouse o al enfocarla con el teclado (D89).

export interface Barra {
  clave: string;
  etiqueta: string;
  valor: number | null;
  /** Texto del tooltip y del lector de pantalla. */
  detalle: string;
}

const numero = new Intl.NumberFormat("es-PE");
export const formatoNumero = (n: number | null) => (n === null ? "—" : numero.format(n));

export function Barras({ titulo, barras, vacio, testid }: { titulo: string; barras: Barra[] | null; vacio: string; testid: string }) {
  const max = Math.max(0, ...(barras ?? []).map((b) => b.valor ?? 0));
  return (
    <section data-testid={testid} className="min-w-0 rounded-2xl border-2 border-negro/10 bg-white p-4">
      <h2 className="text-lg">{titulo}</h2>
      {!barras || barras.length === 0 ? (
        <p className="mt-3 text-sm text-gris">{vacio}</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {barras.map((b) => (
            <li key={b.clave} className="grid grid-cols-[6.5rem_1fr] items-center gap-2 text-sm" data-testid="barra" data-clave={b.clave}>
              <span className="truncate" title={b.etiqueta}>
                {b.etiqueta}
              </span>
              <div
                tabIndex={0}
                aria-label={b.detalle}
                className="group relative flex min-h-7 items-center gap-2 rounded outline-offset-2 focus-visible:outline-2 focus-visible:outline-negro"
              >
                <span
                  aria-hidden
                  className="h-4 rounded-r-[4px] bg-verde-oscuro transition-opacity group-hover:opacity-80"
                  style={{ width: b.valor && max ? `max(4px, ${(b.valor / max) * 78}%)` : "0" }}
                />
                <span className="tabular-nums" aria-hidden>
                  {formatoNumero(b.valor)}
                </span>
                <span
                  role="tooltip"
                  className="pointer-events-none absolute bottom-full left-0 z-10 mb-1 hidden w-max max-w-64 rounded-lg bg-negro px-2 py-1 text-xs text-white shadow group-hover:block group-focus:block"
                >
                  {b.detalle}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
