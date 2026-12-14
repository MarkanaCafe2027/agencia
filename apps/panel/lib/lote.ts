// Resultado de Aprobar todo (HU-09). Sin dependencias de servidor: lo usa también el navegador.

export interface ResultadoLote {
  aprobadas: number;
  omitidas: { id: string; motivo: string }[];
}

export const MOTIVO_HORA_VENCIDA = "hora vencida";

/** Frase para el panel: "4 aprobadas, 2 con alertas por revisar". */
export function mensajeLote(r: ResultadoLote): string {
  const vencidas = r.omitidas.filter((o) => o.motivo === MOTIVO_HORA_VENCIDA).length;
  const alertas = r.omitidas.length - vencidas;
  const partes = [`${r.aprobadas} ${r.aprobadas === 1 ? "aprobada" : "aprobadas"}`];
  if (alertas) partes.push(`${alertas} con ${alertas === 1 ? "alerta" : "alertas"} por revisar`);
  if (vencidas) partes.push(`${vencidas} con la hora vencida`);
  return partes.join(", ");
}
