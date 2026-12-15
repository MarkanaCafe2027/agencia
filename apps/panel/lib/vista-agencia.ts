// HU-32: lógica de la vista sin React ni Three.js (se prueba con Vitest).

import { COLOR, SENAL_ESTADO, TINTA } from "@agencia/estilo";
import type { AgenteVista, EjecucionVista, FotoAgencia, PasoVista } from "./agencia";

export type EstadoAgente = "espera" | "pensando" | "terminado" | "error";

export const NOMBRE_ESTADO: Record<EstadoAgente, string> = {
  espera: "En espera",
  pensando: "Pensando",
  terminado: "Terminó",
  error: "Con error",
};

/** Colores de la escena: tinta apagada (D92), verde Markana, verde oscuro (tokens.json) y el rojo de estado (D47). */
export const COLOR_ESTADO: Record<EstadoAgente, string> = {
  espera: TINTA.apagada,
  pensando: COLOR.verdeMarkana,
  terminado: COLOR.verdeOscuro,
  error: SENAL_ESTADO.rojo,
};

export interface EstadoDeAgente {
  estado: EstadoAgente;
  /** Último paso del agente en la ejecución que se mira. */
  pasoId: string | null;
}

/** Estado de cada agente = el de su último paso en la ejecución. */
export function estadosDeAgentes(agentes: AgenteVista[], pasos: PasoVista[]): Map<string, EstadoDeAgente> {
  const r = new Map<string, EstadoDeAgente>(agentes.map((a) => [a.clave, { estado: "espera", pasoId: null }]));
  const ordenados = [...pasos].sort((a, b) => a.creado_en.localeCompare(b.creado_en));
  for (const p of ordenados) {
    r.set(p.agente, { estado: p.estado === "ok" ? "terminado" : p.estado, pasoId: p.id });
  }
  return r;
}

/** Aplica un evento de paso a la foto. Devuelve null si es de otra ejecución (hay que pedir la foto). */
export function aplicarPaso(
  foto: FotoAgencia,
  e: { id: string; agente: string; estado: PasoVista["estado"]; ejecucion_id: string },
  ahora: string,
): FotoAgencia | null {
  if (!foto.ejecucion || e.ejecucion_id !== foto.ejecucion.id) return null;
  const existe = foto.pasos.find((p) => p.id === e.id);
  const pasos = existe
    ? foto.pasos.map((p) => (p.id === e.id ? { ...p, estado: e.estado, actualizado_en: ahora } : p))
    : [...foto.pasos, { id: e.id, agente: e.agente, estado: e.estado, creado_en: ahora, actualizado_en: ahora }];
  return { ...foto, pasos };
}

export interface MomentoRepeticion {
  /** Milisegundos desde que empieza la repetición. */
  en: number;
  paso: PasoVista;
}

/** Línea de tiempo para repetir una ejecución `velocidad` veces más rápido: cada paso aparece
 *  pensando a su hora de inicio y cambia a su estado final a su hora de término. */
export function programaRepeticion(ejecucion: EjecucionVista, pasos: PasoVista[], velocidad = 10): MomentoRepeticion[] {
  const cero = new Date(ejecucion.iniciada_en).getTime();
  const momentos: MomentoRepeticion[] = [];
  for (const p of pasos) {
    const inicio = Math.max(0, new Date(p.creado_en).getTime() - cero) / velocidad;
    momentos.push({ en: inicio, paso: { ...p, estado: "pensando" } });
    if (p.estado !== "pensando") {
      const fin = Math.max(inicio, (new Date(p.actualizado_en).getTime() - cero) / velocidad);
      momentos.push({ en: fin, paso: p });
    }
  }
  return momentos.sort((a, b) => a.en - b.en);
}

/** "2 min 05 s" desde una hora ISO. */
export function transcurrido(desde: string, hasta: string): string {
  const s = Math.max(0, Math.floor((new Date(hasta).getTime() - new Date(desde).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const seg = String(s % 60).padStart(2, "0");
  if (h) return `${h} h ${String(m).padStart(2, "0")} min`;
  return m ? `${m} min ${seg} s` : `${s % 60} s`;
}

/** Posición de cada escritorio: el Director al centro y los demás en un círculo de radio 4. */
export function posiciones(agentes: AgenteVista[], radio = 4): Map<string, [number, number, number]> {
  const r = new Map<string, [number, number, number]>();
  const especialistas = agentes.filter((a) => a.rol !== "orquestador");
  for (const a of agentes) if (a.rol === "orquestador") r.set(a.clave, [0, 0, 0]);
  especialistas.forEach((a, i) => {
    const angulo = (i / especialistas.length) * Math.PI * 2 - Math.PI / 2;
    r.set(a.clave, [Math.cos(angulo) * radio, 0, Math.sin(angulo) * radio]);
  });
  return r;
}
