// HU-07: nombres de combinaciones y contextos, proporción de cada formato y aviso cuando el
// formato de la pieza no encaja en la red elegida (cambiar la red no rehace el medio).

import { NOMBRE_RED } from "./redes";

export const COMBINACION: Record<string, string> = {
  texto_imagen: "Texto e imagen",
  texto_carrusel: "Carrusel",
  texto_video: "Texto y video",
  solo_video: "Solo video",
  solo_texto: "Solo texto",
};

export const CONTEXTO: Record<string, string> = { fecha: "Fecha", tendencia: "Tendencia", distrito: "Distrito" };

export interface Contexto {
  tipo: string;
  referencia: string;
  distritos?: string[];
}

export interface RedExtra {
  red: string;
  formato: string;
  texto?: string;
}

/** «Fecha: Navidad», «Tendencia: #...», «Distrito: Miraflores». */
export function etiquetaContexto(c: Contexto | null): string | null {
  if (!c || !c.tipo) return null;
  return `${CONTEXTO[c.tipo] ?? c.tipo}: ${c.referencia}`;
}

export type Aspecto = "9:16" | "4:5" | "1:1" | null;

const VERTICALES = ["reel", "video", "historia", "estado"];

/** Proporción del medio, igual que el worker (medios/index.ts): vertical para video e historias. */
export function aspectoDe(formato: string, combinacion: string | null): Aspecto {
  if (combinacion === "solo_texto") return null;
  return VERTICALES.includes(formato) ? "9:16" : "4:5";
}

/** Redes que solo aceptan medios verticales. */
const SOLO_VERTICAL = ["tiktok", "whatsapp"];
/** Redes sin historias ni estados. */
const SIN_HISTORIAS = ["linkedin", "google_business", "web", "tiktok"];

/**
 * Aviso si el formato de la pieza no encaja en la red (HU-07 CA5), o null si encaja.
 * La pieza igual guarda la red nueva: el aviso sugiere pedir alternativas.
 */
export function avisoFormato(formato: string, combinacion: string | null, red: string): string | null {
  const nombre = NOMBRE_RED[red] ?? red;
  const aspecto = aspectoDe(formato, combinacion);
  if (SOLO_VERTICAL.includes(red) && aspecto !== "9:16") {
    const que = aspecto ? `${formato} ${aspecto}` : "solo texto";
    return `${nombre} pide un medio vertical 9:16 y esta pieza es ${que}. Cambiar la red no rehace el medio: pide alternativas para tener uno que encaje.`;
  }
  if (SIN_HISTORIAS.includes(red) && (formato === "historia" || formato === "estado")) {
    return `${nombre} no tiene ${formato === "historia" ? "historias" : "estados"}. Pide alternativas para pasarla a un formato de ${nombre}.`;
  }
  return null;
}
