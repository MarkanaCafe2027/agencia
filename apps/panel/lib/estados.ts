// Cómo se ve cada estado de una pieza (HU-06). Celeste y verde Markana vienen de tokens.json;
// ámbar y rojo son solo señales de estado y siempre van con su palabra al lado (D47).

export const ESTADO_UI: Record<string, { etiqueta: string; color: string; tachada?: boolean }> = {
  borrador: { etiqueta: "Borrador", color: "#9A9A9A" },
  aprobada: { etiqueta: "Aprobada", color: "#8ED6EE" },
  publicada: { etiqueta: "Publicada", color: "#34C29A" },
  rehaciendo: { etiqueta: "Rehaciendo", color: "#E8A317" },
  error: { etiqueta: "Error", color: "#D64545" },
  descartada: { etiqueta: "Descartada", color: "#9A9A9A", tachada: true },
};
