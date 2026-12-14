"use client";

// HU-28: Ajustes › Agentes y modelos. Una fila por agente (una tarjeta en el celular) con su
// modelo, respaldo, temperatura, tokens, versión del skill y costo promedio; cada fila se guarda sola.

import { useState } from "react";
import type { AgenteAjustes, ModeloDisponible } from "@/lib/agentes";
import { llamarApi } from "@/lib/cliente";
import { fechaCorta, usd } from "@/lib/formato";

type Cambios = Pick<AgenteAjustes, "modelo" | "respaldo" | "temperatura" | "max_tokens_salida" | "skill_version_id">;

const campo = "w-full rounded-lg border-2 border-negro bg-white px-2 py-1.5 text-sm";

function FilaAgente({
  marca,
  inicial,
  modelos,
  onVerSkill,
}: {
  marca: string;
  inicial: AgenteAjustes;
  modelos: ModeloDisponible[];
  onVerSkill: (a: AgenteAjustes) => void;
}) {
  const [agente, setAgente] = useState(inicial);
  const [valores, setValores] = useState<Cambios>(inicial);
  const [estado, setEstado] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);

  const disponible = (id: string | null) => id == null || modelos.some((m) => m.model_id === id);
  const cambiado = (Object.keys(valores) as (keyof Cambios)[]).filter((k) => valores[k] !== agente[k]);
  const poner = <K extends keyof Cambios>(k: K, v: Cambios[K]) => {
    setEstado(null);
    setValores((x) => ({ ...x, [k]: v }));
  };

  async function guardar() {
    setGuardando(true);
    setEstado(null);
    try {
      const cuerpo = Object.fromEntries(cambiado.map((k) => [k, valores[k]]));
      const nuevo = await llamarApi<AgenteAjustes>(`/api/${marca}/agentes/${agente.clave}`, "PATCH", cuerpo);
      setAgente(nuevo);
      setValores(nuevo);
      setEstado({ tipo: "ok", texto: "Guardado" });
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    } finally {
      setGuardando(false);
    }
  }

  const id = `agente-${agente.clave}`;
  return (
    <li
      data-testid={id}
      className="grid gap-3 rounded-xl border-2 border-negro p-3 lg:grid-cols-[minmax(9rem,1.2fr)_1.4fr_1.4fr_1.2fr_6rem_1.2fr_5.5rem_auto] lg:items-end lg:rounded-none lg:border-0 lg:border-b lg:border-negro/20 lg:px-1"
    >
      <div>
        <p className="font-semibold">{agente.nombre}</p>
        <p className="text-xs text-gris">{agente.rol === "orquestador" ? "Dirige al equipo" : "Especialista"}</p>
      </div>

      <label className="text-xs font-semibold lg:font-normal">
        <span className="lg:sr-only">Modelo principal</span>
        <select
          aria-label={`Modelo principal de ${agente.nombre}`}
          className={campo}
          value={disponible(valores.modelo) ? valores.modelo : ""}
          onChange={(e) => poner("modelo", e.target.value)}
        >
          {!disponible(valores.modelo) && <option value="">Elige un modelo</option>}
          {modelos.map((m) => (
            <option key={m.model_id} value={m.model_id}>
              {m.nombre}
            </option>
          ))}
        </select>
        {!disponible(agente.modelo) && <span className="mt-1 block font-normal">«{agente.modelo}» ya no está disponible.</span>}
      </label>

      <label className="text-xs font-semibold lg:font-normal">
        <span className="lg:sr-only">Respaldo</span>
        <select
          aria-label={`Respaldo de ${agente.nombre}`}
          className={campo}
          value={valores.respaldo && disponible(valores.respaldo) ? valores.respaldo : ""}
          onChange={(e) => poner("respaldo", e.target.value || null)}
        >
          <option value="">Sin respaldo</option>
          {modelos.map((m) => (
            <option key={m.model_id} value={m.model_id} disabled={m.model_id === valores.modelo}>
              {m.nombre}
            </option>
          ))}
        </select>
      </label>

      <label className="text-xs font-semibold lg:font-normal">
        <span className="lg:sr-only">Temperatura</span>
        <span className="flex items-center gap-2">
          <input
            type="range"
            min={0}
            max={2}
            step={0.1}
            aria-label={`Temperatura de ${agente.nombre}`}
            value={valores.temperatura}
            onChange={(e) => poner("temperatura", Number(e.target.value))}
            className="w-full accent-negro"
          />
          <output className="w-8 text-right text-sm tabular-nums">{valores.temperatura.toFixed(1)}</output>
        </span>
      </label>

      <label className="text-xs font-semibold lg:font-normal">
        <span className="lg:sr-only">Tokens de salida</span>
        <input
          type="number"
          min={256}
          max={16000}
          step={256}
          aria-label={`Máximo de tokens de salida de ${agente.nombre}`}
          className={campo}
          value={valores.max_tokens_salida}
          onChange={(e) => poner("max_tokens_salida", Number(e.target.value))}
        />
      </label>

      <label className="text-xs font-semibold lg:font-normal">
        <span className="lg:sr-only">Versión del skill</span>
        <select
          aria-label={`Versión del skill de ${agente.nombre}`}
          className={campo}
          value={valores.skill_version_id ?? ""}
          onChange={(e) => poner("skill_version_id", e.target.value || null)}
        >
          <option value="">La última{agente.versiones[0] ? ` (v${agente.versiones[0].version})` : ""}</option>
          {agente.versiones.map((v) => (
            <option key={v.id} value={v.id}>
              v{v.version} · {fechaCorta(v.creada_en)}
            </option>
          ))}
        </select>
      </label>

      <p className="text-sm lg:text-right" title="Costo promedio por ejecución, últimos 30 días">
        <span className="text-xs font-semibold lg:sr-only">Costo promedio (30 días): </span>
        {usd(agente.costo_promedio_30d)}
      </p>

      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        <button type="button" onClick={() => onVerSkill(agente)} className="rounded-full border-2 border-negro px-3 py-1 text-sm">
          Ver skill
        </button>
        <button
          type="button"
          disabled={!cambiado.length || guardando}
          onClick={guardar}
          className="rounded-full bg-acento px-3 py-1 text-sm font-semibold text-sobre-acento disabled:cursor-not-allowed disabled:opacity-50"
        >
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        {estado && (
          <p role={estado.tipo === "error" ? "alert" : "status"} className="w-full text-sm font-semibold lg:text-right">
            {estado.texto}
          </p>
        )}
      </div>
    </li>
  );
}

export function AgentesYModelos({
  marca,
  agentes,
  modelos,
}: {
  marca: string;
  agentes: AgenteAjustes[];
  modelos: ModeloDisponible[];
}) {
  const [skill, setSkill] = useState<{ nombre: string; version?: number; texto: string } | null>(null);

  async function verSkill(a: AgenteAjustes) {
    setSkill({ nombre: a.nombre, texto: "Cargando…" });
    try {
      const s = await llamarApi<{ version: number; contenido: string }>(`/api/${marca}/agentes/${a.clave}/skill`, "GET");
      setSkill({ nombre: a.nombre, version: s.version, texto: s.contenido });
    } catch (e) {
      setSkill({ nombre: a.nombre, texto: (e as Error).message });
    }
  }

  return (
    <section aria-labelledby="titulo-agentes" data-testid="agentes-y-modelos">
      <h2 id="titulo-agentes" className="text-xl">
        Agentes y modelos
      </h2>
      <p className="mt-1 text-sm text-gris">
        Solo aparecen los modelos activos que no entrenan con tus datos. Cada cambio se usa desde la siguiente ejecución.
      </p>
      <div
        aria-hidden
        className="mt-4 hidden gap-3 border-b-2 border-negro px-1 pb-2 text-xs font-semibold lg:grid lg:grid-cols-[minmax(9rem,1.2fr)_1.4fr_1.4fr_1.2fr_6rem_1.2fr_5.5rem_auto]"
      >
        <span>Agente</span>
        <span>Modelo principal</span>
        <span>Respaldo</span>
        <span>Temperatura</span>
        <span>Tokens</span>
        <span>Skill</span>
        <span className="text-right">Costo 30 d</span>
        <span className="w-40" />
      </div>
      <ul className="mt-3 grid gap-3 lg:mt-0 lg:gap-0">
        {agentes.map((a) => (
          <FilaAgente key={a.clave} marca={marca} inicial={a} modelos={modelos} onVerSkill={verSkill} />
        ))}
      </ul>

      {skill && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Skill de ${skill.nombre}`}
          className="fixed inset-0 z-30 flex items-center justify-center bg-negro/40 p-4"
          onClick={(e) => e.target === e.currentTarget && setSkill(null)}
          onKeyDown={(e) => e.key === "Escape" && setSkill(null)}
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-xl border-2 border-negro bg-white">
            <div className="flex items-center gap-3 border-b border-negro/20 p-3">
              <h3 className="text-lg">
                Skill de {skill.nombre}
                {skill.version ? ` · v${skill.version}` : ""}
              </h3>
              <button
                type="button"
                autoFocus
                onClick={() => setSkill(null)}
                className="ml-auto rounded-full border-2 border-negro px-3 py-1 text-sm"
              >
                Cerrar
              </button>
            </div>
            <pre data-testid="texto-skill" className="overflow-auto p-3 text-sm whitespace-pre-wrap">
              {skill.texto}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
