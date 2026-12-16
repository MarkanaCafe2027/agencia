"use client";

// D172: «Grabar mi voz». Cada línea del guion de un video con su texto para leerlo, el botón para
// grabar con el micrófono (o subir un audio que ya tengas) y la grabación para escucharla. Con
// todas las líneas grabadas, «Montar con mi voz» arma el video con tu voz en lugar de la de IA.

import { useEffect, useRef, useState } from "react";
import type { LineaParaGrabar } from "@/lib/medios-pieza";

const NOMBRE_VOZ: Record<string, string> = { narradora: "Narradora", barista: "Barista", cliente: "Cliente" };
const boton = "rounded-full border-2 border-negro px-3 py-1.5 text-sm font-semibold disabled:opacity-50";
/** Una línea dura unos segundos: con 30 se corta sola por si quedó grabando. */
const MAX_SEGUNDOS = 30;

/** El formato que graba este navegador: webm (Chrome, Firefox) o mp4 (Safari). */
function formatoDeGrabacion(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

async function subir(marca: string, piezaId: string, linea: number, audio: Blob): Promise<void> {
  const r = await fetch(`/api/${marca}/piezas/${piezaId}/voz/${linea}`, {
    method: "PUT",
    headers: { "content-type": audio.type || "application/octet-stream" },
    body: audio,
  });
  if (!r.ok) {
    const datos = await r.json().catch(() => null);
    throw new Error(datos?.error?.mensaje ?? `No se pudo guardar la grabación (${r.status}).`);
  }
}

function LineaParaGrabarFila({
  marca,
  piezaId,
  l,
  puedeGrabar,
  alCambiar,
}: {
  marca: string;
  piezaId: string;
  l: LineaParaGrabar;
  puedeGrabar: boolean;
  alCambiar: () => Promise<void>;
}) {
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [nueva, setNueva] = useState<{ blob: Blob; url: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const grabadora = useRef<MediaRecorder | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!grabando) return;
    const t = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [grabando]);

  useEffect(() => {
    if (grabando && segundos >= MAX_SEGUNDOS) grabadora.current?.stop();
  }, [grabando, segundos]);

  useEffect(() => () => {
    if (nueva) URL.revokeObjectURL(nueva.url);
  }, [nueva]);

  async function empezar() {
    setError(null);
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const tipo = formatoDeGrabacion();
      const g = new MediaRecorder(flujo, tipo ? { mimeType: tipo } : undefined);
      const partes: Blob[] = [];
      g.ondataavailable = (e) => e.data.size && partes.push(e.data);
      g.onstop = () => {
        flujo.getTracks().forEach((p) => p.stop());
        const blob = new Blob(partes, { type: (g.mimeType || tipo || "audio/webm").split(";")[0] });
        setNueva({ blob, url: URL.createObjectURL(blob) });
        setGrabando(false);
      };
      grabadora.current = g;
      setSegundos(0);
      g.start();
      setGrabando(true);
    } catch {
      setError("No pude usar el micrófono. Revisa el permiso del navegador o sube un audio.");
    }
  }

  async function guardar(audio: Blob) {
    setOcupado(true);
    setError(null);
    try {
      await subir(marca, piezaId, l.linea, audio);
      setNueva(null);
      await alCambiar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function borrar() {
    setOcupado(true);
    setError(null);
    try {
      const r = await fetch(`/api/${marca}/piezas/${piezaId}/voz/${l.linea}`, { method: "DELETE" });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error?.mensaje ?? "No se pudo borrar.");
      await alCambiar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <li data-testid="linea-grabar" data-grabada={l.grabacion ? "si" : "no"} className="grid gap-2 rounded-lg border-2 border-negro p-3">
      <p className="text-sm">
        <span className="font-semibold">
          {l.linea + 1}. {NOMBRE_VOZ[l.voz] ?? (l.voz || "Voz")}
        </span>
        {l.grabacion ? <span className="ml-2 rounded-full bg-acento px-2 text-xs font-semibold text-sobre-acento">Grabada</span> : <span className="ml-2 text-xs text-gris">Sin grabar</span>}
      </p>
      <p className="text-lg leading-snug">«{l.texto}»</p>

      {l.grabacion && !nueva && <audio src={l.grabacion.url} controls preload="none" className="w-full" aria-label={`Tu grabación de la línea ${l.linea + 1}`} />}
      {nueva && <audio src={nueva.url} controls className="w-full" aria-label={`Grabación nueva de la línea ${l.linea + 1}`} />}

      <div className="flex flex-wrap items-center gap-2">
        {grabando ? (
          <>
            <button type="button" className={`${boton} bg-negro text-white`} onClick={() => grabadora.current?.stop()}>
              Detener
            </button>
            <span className="text-sm font-semibold" aria-live="polite">
              Grabando… {segundos} s
            </span>
          </>
        ) : nueva ? (
          <>
            <button type="button" className={`${boton} bg-acento text-sobre-acento`} onClick={() => guardar(nueva.blob)} disabled={ocupado}>
              Guardar grabación
            </button>
            <button type="button" className={boton} onClick={() => setNueva(null)} disabled={ocupado}>
              Descartar
            </button>
          </>
        ) : (
          <>
            {puedeGrabar && (
              <button type="button" className={boton} onClick={empezar} disabled={ocupado}>
                {l.grabacion ? "Grabar de nuevo" : "Grabar"}
              </button>
            )}
            <button type="button" className={boton} onClick={() => archivo.current?.click()} disabled={ocupado}>
              Subir audio
            </button>
            <input
              ref={archivo}
              type="file"
              accept="audio/*"
              className="hidden"
              aria-label={`Subir audio de la línea ${l.linea + 1}`}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void guardar(f);
              }}
            />
            {l.grabacion && (
              <button type="button" className={boton} onClick={borrar} disabled={ocupado}>
                Borrar
              </button>
            )}
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold">
          {error}
        </p>
      )}
    </li>
  );
}

export function GrabarMiVoz({
  marca,
  piezaId,
  lineas,
  completas,
  puedeMontar,
  montando,
  alCambiar,
  montar,
}: {
  marca: string;
  piezaId: string;
  lineas: LineaParaGrabar[];
  completas: boolean;
  puedeMontar: boolean;
  montando: boolean;
  alCambiar: () => Promise<void>;
  montar: () => void;
}) {
  const [puedeGrabar, setPuedeGrabar] = useState(false);
  useEffect(() => setPuedeGrabar(typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && !!formatoDeGrabacion()), []);
  const faltan = lineas.filter((l) => !l.grabacion).length;

  return (
    <section className="mt-4 grid gap-3" data-testid="grabar-mi-voz" aria-labelledby={`grabar-${piezaId}`}>
      <h4 id={`grabar-${piezaId}`} className="text-sm font-semibold">
        Grabar mi voz
      </h4>
      <p className="text-sm text-gris">
        Lee cada línea con calma, en un lugar sin ruido. Puedes grabar desde aquí o subir un audio que ya tengas. Cuando estén todas, monta el video con tu voz.
      </p>
      <ol className="grid gap-2">
        {lineas.map((l) => (
          <LineaParaGrabarFila key={l.linea} marca={marca} piezaId={piezaId} l={l} puedeGrabar={puedeGrabar} alCambiar={alCambiar} />
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={`${boton} bg-acento text-sobre-acento`} onClick={montar} disabled={!completas || !puedeMontar || montando}>
          Montar con mi voz
        </button>
        <span className="text-sm text-gris" aria-live="polite">
          {completas ? "Todas las líneas están grabadas." : `Falta grabar ${faltan} de ${lineas.length} ${lineas.length === 1 ? "línea" : "líneas"}.`}
        </span>
      </div>
    </section>
  );
}
