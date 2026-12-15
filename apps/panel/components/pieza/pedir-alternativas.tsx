"use client";

// HU-12: formulario Pedir alternativas. Modal en la computadora y hoja inferior en el celular.
// Comentario obligatorio (10 a 1,000), qué cambiar (solo lo que aplica a la combinación), cuántas
// alternativas (1 a 3), ronda y costo estimado. En la ronda 4 ofrece Editar a mano (CA5).

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { estimarCosto, NOMBRE_CAMBIABLE, textoCosto, type Cambiable } from "@/lib/alternativas-costo";
import type { DatosFeedback } from "@/lib/alternativas";
import { llamarApi } from "@/lib/cliente";

const MIN = 10;
const MAX = 1000;

export function PedirAlternativas({
  marca,
  piezaId,
  alCerrar,
  alEditar,
}: {
  marca: string;
  piezaId: string;
  alCerrar: () => void;
  alEditar: () => void;
}) {
  const router = useRouter();
  const titulo = useId();
  const [datos, setDatos] = useState<DatosFeedback | null>(null);
  const [texto, setTexto] = useState("");
  const [cambiar, setCambiar] = useState<Cambiable[]>([]);
  const [cuantas, setCuantas] = useState(2);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const base = `/api/${marca}/piezas/${piezaId}/feedback`;

  useEffect(() => {
    llamarApi<DatosFeedback>(base, "GET").then(setDatos, (e) => setError((e as Error).message));
  }, [base]);

  useEffect(() => {
    const cerrar = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [alCerrar]);

  const largo = texto.trim().length;
  const valido = largo >= MIN && largo <= MAX;

  async function enviar() {
    if (!valido) return;
    setOcupado(true);
    setError(null);
    try {
      await llamarApi(base, "POST", { texto, cambiar, alternativas: cuantas });
      setEnviado(true);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const alternar = (c: Cambiable) => setCambiar((v) => (v.includes(c) ? v.filter((x) => x !== c) : [...v, c]));
  const boton = "rounded-full px-4 py-2 font-semibold disabled:opacity-50";

  let cuerpo: React.ReactNode;
  if (enviado) {
    cuerpo = (
      <div role="status" data-testid="alternativas-pedidas">
        <p className="font-semibold">Listo. Estamos preparando tus alternativas.</p>
        <p className="mt-1 text-sm">Te avisamos en la campana cuando lleguen.</p>
        <button type="button" onClick={alCerrar} className={`${boton} mt-3 bg-negro text-white`}>
          Cerrar
        </button>
      </div>
    );
  } else if (!datos) {
    cuerpo = error ? <p role="alert">{error}</p> : <p className="text-sm">Cargando…</p>;
  } else if (datos.bloqueo?.codigo === "MAX_RONDAS") {
    cuerpo = (
      <div data-testid="max-rondas">
        <p role="alert" className="font-semibold">
          {datos.bloqueo.mensaje}
        </p>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={alEditar} className={`${boton} bg-negro text-white`}>
            Editar a mano
          </button>
          <button type="button" onClick={alCerrar} className={`${boton} border-2 border-negro`}>
            Cerrar
          </button>
        </div>
      </div>
    );
  } else if (datos.bloqueo) {
    cuerpo = (
      <p role="alert" className="font-semibold">
        {datos.bloqueo.mensaje}
      </p>
    );
  } else {
    const costo = estimarCosto(datos.costo, cambiar, cuantas);
    cuerpo = (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
        className="space-y-4"
      >
        <p className="text-xs font-semibold" data-testid="ronda">
          Ronda {datos.ronda} de {datos.max_rondas}
        </p>
        <div>
          <label htmlFor={`${titulo}-texto`} className="block text-sm font-semibold">
            ¿Qué no te gustó y qué esperas?
          </label>
          <textarea
            id={`${titulo}-texto`}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={MAX}
            rows={4}
            placeholder="Más cercano, sin voz en off, que se vea el vaso grande"
            className="mt-1 w-full rounded-lg border-2 border-negro bg-white p-2"
          />
          <p className="text-xs text-gris">
            {largo < MIN ? `Escribe al menos ${MIN} caracteres.` : `${largo} de ${MAX}`}
          </p>
        </div>
        <fieldset>
          <legend className="text-sm font-semibold">¿Qué cambiamos?</legend>
          <p className="text-xs text-gris">Si no marcas nada, cambiamos todo.</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {datos.costo.cambiables.map((c) => (
              <label key={c} className="flex items-center gap-1 rounded-full border-2 border-negro px-3 py-1 text-sm">
                <input type="checkbox" checked={cambiar.includes(c)} onChange={() => alternar(c)} />
                {NOMBRE_CAMBIABLE[c]}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold">¿Cuántas alternativas?</legend>
          <div className="mt-1 flex gap-2">
            {[1, 2, 3].map((n) => (
              <label key={n} className="flex items-center gap-1 rounded-full border-2 border-negro px-3 py-1 text-sm">
                <input type="radio" name={`${titulo}-cuantas`} checked={cuantas === n} onChange={() => setCuantas(n)} />
                {n}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-sm" data-testid="costo-estimado">
          Costo estimado: <span className="font-semibold">{textoCosto(costo)}</span>
        </p>
        {error && (
          <p role="alert" className="text-sm font-semibold">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button type="submit" disabled={!valido || ocupado} className={`${boton} bg-acento text-sobre-acento`}>
            Enviar
          </button>
          <button type="button" onClick={alCerrar} className={`${boton} border-2 border-negro`}>
            Cancelar
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-negro/40 md:items-center" onClick={alCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titulo}
        data-testid="pedir-alternativas"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full overflow-y-auto rounded-t-2xl bg-white p-4 md:max-w-lg md:rounded-2xl"
      >
        <h2 id={titulo} className="mb-3 text-lg">
          Pedir alternativas
        </h2>
        {cuerpo}
      </div>
    </div>
  );
}
