// Cómo se ve cada estado de una pieza (HU-06). Celeste y verde Markana vienen de tokens.json y
// el gris es la tinta apagada (negro sobre blanco, D92); ámbar y rojo son solo señales de estado
// y siempre van con su palabra al lado (D47).

export const ESTADO_UI: Record<string, { etiqueta: string; color: string; tachada?: boolean }> = {
  borrador: { etiqueta: "Borrador", color: TINTA.apagada },
  aprobada: { etiqueta: "Aprobada", color: COLOR.celeste },
  publicada: { etiqueta: "Publicada", color: COLOR.verdeMarkana },
  rehaciendo: { etiqueta: "Rehaciendo", color: SENAL_ESTADO.ambar },
  error: { etiqueta: "Error", color: SENAL_ESTADO.rojo },
  descartada: { etiqueta: "Descartada", color: TINTA.apagada, tachada: true },
};import { COLOR, SENAL_ESTADO, TINTA } from "@agencia/estilo";


