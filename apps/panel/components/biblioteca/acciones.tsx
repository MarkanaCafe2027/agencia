"use client";

// HU-22: acciones del elemento abierto. «Usar en una pieza nueva» abre el formulario de HU-21;
// «Archivar» lo saca de lo que reciben los agentes sin borrar el archivo.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente";
import { CamposTalCual, pedidoTalCual, talCualInicial, type ValorTalCual } from "./tal-cual";

export function AccionesElemento({ marca, id, archivada, redes }: { marca: string; id: string; archivada: boolean; redes: string[] }) {
  const router = useRouter();
  const [usando, setUsando] = useState(false);
  const [valor, setValor] = useState<ValorTalCual>(() => talCualInicial());
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ texto: string; error: boolean } | null>(null);

  async function hacer(accion: () => Promise<string>) {
    setOcupado(true);
    setMensaje(null);
    try {
      setMensaje({ texto: await accion(), error: false });
      router.refresh();
    } catch (e) {
      setMensaje({ texto: e instanceof Error ? e.message : "Algo falló.", error: true });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="grid gap-3" data-testid="acciones-elemento">
      <div className="flex flex-wrap gap-2">
        {!archivada && (
          <button
            type="button"
            onClick={() => setUsando((u) => !u)}
            aria-expanded={usando}
            disabled={!redes.length}
            className="rounded-full bg-acento px-4 py-2 text-sm font-semibold text-sobre-acento disabled:opacity-50"
          >
            Usar en una pieza nueva
          </button>
        )}
        <button
          type="button"
          disabled={ocupado}
          onClick={() =>
            hacer(async () => {
              await llamarApi(`/api/${marca}/biblioteca/${id}`, "PATCH", { archivada: !archivada });
              setUsando(false);
              return archivada ? "Listo: los agentes vuelven a tenerla en cuenta." : "Archivada: los agentes ya no la reciben. El archivo sigue guardado.";
            })
          }
          className="rounded-full border-2 border-negro px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {archivada ? "Desarchivar" : "Archivar"}
        </button>
      </div>
      {!redes.length && !archivada && <p className="text-sm text-gris">Para usarla en una pieza necesitas una cuenta activa en Ajustes.</p>}

      {usando && (
        <form
          aria-label="Usar en una pieza nueva"
          className="grid gap-3 rounded-xl border-2 border-negro p-3"
          onSubmit={(e) => {
            e.preventDefault();
            hacer(async () => {
              await llamarApi(`/api/${marca}/biblioteca/${id}/usar`, "POST", pedidoTalCual(valor));
              setUsando(false);
              return "Pedido enviado. Te aviso en la campana cuando la pieza esté en Semana.";
            });
          }}
        >
          <p className="text-sm">Se publica tal cual, con un texto nuevo del Copywriter.</p>
          <CamposTalCual valor={valor} cambiar={setValor} redes={redes} />
          <button type="submit" disabled={ocupado} className="justify-self-start rounded-full bg-negro px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            Crear la pieza
          </button>
        </form>
      )}

      {mensaje && (
        <p role={mensaje.error ? "alert" : "status"} className="text-sm font-semibold">
          {mensaje.texto}
        </p>
      )}
    </div>
  );
}
