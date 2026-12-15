"use client";

// HU-31: Ajustes › Voces. Una fila por voz (clave, descripción, proveedor, voz y estilo) con el
// botón Escuchar muestra y el selector de voz del proveedor. La muestra se pide al worker y se
// guarda en caché: la segunda vez suena al instante (CA1).

import { useEffect, useRef, useState } from "react";
import { llamarApi } from "@/lib/cliente";
import type { FilaVoz, Muestra, ProveedorVoz } from "@/lib/voces";

const NOMBRE_VOZ: Record<string, string> = { narradora: "Narradora", barista: "Barista", cliente: "Cliente" };
const campo = "w-full rounded-lg border-2 border-negro bg-white px-2 py-1.5 text-sm";
const boton = "rounded-full border-2 border-negro px-3 py-1.5 text-sm font-semibold disabled:opacity-50";
const ESPERA_MS = 1000;
const ESPERA_MAX_MS = 120_000;

function FilaDeVoz({ marca, inicial, proveedores }: { marca: string; inicial: FilaVoz; proveedores: ProveedorVoz[] }) {
  const [v, setV] = useState(inicial);
  const [proveedor, setProveedor] = useState(inicial.proveedor);
  const [vozId, setVozId] = useState(inicial.voz_id);
  const [estilo, setEstilo] = useState(inicial.estilo ?? "");
  const [estado, setEstado] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [muestra, setMuestra] = useState<Muestra>(inicial.muestra);
  const [ocupado, setOcupado] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const nombre = NOMBRE_VOZ[v.clave] ?? v.clave;
  const elegido = proveedores.find((p) => p.clave === proveedor);
  const cambiado = proveedor !== v.proveedor || vozId.trim() !== v.voz_id || (estilo.trim() || null) !== v.estilo;

  // Mientras se genera, se pregunta cada segundo; al llegar, suena.
  useEffect(() => {
    if (muestra.estado !== "generando") return;
    const desde = Date.now();
    const t = setInterval(async () => {
      try {
        const m = await llamarApi<Muestra>(`/api/${marca}/voces/${v.clave}/muestra`, "GET");
        if (m.estado !== "generando" || Date.now() - desde > ESPERA_MAX_MS) setMuestra(m);
      } catch (e) {
        setMuestra({ estado: "error", url: null, error: (e as Error).message });
      }
    }, ESPERA_MS);
    return () => clearInterval(t);
  }, [muestra.estado, marca, v.clave]);

  useEffect(() => {
    if (muestra.estado === "ok" && muestra.url && audio.current) void audio.current.play().catch(() => {});
  }, [muestra]);

  async function guardar() {
    setOcupado(true);
    setEstado(null);
    try {
      const nueva = await llamarApi<FilaVoz>(`/api/${marca}/voces/${v.clave}`, "PATCH", { proveedor, voz_id: vozId, estilo });
      setV(nueva);
      setVozId(nueva.voz_id);
      setEstilo(nueva.estilo ?? "");
      setMuestra(nueva.muestra);
      setEstado({ tipo: "ok", texto: "Guardado. El siguiente video ya usa esta voz." });
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  async function escuchar() {
    if (muestra.estado === "ok" && muestra.url && audio.current) {
      audio.current.currentTime = 0;
      void audio.current.play().catch(() => {});
      return;
    }
    setOcupado(true);
    try {
      setMuestra(await llamarApi<Muestra>(`/api/${marca}/voces/${v.clave}/muestra`, "POST"));
    } catch (e) {
      setMuestra({ estado: "error", url: null, error: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <li data-testid={`voz-${v.clave}`} className="grid gap-3 rounded-xl border-2 border-negro p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-lg">{nombre}</h3>
        <span className="text-sm text-gris">{v.descripcion}</span>
        <button type="button" className={`${boton} ml-auto`} onClick={escuchar} disabled={ocupado || muestra.estado === "generando" || cambiado}>
          {muestra.estado === "generando" ? "Generando muestra…" : "Escuchar muestra"}
        </button>
      </div>
      {cambiado && <p className="text-sm text-gris">Guarda el cambio para escuchar la nueva voz.</p>}
      {muestra.url && <audio ref={audio} src={muestra.url} controls preload="none" className="w-full" aria-label={`Muestra de ${nombre}`} />}
      {muestra.estado === "error" && (
        <p role="alert" className="text-sm">
          No se pudo generar la muestra: {muestra.error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Proveedor
          <select aria-label={`Proveedor de ${nombre}`} className={`mt-1 ${campo}`} value={proveedor} disabled={ocupado} onChange={(e) => setProveedor(e.target.value)}>
            {proveedores.map((p) => (
              <option key={p.clave} value={p.clave}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Voz del proveedor
          <input
            aria-label={`Voz de ${nombre}`}
            className={`mt-1 ${campo}`}
            value={vozId}
            list={`voces-${v.clave}`}
            maxLength={100}
            disabled={ocupado}
            placeholder={proveedor === "elevenlabs" ? "ID de la voz en ElevenLabs" : "Elige o escribe"}
            onChange={(e) => setVozId(e.target.value)}
          />
          <datalist id={`voces-${v.clave}`}>
            {(elegido?.sugeridas ?? []).map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
      </div>
      {elegido?.falta && <p className="text-sm text-gris">{elegido.falta}</p>}
      <label className="text-sm font-semibold">
        Estilo
        <textarea
          aria-label={`Estilo de ${nombre}`}
          className={`mt-1 ${campo}`}
          rows={2}
          maxLength={300}
          value={estilo}
          disabled={ocupado}
          onChange={(e) => setEstilo(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={`${boton} bg-acento text-sobre-acento`} onClick={guardar} disabled={ocupado || !cambiado}>
          Guardar voz
        </button>
        <span className="text-sm text-gris">Idioma: {v.idioma}</span>
        {estado && (
          <p role={estado.tipo === "error" ? "alert" : "status"} className="text-sm">
            {estado.texto}
          </p>
        )}
      </div>
    </li>
  );
}

export function Voces({ marca, voces, proveedores }: { marca: string; voces: FilaVoz[]; proveedores: ProveedorVoz[] }) {
  return (
    <section aria-labelledby="titulo-voces">
      <h2 id="titulo-voces" className="text-2xl">
        Voces
      </h2>
      <p className="mt-1 text-sm text-gris">
        Las voces de tus videos. La muestra dice una frase de Markana y cuenta en el gasto de voz del mes; la segunda vez suena al instante.
      </p>
      <ul className="mt-4 grid gap-4">
        {voces.map((v) => (
          <FilaDeVoz key={v.clave} marca={marca} inicial={v} proveedores={proveedores} />
        ))}
      </ul>
    </section>
  );
}
