"use client";

// HU-30: Ajustes › Estilo. Máximos de emojis, hashtags y exclamaciones, la lista de frases
// prohibidas y «Probar un texto», que muestra en vivo qué reglas incumple. La prueba usa
// packages/estilo con los valores de la pantalla, aunque todavía no estén guardados.

import { useMemo, useState } from "react";
import { llamarApi } from "@/lib/cliente";
import { aReglas, probarTexto, RANGOS, type Estilo } from "@/lib/estilo";

const campo = "rounded-lg border-2 border-negro bg-white px-2 py-1.5 text-sm";
const MAXIMOS = [
  { campo: "max_emojis", nombre: "Emojis" },
  { campo: "max_hashtags", nombre: "Hashtags" },
  { campo: "max_exclamaciones", nombre: "Exclamaciones" },
] as const;

const igual = (a: Estilo, b: Estilo) => JSON.stringify(a) === JSON.stringify(b);

export function EstiloMarca({ marca, inicial }: { marca: string; inicial: Estilo }) {
  const [guardado, setGuardado] = useState(inicial);
  const [valores, setValores] = useState(inicial);
  const [nueva, setNueva] = useState("");
  const [texto, setTexto] = useState("");
  const [estado, setEstado] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const cambiado = !igual(valores, guardado);
  const prueba = useMemo(() => (texto.trim() ? probarTexto(texto, aReglas(valores)) : null), [texto, valores]);

  const poner = (v: Estilo) => {
    setEstado(null);
    setValores(v);
  };

  function agregar() {
    const f = nueva.trim();
    if (f.length < 2) return;
    const repetida = valores.frases_prohibidas.some((x) => x.toLocaleLowerCase("es") === f.toLocaleLowerCase("es"));
    if (!repetida) poner({ ...valores, frases_prohibidas: [...valores.frases_prohibidas, f] });
    setNueva("");
  }

  async function guardar() {
    setGuardando(true);
    setEstado(null);
    try {
      const r = await llamarApi<Estilo>(`/api/${marca}/estilo`, "PUT", valores);
      setGuardado(r);
      setValores(r);
      setEstado({ tipo: "ok", texto: "Guardado. Se usa desde el próximo plan y al aprobar." });
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section aria-labelledby="titulo-estilo" data-testid="ajustes-estilo">
      <h2 id="titulo-estilo" className="text-xl">
        Estilo
      </h2>
      <p className="mt-1 text-sm text-gris">
        Reglas para que los textos suenen a Markana y no a una máquina. El equipo las cumple al escribir y el panel las revisa al
        aprobar.
      </p>

      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div className="grid content-start gap-4">
          <fieldset className="grid grid-cols-3 gap-3">
            <legend className="mb-1 text-sm font-semibold">Máximo por texto</legend>
            {MAXIMOS.map(({ campo: c, nombre }) => (
              <label key={c} className="text-sm">
                {nombre}
                <input
                  type="number"
                  min={RANGOS[c][0]}
                  max={RANGOS[c][1]}
                  step={1}
                  aria-label={`Máximo de ${nombre.toLowerCase()}`}
                  className={`mt-1 block w-full ${campo}`}
                  value={valores[c]}
                  onChange={(e) => poner({ ...valores, [c]: e.target.value === "" ? 0 : Number(e.target.value) })}
                />
                <span className="text-xs text-gris">
                  de {RANGOS[c][0]} a {RANGOS[c][1]}
                </span>
              </label>
            ))}
          </fieldset>

          <div>
            <p className="text-sm font-semibold" id="titulo-frases">
              Frases prohibidas
            </p>
            <ul aria-labelledby="titulo-frases" className="mt-2 flex flex-wrap gap-2" data-testid="frases-prohibidas">
              {valores.frases_prohibidas.map((f) => (
                <li key={f} className="flex items-center gap-1 rounded-full border-2 border-negro bg-menta-claro py-0.5 pr-1 pl-3 text-sm">
                  {f}
                  <button
                    type="button"
                    aria-label={`Quitar «${f}»`}
                    onClick={() => poner({ ...valores, frases_prohibidas: valores.frases_prohibidas.filter((x) => x !== f) })}
                    className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white"
                  >
                    ×
                  </button>
                </li>
              ))}
              {!valores.frases_prohibidas.length && <li className="text-sm text-gris">Ninguna.</li>}
            </ul>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                agregar();
              }}
            >
              <input
                aria-label="Nueva frase prohibida"
                placeholder="Por ejemplo: imperdible"
                maxLength={80}
                className={`min-w-0 flex-1 ${campo}`}
                value={nueva}
                onChange={(e) => setNueva(e.target.value)}
              />
              <button type="submit" disabled={nueva.trim().length < 2} className="rounded-full border-2 border-negro px-3 py-1 text-sm disabled:opacity-50">
                Agregar
              </button>
            </form>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!cambiado || guardando}
              onClick={guardar}
              className="rounded-full bg-acento px-4 py-1.5 text-sm font-semibold text-sobre-acento disabled:cursor-not-allowed disabled:opacity-50"
            >
              {guardando ? "Guardando…" : "Guardar reglas"}
            </button>
            {cambiado && (
              <button type="button" onClick={() => poner(guardado)} className="text-sm underline">
                Deshacer cambios
              </button>
            )}
            {estado && (
              <p role={estado.tipo === "error" ? "alert" : "status"} className="w-full text-sm font-semibold">
                {estado.texto}
              </p>
            )}
          </div>
        </div>

        <div>
          <label className="text-sm font-semibold" htmlFor="probar-texto">
            Probar un texto
          </label>
          <textarea
            id="probar-texto"
            rows={6}
            placeholder="Pega un texto con sus hashtags al final para ver si cumple."
            className={`mt-1 block w-full ${campo}`}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          <div aria-live="polite" data-testid="resultado-prueba" className="mt-2 text-sm">
            {prueba &&
              (prueba.ok ? (
                <p className="font-semibold">Cumple todas las reglas.</p>
              ) : (
                <ul className="list-disc pl-5">
                  {prueba.problemas.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              ))}
            {prueba && cambiado && <p className="mt-1 text-gris">Con las reglas de la pantalla, todavía sin guardar.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
