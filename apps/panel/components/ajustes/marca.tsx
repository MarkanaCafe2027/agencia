"use client";

// HU-34: Ajustes › Marca. La ficha (propuesta, público y tono) se guarda en la base de la marca,
// también con la marca apagada. El interruptor «Activar marca» no enciende nada: muestra los 7
// pasos del plan para hacerlo (D150).

import { useState } from "react";
import { llamarApi } from "@/lib/cliente";
import { CAMPOS_FICHA, MAX_CAMPO, PASOS_ACTIVAR, type Ficha } from "@/lib/ficha";

const ETIQUETA: Record<(typeof CAMPOS_FICHA)[number], string> = {
  propuesta: "Qué ofrece (propuesta)",
  publico: "Para quién (público)",
  tono: "Cómo habla (tono)",
};

const textoDe = (f: Ficha) => Object.fromEntries(CAMPOS_FICHA.map((c) => [c, f[c]])) as Record<(typeof CAMPOS_FICHA)[number], string>;

export function FichaMarca({ marca, inicial }: { marca: string; inicial: Ficha }) {
  const [ficha, setFicha] = useState(inicial);
  const [texto, setTexto] = useState(textoDe(inicial));
  const [verPasos, setVerPasos] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const cambiado = CAMPOS_FICHA.some((c) => texto[c] !== ficha[c]);

  async function guardar() {
    setError(null);
    setGuardado(false);
    try {
      const n = await llamarApi<Ficha>(`/api/${marca}/marca`, "PATCH", texto);
      setFicha(n);
      setTexto(textoDe(n));
      setGuardado(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section aria-labelledby="titulo-marca" data-testid="ajustes-marca">
      <h2 id="titulo-marca" className="text-xl">
        Marca
      </h2>
      <p className="mt-1 text-sm">
        {ficha.nombre}: lo que los agentes leen de la marca. Se guarda aunque la marca esté apagada.
      </p>

      <div className="mt-4 rounded-xl border-2 border-negro p-4" data-testid="activar-marca">
        <label className="flex items-center gap-3 font-semibold">
          <input
            type="checkbox"
            role="switch"
            checked={ficha.activa}
            disabled={ficha.activa}
            aria-expanded={ficha.activa ? undefined : verPasos}
            aria-controls="pasos-activar"
            onChange={() => setVerPasos((v) => !v)}
            className="h-5 w-5 accent-negro"
          />
          Activar marca
        </label>
        <p className="mt-1 text-sm">
          {ficha.activa
            ? "Está encendida: sus agentes trabajan y publica."
            : "Está apagada. El interruptor no la enciende solo: estos son los pasos."}
        </p>
        {!ficha.activa && verPasos && (
          <ol id="pasos-activar" className="mt-3 list-decimal space-y-1 pl-6 text-sm" data-testid="pasos-activar">
            {PASOS_ACTIVAR.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
        )}
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {CAMPOS_FICHA.map((c) => (
          <label key={c} className="block text-sm font-semibold">
            {ETIQUETA[c]}
            <textarea
              value={texto[c]}
              maxLength={MAX_CAMPO}
              rows={5}
              onChange={(e) => {
                setGuardado(false);
                setTexto({ ...texto, [c]: e.target.value });
              }}
              className="mt-1 block w-full rounded-lg border-2 border-negro bg-white px-2 py-1 font-normal"
            />
          </label>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          disabled={!cambiado}
          onClick={guardar}
          className="rounded-full bg-acento px-4 py-1 font-semibold text-sobre-acento disabled:opacity-50"
        >
          Guardar ficha
        </button>
        {guardado && <span role="status" className="text-sm">Guardada.</span>}
        {error && <span role="alert" className="text-sm">{error}</span>}
      </div>
    </section>
  );
}
