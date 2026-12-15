"use client";

// HU-10: editar texto, hashtags (chips), red y hora, con la revisión de estilo en vivo
// (la misma de packages/estilo que usan el worker y la API).

import { contarEmojis, contarExclamaciones, revisarTexto, SENAL_ESTADO, type ReglasEstilo } from "@agencia/estilo";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente";
import { avisoFormato } from "@/lib/combinacion";
import { desdeLocalLima, localLima } from "@/lib/hora";
import type { DetallePieza } from "@/lib/piezas";
import { NOMBRE_RED } from "@/lib/redes";

export function EditorPieza({
  marca,
  pieza,
  reglas,
  alTerminar,
}: {
  marca: string;
  pieza: DetallePieza;
  reglas: ReglasEstilo;
  alTerminar: () => void;
}) {
  const [texto, setTexto] = useState(pieza.cuerpo);
  const [hashtags, setHashtags] = useState<string[]>(pieza.hashtags);
  const [nuevo, setNuevo] = useState("");
  const [red, setRed] = useState(pieza.red);
  const horaInicial = pieza.programada_para ? localLima(new Date(pieza.programada_para)) : "";
  const [hora, setHora] = useState(horaInicial);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const limite = red === "google_business" ? 1500 : 2200;
  // HU-07 CA5: cambiar la red no rehace el medio; si no encaja, avisa (la red nueva igual se guarda).
  const avisoRed = red !== pieza.red ? avisoFormato(pieza.formato, pieza.combinacion, red) : null;
  const largo = (hashtags.length ? `${texto.trim()}\n\n${hashtags.join(" ")}` : texto.trim()).length;
  const completo = [texto, ...hashtags].join(" ");
  const fallos = revisarTexto(texto, hashtags, reglas);

  function agregarHashtag() {
    const h = nuevo.trim().replace(/^#?/, "#").replace(/\s+/g, "");
    if (h.length > 1 && !hashtags.some((x) => x.toLowerCase() === h.toLowerCase())) setHashtags([...hashtags, h]);
    setNuevo("");
  }

  async function guardar() {
    const cambios: Record<string, unknown> = {};
    if (texto !== pieza.cuerpo) cambios.texto = texto;
    if (hashtags.join(" ") !== pieza.hashtags.join(" ")) cambios.hashtags = hashtags;
    if (red !== pieza.red) cambios.red = red;
    if (hora !== horaInicial) {
      const d = desdeLocalLima(hora);
      if (!d) return setError("Elige una fecha y hora.");
      cambios.programada_para = d.toISOString();
    }
    if (!Object.keys(cambios).length) return alTerminar();
    setOcupado(true);
    setError(null);
    try {
      await llamarApi(`/api/${marca}/piezas/${pieza.id}`, "PATCH", cambios);
      alTerminar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const contador = (valor: number, max: number, nombre: string) => (
    <span className={valor > max ? "font-bold" : "text-gris"}>
      {nombre} {valor}/{max}
      {valor > max ? " ⚠️" : ""}
    </span>
  );

  return (
    <form
      className="space-y-3 text-sm"
      data-testid="editor-pieza"
      onSubmit={(e) => {
        e.preventDefault();
        guardar();
      }}
    >
      <label className="block">
        <span className="font-semibold">Texto</span>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={7}
          className="mt-1 w-full rounded-lg border-2 border-negro p-2"
        />
      </label>
      <div className="flex flex-wrap gap-x-4 gap-y-1" data-testid="contadores">
        {contador(largo, limite, "Caracteres")}
        {contador(contarEmojis(completo), reglas.maxEmojis, "Emojis")}
        {contador(hashtags.length, reglas.maxHashtags, "Hashtags")}
        {contador(contarExclamaciones(completo), reglas.maxExclamaciones, "Exclamaciones")}
      </div>

      <fieldset>
        <legend className="font-semibold">Hashtags</legend>
        <ul className="mt-1 flex flex-wrap gap-1">
          {hashtags.map((h) => (
            <li key={h} className="flex items-center gap-1 rounded-full bg-menta-claro px-3 py-1">
              {h}
              <button type="button" aria-label={`Quitar ${h}`} onClick={() => setHashtags(hashtags.filter((x) => x !== h))}>
                ×
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-1 flex gap-2">
          <input
            value={nuevo}
            onChange={(e) => setNuevo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                agregarHashtag();
              }
            }}
            placeholder="#MarkanaCafe"
            aria-label="Nuevo hashtag"
            className="w-48 rounded-lg border-2 border-negro px-2 py-1"
          />
          <button type="button" onClick={agregarHashtag} className="rounded-full border-2 border-negro px-3">
            Agregar
          </button>
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-4">
        <label className="block">
          <span className="font-semibold">Red</span>
          <select
            value={red}
            onChange={(e) => setRed(e.target.value)}
            className="mt-1 block rounded-lg border-2 border-negro bg-white px-2 py-1"
          >
            {[...new Set([pieza.red, ...pieza.redes_activas.map((r) => r.red)])].map((r) => (
              <option key={r} value={r}>
                {NOMBRE_RED[r] ?? r}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="font-semibold">Fecha y hora (Lima)</span>
          <input
            type="datetime-local"
            value={hora}
            onChange={(e) => setHora(e.target.value)}
            className="mt-1 block rounded-lg border-2 border-negro px-2 py-1"
          />
        </label>
      </div>

      {avisoRed && (
        <p role="note" data-testid="aviso-formato-editor" className="rounded-lg border-2 p-2" style={{ borderColor: SENAL_ESTADO.ambar }}>
          <span className="font-semibold">El formato no encaja:</span> {avisoRed}
        </p>
      )}
      {fallos.length > 0 && (
        <ul className="rounded-lg bg-menta-claro p-2" data-testid="fallos-estilo">
          {fallos.map((f) => (
            <li key={f.mensaje}>⚠️ {f.mensaje}</li>
          ))}
        </ul>
      )}
      {pieza.estado === "aprobada" && (
        <p className="text-gris">Si cambias el texto o la red, la pieza vuelve a borrador. Si solo cambias la hora, sigue aprobada.</p>
      )}
      {error && (
        <p role="alert" className="font-semibold">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={ocupado} className="rounded-full bg-negro px-4 py-2 font-semibold text-white disabled:opacity-50">
          Guardar
        </button>
        <button type="button" onClick={alTerminar} className="rounded-full border-2 border-negro px-4 py-2">
          Cancelar
        </button>
      </div>
    </form>
  );
}
