"use client";

// HU-16: Ajustes › Público. Los distritos donde Markana atiende eventos, con su prioridad (1 a 5),
// coordenadas, notas y si están activos. Agregar distrito busca entre los 43 de Lima y los 7 del
// Callao y completa las coordenadas, que se pueden ajustar a mano.

import { useState } from "react";
import { llamarApi } from "@/lib/cliente";
import type { Distrito } from "@/lib/contexto";
import { buscarDistritos, type DistritoConocido } from "@/lib/distritos-lima";

const campo = "rounded-lg border-2 border-negro bg-white px-2 py-1 text-sm";

function Estrellas({ valor, etiqueta, onCambio }: { valor: number; etiqueta: string; onCambio: (n: number) => void }) {
  return (
    <span role="group" aria-label={etiqueta} className="inline-flex whitespace-nowrap">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-label={`Prioridad ${n} de 5`}
          aria-pressed={n === valor}
          onClick={() => onCambio(n)}
          className={`px-0.5 text-lg leading-none ${n <= valor ? "text-negro" : "text-gris"}`}
        >
          {n <= valor ? "★" : "☆"}
        </button>
      ))}
    </span>
  );
}

const numero = (t: string): number | null => (t.trim() === "" ? null : Number(t));

function Fila({ marca, d, onGuardado, onQuitado }: { marca: string; d: Distrito; onGuardado: (d: Distrito) => void; onQuitado: (id: string, desactivado: boolean) => void }) {
  const [lat, setLat] = useState(d.latitud?.toString() ?? "");
  const [lng, setLng] = useState(d.longitud?.toString() ?? "");
  const [notas, setNotas] = useState(d.notas ?? "");
  const [error, setError] = useState<string | null>(null);
  const cambiado = lat !== (d.latitud?.toString() ?? "") || lng !== (d.longitud?.toString() ?? "") || notas !== (d.notas ?? "");

  async function guardar(cambios: Record<string, unknown>) {
    setError(null);
    try {
      onGuardado(await llamarApi<Distrito>(`/api/${marca}/distritos/${d.id}`, "PATCH", cambios));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function quitar() {
    setError(null);
    try {
      const r = await llamarApi<{ desactivado: boolean }>(`/api/${marca}/distritos/${d.id}`, "DELETE");
      onQuitado(d.id, r.desactivado);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <tr data-testid="distrito" data-nombre={d.nombre} className={`border-t border-negro/15 align-top ${d.activo ? "" : "text-gris"}`}>
      <td className="py-2 pr-2 font-semibold">{d.nombre}</td>
      <td className="py-2 pr-2">
        <Estrellas valor={d.prioridad} etiqueta={`Prioridad de ${d.nombre}`} onCambio={(n) => guardar({ prioridad: n })} />
      </td>
      <td className="py-2 pr-2">
        <div className="flex gap-1">
          <input aria-label={`Latitud de ${d.nombre}`} value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" className={`${campo} w-24`} />
          <input aria-label={`Longitud de ${d.nombre}`} value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" className={`${campo} w-24`} />
        </div>
      </td>
      <td className="py-2 pr-2">
        <input aria-label={`Notas de ${d.nombre}`} value={notas} maxLength={500} onChange={(e) => setNotas(e.target.value)} className={`${campo} w-48`} />
      </td>
      <td className="py-2 pr-2">
        <input type="checkbox" role="switch" aria-label={`${d.nombre} activo`} checked={d.activo} onChange={(e) => guardar({ activo: e.target.checked })} className="h-5 w-5 accent-negro" />
      </td>
      <td className="whitespace-nowrap py-2">
        {cambiado && (
          <button type="button" onClick={() => guardar({ latitud: numero(lat), longitud: numero(lng), notas: notas.trim() || null })} className="mr-2 rounded-full bg-acento px-3 py-0.5 font-semibold text-sobre-acento">
            Guardar
          </button>
        )}
        <button type="button" onClick={quitar} className="rounded-full border-2 border-negro px-3 py-0.5" title={d.fechas ? "Lo usa una fecha clave: se desactiva" : undefined}>
          {d.fechas ? "Desactivar" : "Quitar"}
        </button>
        {error && (
          <p role="alert" className="mt-1 max-w-xs whitespace-normal text-sm">
            {error}
          </p>
        )}
      </td>
    </tr>
  );
}

export function Publico({ marca, inicial }: { marca: string; inicial: Distrito[] }) {
  const [distritos, setDistritos] = useState(inicial);
  const [busqueda, setBusqueda] = useState("");
  const [elegido, setElegido] = useState<DistritoConocido | null>(null);
  const [prioridad, setPrioridad] = useState(3);
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [notas, setNotas] = useState("");
  const [estado, setEstado] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const sugerencias = elegido ? [] : buscarDistritos(busqueda).filter((s) => !distritos.some((d) => d.nombre === s.nombre));
  const activos = distritos.filter((d) => d.activo).length;

  function elegir(s: DistritoConocido) {
    setElegido(s);
    setBusqueda(s.nombre);
    setLat(String(s.latitud));
    setLng(String(s.longitud));
  }

  async function agregar(e: React.FormEvent) {
    e.preventDefault();
    setEstado(null);
    try {
      const nuevo = await llamarApi<Distrito>(`/api/${marca}/distritos`, "POST", {
        nombre: busqueda.trim(),
        prioridad,
        latitud: numero(lat),
        longitud: numero(lng),
        notas: notas.trim() || null,
      });
      setDistritos((l) => [...l, nuevo].sort((a, b) => Number(b.activo) - Number(a.activo) || b.prioridad - a.prioridad || a.nombre.localeCompare(b.nombre, "es")));
      setBusqueda("");
      setElegido(null);
      setLat("");
      setLng("");
      setNotas("");
      setPrioridad(3);
      setEstado({ tipo: "ok", texto: `${nuevo.nombre} agregado.` });
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    }
  }

  return (
    <section aria-labelledby="titulo-publico" data-testid="ajustes-publico">
      <h2 id="titulo-publico" className="text-xl">
        Público
      </h2>
      <p className="mt-1 text-sm text-gris">
        Los distritos donde atiendes eventos. El contenido les habla a las familias y empresas de esos distritos, empezando por los de
        más prioridad.
      </p>
      {activos === 0 && (
        <p role="note" className="mt-3 rounded-lg bg-menta-claro p-2 text-sm" data-testid="sin-distritos">
          <span className="font-semibold">Agrega al menos un distrito.</span> Mientras no haya ninguno activo, el plan habla de Lima en general.
        </p>
      )}

      {distritos.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="text-gris">
                <th className="pb-1 font-semibold">Distrito</th>
                <th className="pb-1 font-semibold">Prioridad</th>
                <th className="pb-1 font-semibold">Latitud y longitud</th>
                <th className="pb-1 font-semibold">Notas</th>
                <th className="pb-1 font-semibold">Activo</th>
                <th className="pb-1" />
              </tr>
            </thead>
            <tbody>
              {distritos.map((d) => (
                <Fila
                  key={d.id}
                  marca={marca}
                  d={d}
                  onGuardado={(n) => setDistritos((l) => l.map((x) => (x.id === n.id ? n : x)))}
                  onQuitado={(id, desactivado) => {
                    setDistritos((l) => (desactivado ? l.map((x) => (x.id === id ? { ...x, activo: false } : x)) : l.filter((x) => x.id !== id)));
                    setEstado({ tipo: "ok", texto: desactivado ? "Lo usa una fecha clave: quedó desactivado." : "Distrito quitado." });
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form onSubmit={agregar} className="mt-4 grid gap-3 rounded-xl border-2 border-negro/15 p-3 sm:grid-cols-2" data-testid="agregar-distrito">
        <h3 className="text-sm sm:col-span-2">Agregar distrito</h3>
        <div className="relative">
          <label className="block text-sm">
            Distrito
            <input
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setElegido(null);
              }}
              placeholder="Escribe para buscar, por ejemplo Mira…"
              autoComplete="off"
              className={`${campo} mt-1 block w-full`}
            />
          </label>
          {sugerencias.length > 0 && (
            <ul role="listbox" aria-label="Distritos de Lima y Callao" className="absolute z-10 mt-1 w-full rounded-lg border-2 border-negro bg-white text-sm">
              {sugerencias.map((s) => (
                <li key={s.nombre} role="option" aria-selected={false}>
                  <button type="button" onClick={() => elegir(s)} className="block w-full px-2 py-1 text-left hover:bg-menta-claro">
                    {s.nombre} <span className="text-gris">· {s.provincia}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="text-sm">
          <span className="block">Prioridad</span>
          <Estrellas valor={prioridad} etiqueta="Prioridad del distrito nuevo" onCambio={setPrioridad} />
        </div>
        <label className="block text-sm">
          Latitud
          <input value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" className={`${campo} mt-1 block w-full`} />
        </label>
        <label className="block text-sm">
          Longitud
          <input value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" className={`${campo} mt-1 block w-full`} />
        </label>
        <label className="block text-sm sm:col-span-2">
          Notas (aniversario, ferias, tipo de eventos)
          <input value={notas} maxLength={500} onChange={(e) => setNotas(e.target.value)} className={`${campo} mt-1 block w-full`} />
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={busqueda.trim().length < 2} className="rounded-full bg-acento px-4 py-1.5 font-semibold text-sobre-acento disabled:opacity-60">
            Agregar distrito
          </button>
        </div>
      </form>
      {estado && (
        <p role={estado.tipo === "error" ? "alert" : "status"} className="mt-2 text-sm">
          {estado.texto}
        </p>
      )}
    </section>
  );
}
