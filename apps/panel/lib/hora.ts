// Fechas y horas en Lima. Perú no tiene horario de verano: siempre UTC-5.

const LIMA_MS = -5 * 60 * 60 * 1000;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** AAAA-MM-DD de un instante, en Lima. */
export function fechaLima(d: Date): string {
  return new Date(d.getTime() + LIMA_MS).toISOString().slice(0, 10);
}

/** "AAAA-MM-DDTHH:mm" (valor de <input type="datetime-local">) de un instante, en Lima. */
export function localLima(d: Date): string {
  return new Date(d.getTime() + LIMA_MS).toISOString().slice(0, 16);
}

/** Instante a partir de "AAAA-MM-DDTHH:mm" en Lima. */
export function desdeLocalLima(valor: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) return null;
  const d = new Date(`${valor}:00-05:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function esFecha(valor: unknown): valor is string {
  if (typeof valor !== "string" || !FECHA.test(valor)) return false;
  const d = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Lunes de la semana de esa fecha. */
export function lunesDe(fecha: string): string {
  const dia = new Date(`${fecha}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return sumarDias(fecha, dia === 0 ? -6 : 1 - dia);
}

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "lun 14 dic" */
export function etiquetaDia(fecha: string): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`;
}
