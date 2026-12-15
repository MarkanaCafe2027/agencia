"use client";

// Botones de una pieza: Aprobar (pide hora nueva si la suya ya pasó, HU-08), Volver a borrador,
// Descartar con motivo opcional y Recuperar (HU-11). Editar abre el editor (HU-10).
// Con error de publicación: Reintentar y Pasar a paquete (HU-24). Pedir alternativas con un
// comentario y, cuando llegan, Ver alternativas para elegir (HU-12 y HU-13).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente";
import { desdeLocalLima, localLima } from "@/lib/hora";
import type { DetallePieza } from "@/lib/piezas";
import type { ReglasEstilo } from "@agencia/estilo";
import { EditorPieza } from "./editor";
import { PedirAlternativas } from "./pedir-alternativas";

const MEDIA_HORA = 30 * 60 * 1000;

type Modo = "nada" | "hora" | "descartar" | "editar" | "alternativas";

export function AccionesPieza({ marca, pieza, reglas }: { marca: string; pieza: DetallePieza; reglas: ReglasEstilo }) {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>("nada");
  const [hora, setHora] = useState("");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const base = `/api/${marca}/piezas/${pieza.id}`;

  async function hacer(ruta: string, cuerpo?: unknown) {
    setOcupado(true);
    setError(null);
    try {
      await llamarApi(`${base}/${ruta}`, "POST", cuerpo ?? {});
      setModo("nada");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  function pulsarAprobar() {
    const vencida = !pieza.programada_para || new Date(pieza.programada_para).getTime() <= Date.now();
    if (vencida) {
      setHora(localLima(new Date(Date.now() + MEDIA_HORA)));
      setModo("hora");
    } else hacer("aprobar");
  }

  function aprobarConHora() {
    const d = desdeLocalLima(hora);
    if (!d) return setError("Elige una fecha y hora.");
    hacer("aprobar", { programada_para: d.toISOString() });
  }

  if (modo === "editar") {
    return (
      <EditorPieza
        marca={marca}
        pieza={pieza}
        reglas={reglas}
        alTerminar={() => {
          setModo("nada");
          router.refresh();
        }}
      />
    );
  }

  const boton = "rounded-full px-4 py-2 font-semibold disabled:opacity-50";
  return (
    <div className="space-y-3" data-testid="acciones-pieza">
      {pieza.alternativas_pendientes > 0 && (
        <Link
          href={`/${marca}/pieza/${pieza.id}/alternativas`}
          data-testid="ver-alternativas"
          className="block rounded-xl bg-menta-claro p-3 text-sm font-semibold underline"
        >
          Llegaron {pieza.alternativas_pendientes} {pieza.alternativas_pendientes === 1 ? "alternativa" : "alternativas"}: compáralas y elige
        </Link>
      )}
      <div className="flex flex-wrap gap-2">
        {pieza.acciones.aprobar && (
          <button type="button" disabled={ocupado} onClick={pulsarAprobar} className={`${boton} bg-acento text-sobre-acento`}>
            Aprobar
          </button>
        )}
        {pieza.acciones.editar && (
          <button type="button" disabled={ocupado} onClick={() => setModo("editar")} className={`${boton} border-2 border-negro`}>
            Editar
          </button>
        )}
        {pieza.acciones.pedir_alternativas && (
          <button type="button" disabled={ocupado} onClick={() => setModo("alternativas")} className={`${boton} border-2 border-negro`}>
            Pedir alternativas
          </button>
        )}
        {pieza.acciones.volver_a_borrador && (
          <button type="button" disabled={ocupado} onClick={() => hacer("volver-a-borrador")} className={`${boton} border-2 border-negro`}>
            Volver a borrador
          </button>
        )}
        {pieza.acciones.descartar && (
          <button type="button" disabled={ocupado} onClick={() => setModo("descartar")} className={`${boton} border-2 border-negro`}>
            Descartar
          </button>
        )}
        {pieza.acciones.reintentar && (
          <button type="button" disabled={ocupado} onClick={() => hacer("reintentar")} className={`${boton} bg-acento text-sobre-acento`}>
            Reintentar
          </button>
        )}
        {pieza.acciones.a_paquete && (
          <button type="button" disabled={ocupado} onClick={() => hacer("a-paquete")} className={`${boton} border-2 border-negro`}>
            Pasar a paquete
          </button>
        )}
        {pieza.acciones.recuperar && (
          <button type="button" disabled={ocupado} onClick={() => hacer("recuperar")} className={`${boton} border-2 border-negro`}>
            Recuperar
          </button>
        )}
      </div>

      {modo === "alternativas" && (
        <PedirAlternativas
          marca={marca}
          piezaId={pieza.id}
          alCerrar={() => setModo("nada")}
          alEditar={() => setModo(pieza.acciones.editar ? "editar" : "nada")}
        />
      )}

      {modo === "hora" && (
        <div className="rounded-xl bg-menta-claro p-3 text-sm" data-testid="pedir-hora">
          <label className="block font-semibold" htmlFor="hora-nueva">
            La hora de esta pieza ya pasó. ¿Cuándo se publica?
          </label>
          <input
            id="hora-nueva"
            type="datetime-local"
            value={hora}
            onChange={(e) => setHora(e.target.value)}
            className="mt-2 rounded-lg border-2 border-negro bg-white px-2 py-1"
          />
          <span className="ml-2 text-gris">hora de Lima</span>
          <div className="mt-2 flex gap-2">
            <button type="button" disabled={ocupado} onClick={aprobarConHora} className={`${boton} bg-negro text-white`}>
              Aprobar con esta hora
            </button>
            <button type="button" onClick={() => setModo("nada")} className={`${boton} border-2 border-negro`}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {modo === "descartar" && (
        <div className="rounded-xl bg-menta-claro p-3 text-sm" data-testid="descartar">
          <label className="block font-semibold" htmlFor="motivo">
            ¿Por qué la descartas? (opcional, ayuda a la agencia a aprender)
          </label>
          <textarea
            id="motivo"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            maxLength={1000}
            rows={3}
            className="mt-2 w-full rounded-lg border-2 border-negro bg-white p-2"
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={ocupado}
              onClick={() => hacer("descartar", motivo.trim() ? { motivo } : {})}
              className={`${boton} bg-negro text-white`}
            >
              Descartar pieza
            </button>
            <button type="button" onClick={() => setModo("nada")} className={`${boton} border-2 border-negro`}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}
