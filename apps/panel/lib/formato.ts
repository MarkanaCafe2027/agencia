// Fechas legibles en hora de Lima (mismo resultado en el servidor y en el navegador).

const fmt = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
});

const corta = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

const soloFecha = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "numeric", month: "short", year: "numeric" });

export const fechaHoraLarga = (iso: string) => fmt.format(new Date(iso));
export const fechaHoraCorta = (iso: string) => corta.format(new Date(iso));
export const fechaCorta = (iso: string) => soloFecha.format(new Date(iso));

/** 1234 ms → "1.2 s"; 75000 → "1 min 15 s". */
export function duracion(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms} ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${Math.round(s - m * 60)} s`;
}

/** Dólares: bajo un dólar, con los decimales pedidos (un paso barato no se ve como US$0.00); desde un dólar, con 2. */
export function usd(n: number | null, decimales = 4): string {
  if (n == null) return "—";
  // Costos por carácter (Chirp 3 HD: 0,00003): con 4 decimales saldrían en 0 (D155).
  if (n !== 0 && Math.abs(n) < 10 ** -decimales) return `US$${n.toFixed(8).replace(/0+$/, "")}`;
  return `US$${n.toFixed(n !== 0 && Math.abs(n) < 1 ? decimales : 2)}`;
}
