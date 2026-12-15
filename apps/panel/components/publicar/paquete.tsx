"use client";

// HU-25: un paquete para publicar a mano. Vista previa, Descargar (archivo con el nombre
// markana_AAAAMMDD_HHMM_red.ext), Copiar texto (con hashtags; Google Business sin ellos) y
// «Ya lo publiqué» con el enlace opcional.

import { SENAL_ESTADO } from "@agencia/estilo";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { llamarApi } from "@/lib/cliente";
import type { Paquete } from "@/lib/paquetes";
import { NOMBRE_RED } from "@/lib/redes";

const boton = "inline-flex items-center justify-center rounded-full border-2 px-4 py-2 font-semibold leading-6 disabled:opacity-50";
const AMBAR = SENAL_ESTADO.ambar; // señal de estado (D47), siempre con la palabra «Vencido» al lado

export function TarjetaPaquete({ marca, paquete, hora, abierto }: { marca: string; paquete: Paquete; hora: string; abierto: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLElement>(null);
  const [copiado, setCopiado] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [enlace, setEnlace] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const descarga = `/api/${marca}/paquetes/${paquete.id}/descarga`;

  useEffect(() => {
    if (abierto) ref.current?.scrollIntoView({ block: "center" });
  }, [abierto]);

  async function copiar() {
    setError(null);
    try {
      await navigator.clipboard.writeText(paquete.texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setError("No pude copiar. Selecciona el texto y cópialo a mano.");
    }
  }

  async function yaLoPublique(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError(null);
    try {
      await llamarApi(`/api/${marca}/piezas/${paquete.id}/publicada-manual`, "POST", { enlace: enlace.trim() || undefined });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setOcupado(false);
    }
  }

  const red = NOMBRE_RED[paquete.red] ?? paquete.red;
  return (
    <article
      ref={ref}
      data-testid="paquete"
      data-id={paquete.id}
      data-vencido={paquete.vencido}
      className={`grid gap-4 rounded-2xl border-2 bg-white p-4 sm:grid-cols-[180px_1fr] ${abierto ? "border-acento" : "border-negro/20"}`}
      style={paquete.vencido ? { borderColor: AMBAR, borderLeftWidth: 8 } : undefined}
    >
      <div className="flex aspect-[9/16] max-h-80 items-center justify-center overflow-hidden rounded-xl bg-menta-claro sm:max-h-none">
        {!paquete.archivo ? (
          <p className="p-3 text-center text-sm text-gris">Sin imagen ni video todavía</p>
        ) : paquete.es_video ? (
          <video src={`${descarga}?ver=1`} controls muted playsInline preload="metadata" className="h-full w-full object-contain" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- archivo privado servido por la API
          <img src={`${descarga}?ver=1`} alt={`Vista previa para ${red}`} className="h-full w-full object-contain" />
        )}
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl">{red}</h2>
          <span className="text-sm text-gris">{paquete.handle}</span>
          {paquete.vencido && (
            <span data-testid="vencido" className="flex items-center gap-1 rounded-full border-2 px-2 text-xs font-semibold" style={{ borderColor: AMBAR }}>
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: AMBAR }} />
              Vencido
            </span>
          )}
        </div>
        <p className="mt-1 font-semibold tabular-nums" data-testid="hora-paquete">
          {hora}
        </p>
        <p className="text-sm text-gris">
          {paquete.formato} · {paquete.motivo}
        </p>

        <p data-testid="texto-paquete" className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-menta-claro/60 p-3 text-sm">
          {paquete.texto || "Sin texto"}
        </p>
        {paquete.red === "google_business" && <p className="mt-1 text-xs text-gris">En Google Business el texto va sin hashtags.</p>}

        <div className="mt-3 flex flex-wrap gap-2">
          {paquete.archivo && paquete.nombre_archivo ? (
            <a href={descarga} download={paquete.nombre_archivo} className={`${boton} border-acento bg-acento text-sobre-acento`}>
              Descargar
            </a>
          ) : (
            <button type="button" disabled className={`${boton} border-acento bg-acento text-sobre-acento`}>
              Descargar
            </button>
          )}
          <button type="button" onClick={copiar} disabled={!paquete.texto} className={`${boton} border-negro`}>
            {copiado ? "¡Copiado!" : "Copiar texto"}
          </button>
          {!publicando && (
            <button type="button" onClick={() => setPublicando(true)} className={`${boton} border-negro`}>
              Ya lo publiqué
            </button>
          )}
        </div>
        {paquete.nombre_archivo && <p className="mt-1 break-all text-xs text-gris">{paquete.nombre_archivo}</p>}

        {publicando && (
          <form onSubmit={yaLoPublique} className="mt-3 grid gap-2 rounded-xl border-2 border-negro/20 p-3">
            <label className="grid gap-1 text-sm">
              <span className="font-semibold">Enlace de la publicación (opcional)</span>
              <input
                type="url"
                inputMode="url"
                value={enlace}
                onChange={(e) => setEnlace(e.target.value)}
                placeholder="https://"
                className="rounded-lg border-2 border-negro px-2 py-1.5"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={ocupado} className={`${boton} border-acento bg-acento text-sobre-acento`}>
                Marcar como publicada
              </button>
              <button type="button" disabled={ocupado} onClick={() => setPublicando(false)} className={`${boton} border-negro`}>
                Cancelar
              </button>
            </div>
          </form>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm font-semibold">
            {error}
          </p>
        )}
      </div>
    </article>
  );
}
