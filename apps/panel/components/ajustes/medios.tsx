"use client";

// HU-29: Ajustes › Medios. Una tarjeta por tipo con el proveedor, el respaldo, el interruptor,
// el límite mensual, el gasto del mes con su barra y el costo por unidad del proveedor elegido.

import { SENAL_ESTADO } from "@agencia/estilo";
import { useState } from "react";
import { llamarApi } from "@/lib/cliente";
import { usd } from "@/lib/formato";
import type { TarjetaMedio } from "@/lib/medios";
import { agruparProveedores, type GrupoProveedor } from "@/lib/proveedores";

const NOMBRE: Record<string, string> = { imagen: "Imagen", video: "Video", voz: "Voz", musica: "Música" };
const APAGADO: Record<string, string> = {
  imagen: "Apagado: no se genera ninguna imagen. El plan propone las piezas con tu foto tal cual.",
  video: "Apagado: no se genera ningún video y el plan no propone piezas de video.",
  voz: "Apagada: los videos van sin locución, solo con música y texto en pantalla.",
  musica: "Apagada: los videos van sin música.",
};
const campo = "w-full rounded-lg border-2 border-negro bg-white px-2 py-1.5 text-sm";

/** Barra del gasto del mes. El color nunca va solo: siempre lleva el texto (D47). */
function BarraGasto({ gasto, limite, tipo }: { gasto: number; limite: number; tipo: string }) {
  const porcentaje = limite > 0 ? Math.round((gasto / limite) * 100) : gasto > 0 ? 100 : 0;
  const estado = porcentaje >= 100 ? "Límite alcanzado" : porcentaje >= 80 ? "Cerca del límite" : null;
  const color = porcentaje >= 100 ? SENAL_ESTADO.rojo : porcentaje >= 80 ? SENAL_ESTADO.ambar : undefined;
  return (
    <div>
      <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
        <span>
          Gasto del mes: <strong>{usd(gasto, 2)}</strong> de {usd(limite, 2)}
        </span>
        <span className="text-xs text-gris">{porcentaje}%</span>
      </p>
      <div
        role="progressbar"
        aria-label={`Gasto del mes en ${NOMBRE[tipo] ?? tipo}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(porcentaje, 100)}
        aria-valuetext={`${usd(gasto, 2)} de ${usd(limite, 2)}`}
        className="mt-1 h-3 overflow-hidden rounded-full border-2 border-negro bg-menta-claro"
      >
        <div className={color ? "h-full" : "h-full bg-acento"} style={{ width: `${Math.min(porcentaje, 100)}%`, background: color }} />
      </div>
      {estado && <p className="mt-1 text-sm font-semibold">{estado}</p>}
    </div>
  );
}

/** «Proveedor» y, si la plataforma tiene varios, «Modelo» (D178). Elegir cualquiera guarda la clave. */
function Selector({
  etiqueta, medio, grupos, valor, ocupado, excluida, vacio, alElegir,
}: {
  etiqueta: string;
  medio: string;
  grupos: GrupoProveedor[];
  valor: string;
  ocupado: boolean;
  /** La clave que no se puede elegir (el respaldo no repite al principal). */
  excluida?: string;
  /** Texto de la opción sin elección; solo el respaldo la tiene. */
  vacio?: string;
  alElegir: (clave: string) => void;
}) {
  const grupo = grupos.find((g) => g.modelos.some((m) => m.clave === valor));
  const libre = (g: GrupoProveedor) => g.modelos.find((m) => m.clave !== excluida);
  return (
    <div className="grid content-start gap-2">
      <label className="text-sm font-semibold">
        {etiqueta}
        <select
          aria-label={`${etiqueta} de ${medio}`}
          className={`mt-1 ${campo}`}
          value={grupo?.id ?? ""}
          disabled={ocupado}
          onChange={(e) => {
            const nuevo = grupos.find((g) => g.id === e.target.value);
            alElegir(nuevo ? (libre(nuevo)?.clave ?? "") : "");
          }}
        >
          {vacio && <option value="">{vacio}</option>}
          {grupos.map((g) => (
            <option key={g.id} value={g.id} disabled={!libre(g)}>
              {g.nombre}
            </option>
          ))}
        </select>
      </label>
      {grupo && (grupo.modelos.length > 1 || grupo.nombre !== grupo.modelos[0].nombre) && (
        <label className="text-sm font-semibold">
          Modelo
          <select
            aria-label={`Modelo del ${etiqueta.toLowerCase()} de ${medio}`}
            className={`mt-1 ${campo}`}
            value={valor}
            disabled={ocupado}
            onChange={(e) => alElegir(e.target.value)}
          >
            {grupo.modelos.map((m) => (
              <option key={m.clave} value={m.clave} disabled={m.clave === excluida}>
                {m.modelo_nombre}
                {m.costo_unidad_usd == null ? "" : ` · ${usd(m.costo_unidad_usd)} por segundo`}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

function Tarjeta({ marca, inicial }: { marca: string; inicial: TarjetaMedio }) {
  const [t, setT] = useState(inicial);
  const [limite, setLimite] = useState(String(inicial.limite_usd));
  const [estado, setEstado] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const nombre = NOMBRE[t.tipo] ?? t.tipo;
  const elegido = t.proveedores.find((p) => p.clave === t.proveedor);
  const grupos = agruparProveedores(t.proveedores);

  async function cambiar(cuerpo: Record<string, unknown>) {
    setGuardando(true);
    setEstado(null);
    try {
      const nueva = await llamarApi<TarjetaMedio>(`/api/${marca}/medios/${t.tipo}`, "PATCH", cuerpo);
      setT(nueva);
      setLimite(String(nueva.limite_usd));
      setEstado({ tipo: "ok", texto: "Guardado" });
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    } finally {
      setGuardando(false);
    }
  }

  const limiteNumero = Number(limite.replace(",", "."));
  const limiteCambiado = limite.trim() !== "" && limiteNumero !== t.limite_usd;

  return (
    <li data-testid={`medio-${t.tipo}`} className="grid gap-4 rounded-xl border-2 border-negro p-4">
      <div className="flex items-center gap-3">
        <h3 className="text-lg">{nombre}</h3>
        <button
          type="button"
          role="switch"
          aria-checked={t.activo}
          aria-label={`Generar ${nombre.toLowerCase()}`}
          disabled={guardando}
          onClick={() => cambiar({ activo: !t.activo })}
          className={`ml-auto flex items-center gap-2 rounded-full border-2 border-negro px-3 py-1 text-sm font-semibold disabled:opacity-50 ${t.activo ? "bg-acento text-sobre-acento" : "bg-white"}`}
        >
          <span aria-hidden className={`inline-block h-3 w-3 rounded-full border-2 border-negro ${t.activo ? "bg-negro" : "bg-white"}`} />
          {t.activo ? "Encendido" : "Apagado"}
        </button>
      </div>
      {!t.activo && (
        <p className="text-sm text-gris">{APAGADO[t.tipo] ?? "Apagado: no se genera nada de este tipo."}</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Selector
          etiqueta="Proveedor"
          medio={nombre.toLowerCase()}
          grupos={grupos}
          valor={t.proveedor}
          ocupado={guardando}
          alElegir={(proveedor) => cambiar({ proveedor })}
        />
        <Selector
          etiqueta="Respaldo"
          medio={nombre.toLowerCase()}
          grupos={grupos}
          valor={t.respaldo ?? ""}
          ocupado={guardando}
          excluida={t.proveedor}
          vacio="Sin respaldo"
          alElegir={(respaldo) => cambiar({ respaldo: respaldo || null })}
        />
      </div>
      {[t.proveedor, t.respaldo].includes("higgsfield_kling3_4k") && (
        <p className="text-sm text-gris">Kling 3.0 4K se cobra como 4K, pero el video de la pieza se entrega en 1080p.</p>
      )}

      <p className="text-sm">
        Costo: <strong>{elegido?.costo_unidad_usd == null ? "sin cargar" : `${usd(elegido.costo_unidad_usd)} ${t.unidad}`}</strong>
        {elegido?.falta && <span className="block text-gris">Antes de encenderlo: {elegido.falta}.</span>}
      </p>

      <BarraGasto gasto={t.gasto_mes_usd} limite={t.limite_usd} tipo={t.tipo} />

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!Number.isFinite(limiteNumero)) {
            setEstado({ tipo: "error", texto: "El límite mensual es un número en dólares." });
            return;
          }
          cambiar({ limite_usd: limiteNumero });
        }}
      >
        <label className="text-sm font-semibold">
          Límite mensual (US$)
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            aria-label={`Límite mensual de ${nombre.toLowerCase()} en dólares`}
            className={`mt-1 block w-32 ${campo}`}
            value={limite}
            onChange={(e) => {
              setEstado(null);
              setLimite(e.target.value);
            }}
          />
        </label>
        <button
          type="submit"
          disabled={!limiteCambiado || guardando}
          className="rounded-full bg-acento px-3 py-1.5 text-sm font-semibold text-sobre-acento disabled:cursor-not-allowed disabled:opacity-50"
        >
          Guardar límite
        </button>
      </form>

      {estado && (
        <p role={estado.tipo === "error" ? "alert" : "status"} className="text-sm font-semibold">
          {estado.texto}
        </p>
      )}
    </li>
  );
}

export function Medios({ marca, medios }: { marca: string; medios: TarjetaMedio[] }) {
  return (
    <section aria-labelledby="titulo-medios" data-testid="ajustes-medios">
      <h2 id="titulo-medios" className="text-xl">
        Medios
      </h2>
      <p className="mt-1 text-sm text-gris">
        Elige quién genera las imágenes y los videos, y cuánto puedes gastar al mes. Si un pedido pasa el límite, no se genera y te
        avisamos. En tu computadora el worker usa el generador simulado, sin costo; este interruptor manda en la nube.
      </p>
      {medios.length ? (
        <ul className="mt-4 grid gap-4 lg:grid-cols-2">
          {medios.map((m) => (
            <Tarjeta key={m.tipo} marca={marca} inicial={m} />
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm">Todavía no hay medios configurados: corre los scripts de la base (005_medios.sql).</p>
      )}
    </section>
  );
}
