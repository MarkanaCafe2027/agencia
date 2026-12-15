"use client";

// HU-15: Ajustes › Preferencias. Propuestas (inactivas, con cuántas veces se pidió y los
// comentarios de origen) y Activas. Activar, Editar texto, Desactivar, Borrar y Nueva regla.
// Solo las activas llegan a los agentes como {{preferencias}}; como máximo 20.

import { useState } from "react";
import { llamarApi } from "@/lib/cliente";
import { fechaCorta } from "@/lib/formato";
import type { Preferencia, Preferencias as Datos } from "@/lib/preferencias";

const campo = "rounded-lg border-2 border-negro bg-white px-2 py-1 text-sm";
const boton = "rounded-full border-2 border-negro px-3 py-0.5 text-sm";

function Fila({
  marca,
  p,
  onCambio,
  onBorrada,
}: {
  marca: string;
  p: Preferencia;
  onCambio: (p: Preferencia) => void;
  onBorrada: (id: string) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [regla, setRegla] = useState(p.regla);
  const [error, setError] = useState<string | null>(null);

  async function guardar(cambios: Record<string, unknown>) {
    setError(null);
    try {
      const n = await llamarApi<Preferencia>(`/api/${marca}/preferencias/${p.id}`, "PATCH", cambios);
      onCambio(n);
      setEditando(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function borrar() {
    setError(null);
    try {
      await llamarApi(`/api/${marca}/preferencias/${p.id}`, "DELETE");
      onBorrada(p.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <li data-testid="preferencia" data-regla={p.regla} className="grid gap-2 py-3">
      {editando ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="block min-w-0 flex-1 text-sm">
            Texto de la regla
            <input value={regla} maxLength={200} onChange={(e) => setRegla(e.target.value)} className={`${campo} mt-1 block w-full`} />
          </label>
          <button type="button" onClick={() => guardar({ regla })} className="rounded-full bg-acento px-3 py-1 text-sm font-semibold text-sobre-acento">
            Guardar
          </button>
          <button type="button" onClick={() => setEditando(false)} className={boton}>
            Cancelar
          </button>
        </div>
      ) : (
        <p className="font-semibold">{p.regla}</p>
      )}
      <p className="text-xs text-gris">
        {p.origen === "manual" ? "Regla tuya" : `Pedido ${p.veces} ${p.veces === 1 ? "vez" : "veces"}`}
      </p>
      {p.comentarios.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer underline">Comentarios de origen ({p.comentarios.length})</summary>
          <ul className="mt-1 space-y-1" data-testid="comentarios-origen">
            {p.comentarios.map((c) => (
              <li key={c.id}>
                {c.pieza_id ? (
                  <a href={`/${marca}/pieza/${c.pieza_id}`} className="underline">
                    «{c.texto}»
                  </a>
                ) : (
                  <span>«{c.texto}» (sobre el plan)</span>
                )}
                <span className="text-gris"> · {fechaCorta(c.creado_en)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => guardar({ activa: !p.activa })}
          className={p.activa ? boton : "rounded-full bg-acento px-3 py-0.5 text-sm font-semibold text-sobre-acento"}
        >
          {p.activa ? "Desactivar" : "Activar"}
        </button>
        {!editando && (
          <button type="button" onClick={() => setEditando(true)} className={boton}>
            Editar texto
          </button>
        )}
        <button type="button" onClick={borrar} className={boton}>
          Borrar
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
    </li>
  );
}

export function Preferencias({ marca, inicial }: { marca: string; inicial: Datos }) {
  const [todas, setTodas] = useState<Preferencia[]>([...inicial.activas, ...inicial.propuestas]);
  const [regla, setRegla] = useState("");
  const [estado, setEstado] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const activas = todas.filter((p) => p.activa);
  const propuestas = todas.filter((p) => !p.activa);
  const cambiar = (n: Preferencia) => setTodas((l) => l.map((x) => (x.id === n.id ? n : x)));
  const quitar = (id: string) => setTodas((l) => l.filter((x) => x.id !== id));

  async function agregar(e: React.FormEvent) {
    e.preventDefault();
    setEstado(null);
    try {
      const n = await llamarApi<Preferencia>(`/api/${marca}/preferencias`, "POST", { regla: regla.trim() });
      setTodas((l) => [n, ...l]);
      setRegla("");
      setEstado({ tipo: "ok", texto: "Regla agregada y activa." });
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    }
  }

  const lista = (items: Preferencia[], id: string, vacio: string) =>
    items.length ? (
      <ul className="mt-1 divide-y divide-negro/15" data-testid={id}>
        {items.map((p) => (
          <Fila key={p.id} marca={marca} p={p} onCambio={cambiar} onBorrada={quitar} />
        ))}
      </ul>
    ) : (
      <p className="mt-1 text-sm text-gris" data-testid={id}>
        {vacio}
      </p>
    );

  return (
    <section aria-labelledby="titulo-preferencias" data-testid="ajustes-preferencias">
      <h2 id="titulo-preferencias" className="text-xl">
        Preferencias
      </h2>
      <p className="mt-1 text-sm text-gris">
        Reglas que la agencia aprende de lo que pides seguido. Solo las activas llegan a los agentes ({activas.length} de {inicial.max_activas}).
      </p>
      <h3 className="mt-4 text-base">Propuestas</h3>
      {lista(propuestas, "propuestas", "Todavía no hay propuestas. Aparecen cuando pides lo mismo 3 veces en 4 semanas.")}
      <h3 className="mt-4 text-base">Activas</h3>
      {lista(activas, "activas", "No hay preferencias activas.")}
      <form onSubmit={agregar} className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border-2 border-negro/15 p-3" data-testid="nueva-regla">
        <label className="block min-w-0 flex-1 text-sm">
          Nueva regla
          <input value={regla} maxLength={200} onChange={(e) => setRegla(e.target.value)} placeholder="Usar menos emojis en historias" className={`${campo} mt-1 block w-full`} />
        </label>
        <button type="submit" disabled={regla.trim().length < 5} className="rounded-full bg-acento px-4 py-1.5 font-semibold text-sobre-acento disabled:opacity-60">
          Agregar regla
        </button>
      </form>
      {estado && (
        <p role={estado.tipo === "error" ? "alert" : "status"} className="mt-2 text-sm">
          {estado.texto}
        </p>
      )}
    </section>
  );
}
