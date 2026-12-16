// D167: el comentario del dueño al generar el plan («¿Qué esperas de este plan?»). Lo usan la
// pantalla (contador y límite) y la API (validación). Sin dependencias de servidor.

export const MAX_COMENTARIO_PLAN = 1000;

export type ComentarioLeido = { ok: true; valor: string | null } | { ok: false; mensaje: string };

/** Vacío o solo espacios es null; más de 1000 caracteres o algo que no es texto, error. */
export function leerComentarioPlan(valor: unknown): ComentarioLeido {
  if (valor === undefined || valor === null) return { ok: true, valor: null };
  if (typeof valor !== "string") return { ok: false, mensaje: "El comentario tiene que ser un texto." };
  const limpio = valor.replace(/\r\n/g, "\n").trim();
  if (!limpio) return { ok: true, valor: null };
  if ([...limpio].length > MAX_COMENTARIO_PLAN) {
    return { ok: false, mensaje: `El comentario puede tener hasta ${MAX_COMENTARIO_PLAN.toLocaleString("es-PE")} caracteres.` };
  }
  return { ok: true, valor: limpio };
}
