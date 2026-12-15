// HU-32: lógica de la vista sin React ni Three.js (se prueba con Vitest).

import { COLOR, SENAL_ESTADO, TINTA } from "@agencia/estilo";
import type { AgenteVista, EjecucionVista, FotoAgencia, MedioVista, PasoVista, TipoMedio } from "./agencia";
import { usd } from "./formato";

export type EstadoAgente = "espera" | "pensando" | "generando" | "terminado" | "error";

export const NOMBRE_ESTADO: Record<EstadoAgente, string> = {
  espera: "En espera",
  pensando: "Pensando",
  generando: "Generando",
  terminado: "Terminó",
  error: "Con error",
};

/** Colores de la escena: tinta apagada (D92), verde Markana, verde oscuro (tokens.json) y el rojo de estado (D47). */
export const COLOR_ESTADO: Record<EstadoAgente, string> = {
  espera: TINTA.apagada,
  pensando: COLOR.verdeMarkana,
  generando: COLOR.verdeMarkana,
  terminado: COLOR.verdeOscuro,
  error: SENAL_ESTADO.rojo,
};

export interface EstadoDeAgente {
  estado: EstadoAgente;
  /** Último paso del agente en la ejecución que se mira. */
  pasoId: string | null;
  /** J2: «Generando imagen», «Generando video»... mientras genera un medio. */
  etiqueta?: string;
  /** J2: el medio que está generando. */
  medio?: TipoMedio;
}

// ---------- J2 (D162): medios en vivo ----------

/** Quién genera cada medio en la sala. */
export const AGENTE_DE_MEDIO: Record<TipoMedio, string> = {
  imagen: "director_arte",
  video: "productor_video",
  voz: "productor_audio",
  musica: "productor_audio",
};

export const NOMBRE_MEDIO: Record<TipoMedio, string> = { imagen: "Imagen", video: "Video", voz: "Voz", musica: "Música" };

export const GENERANDO: Record<TipoMedio, string> = {
  imagen: "Generando imagen",
  video: "Generando video",
  voz: "Generando voz",
  musica: "Generando música",
};

/**
 * Estado de cada agente = el de su último paso en la ejecución. Mientras haya un medio generándose,
 * el agente que lo hace se ve «Generando …» (J2).
 */
export function estadosDeAgentes(agentes: AgenteVista[], pasos: PasoVista[], medios: MedioVista[] = []): Map<string, EstadoDeAgente> {
  const r = new Map<string, EstadoDeAgente>(agentes.map((a) => [a.clave, { estado: "espera", pasoId: null }]));
  const ordenados = [...pasos].sort((a, b) => a.creado_en.localeCompare(b.creado_en));
  for (const p of ordenados) {
    r.set(p.agente, { estado: p.estado === "ok" ? "terminado" : p.estado, pasoId: p.id });
  }
  for (const m of medios) {
    if (m.estado !== "generando") continue;
    const clave = AGENTE_DE_MEDIO[m.tipo];
    const actual = r.get(clave);
    if (!actual) continue;
    r.set(clave, { ...actual, estado: "generando", etiqueta: GENERANDO[m.tipo], medio: m.tipo });
  }
  return r;
}

/** Aplica un evento de medio a la foto. Uno de otra ejecución no cambia nada. */
export function aplicarMedio(foto: FotoAgencia, m: MedioVista & { ejecucion_id: string | null }): FotoAgencia {
  if (!foto.ejecucion || m.ejecucion_id !== foto.ejecucion.id) return foto;
  const { ejecucion_id: _e, ...medio } = m;
  const existe = foto.medios.some((x) => x.id === m.id);
  const medios = existe ? foto.medios.map((x) => (x.id === m.id ? { ...x, ...medio } : x)) : [...foto.medios, medio];
  return { ...foto, medios };
}

export interface ResumenMedios {
  listos: number;
  enCurso: number;
  conError: number;
  gastoUsd: number;
}

export function resumenMedios(medios: MedioVista[]): ResumenMedios {
  return {
    listos: medios.filter((m) => m.estado === "ok").length,
    enCurso: medios.filter((m) => m.estado === "generando").length,
    conError: medios.filter((m) => m.estado === "error").length,
    gastoUsd: Math.round(medios.reduce((t, m) => t + (m.estado === "ok" ? (m.costo_usd ?? 0) : 0), 0) * 1e4) / 1e4,
  };
}

/** «Generando… 12 s», «Listo · US$0.04» o «Error: motivo». */
export function textoEstadoMedio(m: MedioVista, ahora: string): string {
  if (m.estado === "generando") return `Generando… ${transcurrido(m.creado_en, ahora)}`;
  if (m.estado === "ok") {
    const tardo = m.terminado_en ? ` en ${transcurrido(m.creado_en, m.terminado_en)}` : "";
    return `${m.tipo === "imagen" || m.tipo === "voz" || m.tipo === "musica" ? "Lista" : "Listo"}${tardo}${m.costo_usd != null ? ` · ${usd(m.costo_usd, 4)}` : ""}`;
  }
  return `Error: ${m.error || "sin detalle"}`;
}

/** Frase para lectores de pantalla con el avance de los medios. */
export function anuncioMedios(r: ResumenMedios): string {
  if (!r.listos && !r.enCurso && !r.conError) return "";
  return `Medios: ${r.listos} listos, ${r.enCurso} en curso, ${r.conError} con error.`;
}

export interface MomentoMedio {
  en: number;
  medio: MedioVista;
}

/** Línea de tiempo de los medios para la repetición: generando al empezar y su estado al terminar. */
export function programaMedios(ejecucion: EjecucionVista, medios: MedioVista[], velocidad = 10): MomentoMedio[] {
  const cero = new Date(ejecucion.iniciada_en).getTime();
  const momentos: MomentoMedio[] = [];
  for (const m of medios) {
    const inicio = Math.max(0, new Date(m.creado_en).getTime() - cero) / velocidad;
    momentos.push({ en: inicio, medio: { ...m, estado: "generando", terminado_en: null } });
    if (m.estado !== "generando") {
      const fin = Math.max(inicio, (new Date(m.terminado_en ?? m.creado_en).getTime() - cero) / velocidad);
      momentos.push({ en: fin, medio: m });
    }
  }
  return momentos.sort((a, b) => a.en - b.en);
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
