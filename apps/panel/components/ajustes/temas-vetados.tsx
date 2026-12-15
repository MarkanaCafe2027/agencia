"use client";

// HU-19: Ajustes › Temas vetados. Temas que la agencia nunca toca, con un interruptor de activo y
// sus palabras clave: un texto que las usa vuelve al Copywriter y una tendencia que las toca no
// se marca para usar.

import { useState } from "react";
import { llamarApi } from "@/lib/cliente";
import type { TemaVetado } from "@/lib/contexto";

const campo = "rounded-lg border-2 border-negro bg-white px-2 py-1 text-sm";
const aLista = (t: string) => t.split(",").map((p) => p.trim()).filter(Boolean);

function Tema({ marca, t, onCambio, onQuitado }: { marca: string; t: TemaVetado; onCambio: (t: TemaVetado) => void; onQuitado: (id: string) => void }) {
  const [palabras, setPalabras] = useState(t.palabras.join(", "));
  const [error, setError] = useState<string | null>(null);
  const cambiado = palabras !== t.palabras.join(", ");

  async function guardar(cambios: Record<string, unknown>) {
    setError(null);
    try {
      const n = await llamarApi<TemaVetado>(`/api/${marca}/temas-vetados/${t.id}`, "PATCH", cambios);
      onCambio(n);
      setPalabras(n.palabras.join(", "));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function quitar() {
    try {
      await llamarApi(`/api/${marca}/temas-vetados/${t.id}`, "DELETE");
      onQuitado(t.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <li data-testid="tema-vetado" data-tema={t.tema} className={`grid gap-2 py-3 ${t.activo ? "" : "text-gris"}`}>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" role="switch" checked={t.activo} onChange={(e) => guardar({ activo: e.target.checked })} className="h-5 w-5 accent-negro" />
          {t.tema}
        </label>
        <span className="text-sm text-gris">{t.activo ? "Activo" : "Apagado"}</span>
        <button type="button" onClick={quitar} className="ml-auto rounded-full border-2 border-negro px-3 py-0.5 text-sm">
          Quitar
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block min-w-0 flex-1 text-sm">
          Palabras clave, separadas por comas
          <input aria-label={`Palabras clave de ${t.tema}`} value={palabras} onChange={(e) => setPalabras(e.target.value)} className={`${campo} mt-1 block w-full`} />
        </label>
        {cambiado && (
          <button type="button" onClick={() => guardar({ palabras: aLista(palabras) })} className="rounded-full bg-acento px-3 py-1 text-sm font-semibold text-sobre-acento">
            Guardar
          </button>
        )}
      </div>
      {t.palabras.length === 0 && <p className="text-sm text-gris">Sin palabras clave: va a los agentes, pero el revisor de estilo no lo puede detectar.</p>}
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
    </li>
  );
}

export function TemasVetados({ marca, inicial }: { marca: string; inicial: TemaVetado[] }) {
  const [temas, setTemas] = useState(inicial);
  const [tema, setTema] = useState("");
  const [palabras, setPalabras] = useState("");
  const [estado, setEstado] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  async function agregar(e: React.FormEvent) {
    e.preventDefault();
    setEstado(null);
    try {
      const n = await llamarApi<TemaVetado>(`/api/${marca}/temas-vetados`, "POST", { tema: tema.trim(), palabras: aLista(palabras) });
      setTemas((l) => [...l, n]);
      setTema("");
      setPalabras("");
      setEstado({ tipo: "ok", texto: `«${n.tema}» agregado.` });
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    }
  }

  return (
    <section aria-labelledby="titulo-temas" data-testid="ajustes-temas">
      <h2 id="titulo-temas" className="text-xl">
        Temas vetados
      </h2>
      <p className="mt-1 text-sm text-gris">
        Temas que la agencia nunca toca. Los activos van al Investigador y al Director, y sus palabras clave hacen que un texto vuelva al
        Copywriter.
      </p>
      <ul className="mt-2 divide-y divide-negro/15">
        {temas.map((t) => (
          <Tema
            key={t.id}
            marca={marca}
            t={t}
            onCambio={(n) => setTemas((l) => l.map((x) => (x.id === n.id ? n : x)))}
            onQuitado={(id) => setTemas((l) => l.filter((x) => x.id !== id))}
          />
        ))}
      </ul>
      <form onSubmit={agregar} className="mt-3 grid gap-2 rounded-xl border-2 border-negro/15 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" data-testid="agregar-tema">
        <label className="block text-sm">
          Tema nuevo
          <input value={tema} maxLength={120} onChange={(e) => setTema(e.target.value)} className={`${campo} mt-1 block w-full`} />
        </label>
        <label className="block text-sm">
          Palabras clave
          <input value={palabras} onChange={(e) => setPalabras(e.target.value)} placeholder="Separadas por comas" className={`${campo} mt-1 block w-full`} />
        </label>
        <button type="submit" disabled={tema.trim().length < 3} className="rounded-full bg-acento px-4 py-1.5 font-semibold text-sobre-acento disabled:opacity-60">
          Agregar tema
        </button>
      </form>
      {estado && (
        <p role={estado.tipo === "error" ? "alert" : "status"} className="mt-2 text-sm">
          {estado.texto}
        </p>
      )}
    </section>
  );
}
