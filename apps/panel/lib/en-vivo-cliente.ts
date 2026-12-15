"use client";

import type { MedioVista } from "./agencia";

// Un solo EventSource por marca y pestaña, compartido por la campana y la vista 3D.
// EventSource reconecta solo cuando se corta la red o el servidor cierra (cada 55 min);
// si el servidor responde con error (por ejemplo 503), lo reabrimos a los 5 s.
// "medio" (J2) avisa cuando empieza o termina una imagen, un video, una voz o una música.
// "abierto" avisa cada (re)conexión: quien escucha vuelve a pedir el estado actual (HU-32 CA3).

export type EventoCliente =
  | { tipo: "abierto" }
  | { tipo: "paso"; datos: { id: string; agente: string; estado: "pensando" | "ok" | "error"; ejecucion_id: string } }
  | { tipo: "aviso"; datos: { id: string; tipo: string } }
  | { tipo: "ejecucion"; datos: { id: string; tipo: string; estado: string } }
  | { tipo: "medio"; datos: MedioVista & { ejecucion_id: string | null } };

type Oyente = (e: EventoCliente) => void;

interface Canal {
  fuente: EventSource | null;
  oyentes: Set<Oyente>;
  reintento: ReturnType<typeof setTimeout> | null;
}

const canales = new Map<string, Canal>();

function repartir(canal: Canal, e: EventoCliente) {
  for (const o of canal.oyentes) o(e);
}

function abrir(marca: string, canal: Canal) {
  const fuente = new EventSource(`/api/${marca}/eventos`);
  canal.fuente = fuente;
  fuente.addEventListener("hola", () => repartir(canal, { tipo: "abierto" }));
  for (const tipo of ["paso", "aviso", "ejecucion", "medio"] as const) {
    fuente.addEventListener(tipo, (m) => {
      try {
        repartir(canal, { tipo, datos: JSON.parse((m as MessageEvent).data) } as EventoCliente);
      } catch {
        // mensaje roto: se ignora
      }
    });
  }
  fuente.onerror = () => {
    if (fuente.readyState !== EventSource.CLOSED || canal.reintento) return;
    canal.fuente = null;
    canal.reintento = setTimeout(() => {
      canal.reintento = null;
      if (canal.oyentes.size) abrir(marca, canal);
    }, 5000);
  };
}

export function suscribirEnVivo(marca: string, oyente: Oyente): () => void {
  let canal = canales.get(marca);
  if (!canal) {
    canal = { fuente: null, oyentes: new Set(), reintento: null };
    canales.set(marca, canal);
  }
  canal.oyentes.add(oyente);
  if (!canal.fuente && !canal.reintento) abrir(marca, canal);
  const c = canal;
  return () => {
    c.oyentes.delete(oyente);
    if (c.oyentes.size) return;
    c.fuente?.close();
    c.fuente = null;
    if (c.reintento) clearTimeout(c.reintento);
    c.reintento = null;
    canales.delete(marca);
  };
}
