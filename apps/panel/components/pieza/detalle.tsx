// Detalle de una pieza (servidor): cuenta de destino bien visible, texto, arte o guion,
// alertas de estilo, historial y acciones.

import { SENAL_ESTADO } from "@agencia/estilo";
import type { ReglasEstilo } from "@agencia/estilo";
import { ESTADO_UI } from "@/lib/estados";
import { fechaHoraLarga } from "@/lib/formato";
import type { DetallePieza as Datos } from "@/lib/piezas";
import { NOMBRE_RED } from "@/lib/redes";
import { AccionesPieza } from "./acciones";
import { MediosDePieza } from "./medios";

const ACCION: Record<string, string> = {
  aprobar: "Aprobada",
  editar: "Editada",
  descartar: "Descartada",
  recuperar: "Recuperada",
  volver_a_borrador: "Volvió a borrador",
  rechazar: "Rechazada",
  pedir_version: "Pidió otra versión",
  reintentar: "Reintentar publicación",
  a_paquete: "Pasó a paquete",
  publicada_manual: "Publicada a mano",
};

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="text-sm">{titulo}</h3>
      <div className="mt-1 text-sm">{children}</div>
    </section>
  );
}

function jsonLegible(valor: string): string {
  try {
    return JSON.stringify(JSON.parse(valor), null, 2);
  } catch {
    return valor;
  }
}

export function DetallePieza({ marca, pieza, reglas }: { marca: string; pieza: Datos; reglas: ReglasEstilo }) {
  const e = ESTADO_UI[pieza.estado] ?? ESTADO_UI.borrador;
  return (
    <article data-testid="detalle-pieza" data-estado={pieza.estado}>
      <p className="inline-block rounded-full bg-negro px-3 py-1 text-sm font-semibold text-white" data-testid="cuenta-destino">
        {NOMBRE_RED[pieza.red] ?? pieza.red} · {pieza.handle}
      </p>
      <h2 className="mt-3 text-xl">{pieza.formato}</h2>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
        <span className="flex items-center gap-1" data-testid="estado-pieza">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: e.color }} />
          {e.etiqueta}
        </span>
        {pieza.programada_para && <span className="text-gris">· {fechaHoraLarga(pieza.programada_para)}</span>}
        <span className="text-gris">· {pieza.publica_auto && !pieza.manual ? "se publica sola" : "publicación manual"}</span>
      </p>

      {pieza.error && (
        <p role="note" data-testid="error-publicacion" className="mt-3 rounded-lg border-2 p-2 text-sm" style={{ borderColor: SENAL_ESTADO.rojo }}>
          <span className="font-semibold">No se pudo publicar:</span> {pieza.error}
        </p>
      )}
      {pieza.estado === "aprobada" && !(pieza.publica_auto && !pieza.manual) && (
        <p className="mt-3 text-sm">
          <a href={`/${marca}/publicar?pieza=${pieza.id}`} className="font-semibold underline" data-testid="ir-a-publicar">
            Ver el paquete en Publicar
          </a>
        </p>
      )}
      {pieza.enlace && (
        <p className="mt-3 text-sm">
          <a href={pieza.enlace} target="_blank" rel="noopener noreferrer" className="font-semibold underline" data-testid="enlace-publicacion">
            Ver la publicación
          </a>
        </p>
      )}

      {pieza.alertas.length > 0 && (
        <ul className="mt-3 rounded-lg bg-menta-claro p-2 text-sm" data-testid="alertas">
          {pieza.alertas.map((a) => (
            <li key={a}>⚠️ {a}</li>
          ))}
        </ul>
      )}

      <MediosDePieza key={pieza.id} marca={marca} piezaId={pieza.id} />

      <div className="mt-4">
        <AccionesPieza marca={marca} pieza={pieza} reglas={reglas} />
      </div>

      <Bloque titulo="Texto">
        <p className="whitespace-pre-wrap" data-testid="texto-pieza">
          {pieza.texto || "Sin texto"}
        </p>
      </Bloque>
      {pieza.idea && (
        <Bloque titulo="Idea">
          <p>{pieza.idea}</p>
        </Bloque>
      )}
      {pieza.prompt_imagen && (
        <Bloque titulo="Arte">
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-menta-claro p-2 text-xs">{jsonLegible(pieza.prompt_imagen)}</pre>
        </Bloque>
      )}
      {pieza.guion_video && (
        <Bloque titulo="Guion">
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-menta-claro p-2 text-xs">{jsonLegible(pieza.guion_video)}</pre>
        </Bloque>
      )}
      {pieza.historial.length > 0 && (
        <Bloque titulo="Historial">
          <ul className="space-y-1" data-testid="historial">
            {pieza.historial.map((h, i) => (
              <li key={i}>
                <span className="font-semibold">{ACCION[h.accion] ?? h.accion}</span>
                <span className="text-gris"> · {fechaHoraLarga(h.creada_en)}</span>
                {h.comentario && <span> · {h.comentario}</span>}
              </li>
            ))}
          </ul>
        </Bloque>
      )}
    </article>
  );
}
