// HU-34: Ajustes › Redes. Las cuentas de la marca, solo para ver: cuáles publican solas y cuáles
// van como paquete para publicar a mano. Los tokens viven en Secret Manager, nunca aquí.

import type { Red } from "@/lib/ficha";
import { NOMBRE_RED } from "@/lib/redes";

export function Redes({ redes }: { redes: Red[] }) {
  return (
    <section aria-labelledby="titulo-redes" data-testid="ajustes-redes">
      <h2 id="titulo-redes" className="text-xl">
        Redes
      </h2>
      <p className="mt-1 text-sm">Las cuentas de la marca. Sus tokens se guardan en Secret Manager, no en el panel.</p>
      {redes.length === 0 ? (
        <p className="mt-3 text-sm" data-testid="sin-redes">
          Todavía no hay cuentas.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-negro/15">
          {redes.map((r) => (
            <li key={r.id} data-testid="red" data-red={r.red} className={`flex flex-wrap items-center gap-x-3 py-2 ${r.activa ? "" : "text-gris"}`}>
              <span className="font-semibold">{NOMBRE_RED[r.red] ?? r.red}</span>
              <span>{r.handle}</span>
              <span className="ml-auto text-sm">
                {!r.activa ? "Apagada" : r.publica_auto ? "Publica sola" : "Paquete para publicar a mano"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
